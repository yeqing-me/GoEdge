import { Badge } from '@cloudflare/kumo/components/badge'
import { Button } from '@cloudflare/kumo/components/button'
import { Checkbox } from '@cloudflare/kumo/components/checkbox'
import { Input, Textarea } from '@cloudflare/kumo/components/input'
import { Select } from '@cloudflare/kumo/components/select'
import { Table } from '@/components/common/Table'
import { Text } from '@cloudflare/kumo/components/text'
import { ArrowLeft as ArrowLeftIcon, History as ClockCounterClockwiseIcon, Pencil as PencilSimpleIcon, Plus as PlusIcon, Trash2 as TrashIcon } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ApiError, api, type PagedResult } from '@/api/client'
import { DetailPageFrame, DetailSidebar, type SideNavGroup } from '@/components/DetailSidebar'
import {
  ConfirmDialog,
  EmptyState,
  ErrorBanner,
  FormDialog,
  IconActionButton,
  LoadingState,
  PageHeader,
  PaginationBar,
  SuccessBanner,
} from '@/components/common'

interface IPListDetail {
  id: number
  isOn: boolean
  type: string
  name: string
  code: string
  description: string
  isGlobal: boolean
  countItems: number
}

interface IPItem {
  id: number
  value?: string
  ipFrom: string
  ipTo: string
  reason: string
  createdTime: string
}

export function IPListDetailPage() {
  const { listId = '', section = 'items' } = useParams()
  const navigate = useNavigate()
  const base = `/servers/iplists/${listId}`
  const [detail, setDetail] = useState<IPListDetail | null>(null)
  const [items, setItems] = useState<PagedResult<IPItem> | null>(null)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(30)
  const [keyword, setKeyword] = useState('')
  const [eventLevel, setEventLevel] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const [selectedIds, setSelectedIds] = useState<number[]>([])
  const [batchDeleteOpen, setBatchDeleteOpen] = useState(false)
  const [deleteCountOpen, setDeleteCountOpen] = useState(false)
  const [addOpen, setAddOpen] = useState(false)
  const [editingItem, setEditingItem] = useState<IPItem | null>(null)
  const [ipFrom, setIpFrom] = useState('')
  const [ipTo, setIpTo] = useState('')
  const [reason, setReason] = useState('')
  const [deleteItem, setDeleteItem] = useState<IPItem | null>(null)

  const [name, setName] = useState('')
  const [code, setCode] = useState('')
  const [description, setDescription] = useState('')

  const [testIP, setTestIP] = useState('')
  const [testResult, setTestResult] = useState<Record<string, unknown> | null>(null)

  const [exportText, setExportText] = useState('')
  const [importText, setImportText] = useState('')

  const load = useCallback(async () => {
    if (!listId) return
    setLoading(true)
    setError('')
    try {
      const d = await api.get<IPListDetail>(`/servers/ip-lists/${listId}`)
      setDetail(d)
      setName(d.name)
      setCode(d.code || '')
      setDescription(d.description || '')
      if (section === 'items') {
        setItems(
          await api.get<PagedResult<IPItem>>(`/servers/ip-lists/${listId}/items`, {
            page,
            size: pageSize,
            keyword,
            eventLevel,
          }),
        )
      } else if (section === 'transfer') {
        const exp = await api.get<{ text?: string }>(`/servers/ip-lists/${listId}/items/export`)
        setExportText(exp.text ?? '')
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载 IP 名单失败')
    } finally {
      setLoading(false)
    }
  }, [listId, section, page, pageSize, keyword, eventLevel])

  useEffect(() => {
    void load()
  }, [load])

  async function saveList() {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.put(`/servers/ip-lists/${listId}`, { name, code, description })
      setNotice('名单信息已保存')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }

  function openAdd() {
    setEditingItem(null)
    setIpFrom('')
    setIpTo('')
    setReason('')
    setAddOpen(true)
  }
  function openEdit(item: IPItem) {
    setEditingItem(item)
    setIpFrom(item.value || item.ipFrom)
    setIpTo(item.ipTo || '')
    setReason(item.reason || '')
    setAddOpen(true)
  }
  async function saveItem() {
    setSaving(true)
    setError('')
    try {
      if (editingItem) {
        await api.put(`/servers/ip-lists/${listId}/items/${editingItem.id}`, {
          value: ipFrom,
          ipFrom,
          ipTo,
          reason,
          expiredAt: 0,
          type: 'ip',
          eventLevel: '',
        })
        setNotice('IP 条目已更新')
      } else {
        await api.post(`/servers/ip-lists/${listId}/items`, { ipFrom, ipTo, reason })
        setNotice('IP 条目已添加')
      }
      setAddOpen(false)
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存 IP 条目失败')
    } finally {
      setSaving(false)
    }
  }
  async function removeItem() {
    if (!deleteItem) return
    setSaving(true)
    try {
      await api.delete(`/servers/ip-lists/${listId}/items/${deleteItem.id}`)
      setDeleteItem(null)
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '删除 IP 条目失败')
    } finally {
      setSaving(false)
    }
  }

  async function removeFilteredItems() {
    setSaving(true)
    setError('')
    try {
      const count = Math.min(items?.total || 0, 100000)
      const res = await api.post<{ count: number }>(`/servers/ip-lists/${listId}/items/delete-count`, {
        count,
        keyword,
        eventLevel,
      })
      setDeleteCountOpen(false)
      setSelectedIds([])
      setNotice(`已批量删除 ${res.count} 个 IP 条目`)
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '批量删除失败')
    } finally {
      setSaving(false)
    }
  }

  async function removeSelectedItems() {
    if (selectedIds.length === 0) return
    setSaving(true)
    setError('')
    try {
      await api.delete(`/servers/ip-lists/${listId}/items`, { itemIds: selectedIds })
      setSelectedIds([])
      setBatchDeleteOpen(false)
      setNotice('已批量删除 IP 条目')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '批量删除 IP 条目失败')
    } finally {
      setSaving(false)
    }
  }

  async function testStatus() {
    setSaving(true)
    setError('')
    setTestResult(null)
    try {
      setTestResult(
        await api.post<Record<string, unknown>>(`/servers/ip-lists/${listId}/test`, { ip: testIP }),
      )
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '测试失败')
    } finally {
      setSaving(false)
    }
  }
  async function importItems() {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const res = await api.post<{ count: number }>(`/servers/ip-lists/${listId}/items/import`, { text: importText })
      setNotice(`已导入 ${res.count} 条 IP`)
      setImportText('')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '导入失败')
    } finally {
      setSaving(false)
    }
  }

  const groups: SideNavGroup[] = [
    {
      title: 'IP 名单',
      items: [
        { label: 'IP 条目', to: base, end: true },
        { label: '修改名单', to: `${base}/update` },
        { label: '名单测试', to: `${base}/test` },
        { label: '导入 / 导出', to: `${base}/transfer` },
      ],
    },
    { title: '其他', items: [{ label: '返回 IP 名单', to: '/servers/iplists', end: true }] },
  ]

  return (
    <DetailPageFrame
      sidebar={
        <DetailSidebar
          backTo="/servers/iplists"
          backLabel="返回 IP 名单"
          title={detail?.name || `IP 名单 #${listId}`}
          subtitle={detail?.type === 'white' ? '白名单' : detail?.type === 'grey' ? '灰名单' : '黑名单'}
          groups={groups}
        />
      }
    >
      {error && <ErrorBanner message={error} onRetry={load} />}
      {notice && <SuccessBanner message={notice} />}

      {section === 'items' && (
        <>
          <div className="flex items-center justify-between">
            <Text variant="heading" size="lg" as="h2">
              IP 条目
            </Text>
            <div className="flex gap-2">
              {selectedIds.length > 0 && (
                <Button variant="destructive" size="sm" onClick={() => setBatchDeleteOpen(true)}>
                  删除选中 ({selectedIds.length})
                </Button>
              )}
              {Boolean(items && items.total > 0) && (
                <Button variant="destructive" size="sm" onClick={() => setDeleteCountOpen(true)}>
                  删除全部搜索结果 ({items?.total})
                </Button>
              )}
              <Button variant="primary" size="sm" icon={PlusIcon} onClick={openAdd}>
                添加 IP
              </Button>
            </div>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <Input
              label="搜索 IP / 备注"
              placeholder="x.x.x.x"
              value={keyword}
              onChange={(e) => {
                setKeyword(e.target.value)
                setPage(1)
              }}
              className="w-48"
            />
            <Select
              label="级别"
              value={eventLevel}
              onValueChange={(v) => {
                setEventLevel(String(v ?? ''))
                setPage(1)
              }}
              className="w-40"
              items={[
                { value: '', label: '全部级别' },
                { value: 'debug', label: '调试' },
                { value: 'notice', label: '通知' },
                { value: 'warning', label: '警告' },
                { value: 'error', label: '错误' },
                { value: 'critical', label: '严重' },
                { value: 'fatal', label: '致命' },
              ]}
            />
          </div>
          {loading ? (
            <LoadingState />
          ) : !items || items.items.length === 0 ? (
            <EmptyState title="暂无 IP 条目" />
          ) : (
            <Table
              footer={
                <PaginationBar
                  page={items.page}
                  perPage={items.size}
                  total={items.total}
                  onPageChange={setPage}
                  onPerPageChange={(size) => {
                    setPageSize(size)
                    setPage(1)
                  }}
                />
              }
            >
              <Table.Header>
                <Table.Row>
                  <Table.Head className="w-10">
                    <Checkbox
                      aria-label="全选 IP 条目"
                      checked={items.items.length > 0 && selectedIds.length === items.items.length}
                      onCheckedChange={(checked) =>
                        setSelectedIds(checked === true ? items.items.map((item) => item.id) : [])
                      }
                    />
                  </Table.Head>
                  <Table.Head>IP / 起始 IP</Table.Head>
                  <Table.Head>结束 IP</Table.Head>
                  <Table.Head>备注原因</Table.Head>
                  <Table.Head>添加时间</Table.Head>
                  <Table.Head className="w-24">操作</Table.Head>
                </Table.Row>
              </Table.Header>
              <Table.Body>
                {items.items.map((item) => (
                  <Table.Row key={item.id}>
                    <Table.Cell>
                      <Checkbox
                        aria-label={`选择 ${item.value || item.ipFrom}`}
                        checked={selectedIds.includes(item.id)}
                        onCheckedChange={(checked) =>
                          setSelectedIds((prev) =>
                            checked === true ? [...new Set([...prev, item.id])] : prev.filter((id) => id !== item.id),
                          )
                        }
                      />
                    </Table.Cell>
                    <Table.Cell>{item.value || item.ipFrom}</Table.Cell>
                    <Table.Cell>{item.ipTo || '-'}</Table.Cell>
                    <Table.Cell>{item.reason || '-'}</Table.Cell>
                    <Table.Cell>
                      <Text variant="secondary" size="xs">
                        {item.createdTime}
                      </Text>
                    </Table.Cell>
                    <Table.Cell>
                      <div className="flex gap-1">
                        <IconActionButton
                          label="访问日志"
                          icon={ClockCounterClockwiseIcon}
                          onClick={() => navigate(`/servers/ip-lists/${listId}/items/${item.id}/logs`)}
                        />
                        <IconActionButton label="修改 IP" icon={PencilSimpleIcon} onClick={() => openEdit(item)} />
                        <IconActionButton label="删除 IP" icon={TrashIcon} onClick={() => setDeleteItem(item)} />
                      </div>
                    </Table.Cell>
                  </Table.Row>
                ))}
              </Table.Body>
            </Table>
          )}
        </>
      )}

      {section === 'update' && (
        <div className="flex flex-col gap-5">
          <Text variant="heading" size="lg" as="h2">
            修改名单
          </Text>
          {loading ? (
            <LoadingState />
          ) : (
            <div className="flex max-w-xl flex-col gap-4 border-t border-kumo-line pt-5">
              <Input label="名单名称" value={name} onChange={(e) => setName(e.target.value)} />
              <Input label="代号" value={code} onChange={(e) => setCode(e.target.value)} />
              <Input label="描述" value={description} onChange={(e) => setDescription(e.target.value)} />
              <div>
                <Button variant="primary" loading={saving} onClick={saveList}>
                  保存名单
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {section === 'test' && (
        <div className="flex flex-col gap-5">
          <Text variant="heading" size="lg" as="h2">
            名单测试
          </Text>
          {loading ? (
            <LoadingState />
          ) : (
            <div className="flex max-w-xl flex-col gap-4 border-t border-kumo-line pt-5">
              <div className="flex flex-wrap items-end gap-2">
                <Input
                  label="IP 地址"
                  placeholder="1.2.3.4"
                  value={testIP}
                  onChange={(e) => setTestIP(e.target.value)}
                  className="w-52"
                />
                <Button variant="secondary" loading={saving} onClick={testStatus}>
                  测试
                </Button>
              </div>
              {testResult && (
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={testResult.isFound ? 'success' : 'secondary'}>
                    {testResult.isFound ? '命中名单' : '未命中'}
                  </Badge>
                  <Text variant="secondary" size="sm">
                    {testResult.isAllowed ? '允许访问' : '禁止访问'}
                    {testResult.error ? ` · ${String(testResult.error)}` : ''}
                  </Text>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {section === 'transfer' && (
        <div className="flex flex-col gap-5">
          <Text variant="heading" size="lg" as="h2">
            导入 / 导出
          </Text>
          {loading ? (
            <LoadingState />
          ) : (
            <>
              <section className="flex flex-col gap-3 border-t border-kumo-line pt-5">
                <Text variant="heading" as="h3">
                  导出 IP 列表
                </Text>
                <Textarea aria-label="导出 IP 列表" rows={10} value={exportText} readOnly />
              </section>
              <section className="flex flex-col gap-3 border-t border-kumo-line pt-5">
                <Text variant="heading" as="h3">
                  导入 IP 列表
                </Text>
                <Textarea
                  label="每行一条，支持 IP,备注"
                  rows={10}
                  placeholder={'1.2.3.4,手动封禁\n5.6.7.0/24'}
                  value={importText}
                  onChange={(e) => setImportText(e.target.value)}
                />
                <div>
                  <Button variant="primary" loading={saving} onClick={importItems}>
                    导入
                  </Button>
                </div>
              </section>
            </>
          )}
        </div>
      )}

      {section !== 'items' && section !== 'update' && section !== 'test' && section !== 'transfer' && (
        <div className="flex flex-col gap-3">
          <Text variant="heading" size="lg" as="h2">
            未找到页面
          </Text>
          <Button variant="secondary" onClick={() => navigate(base)}>
            返回 IP 条目
          </Button>
        </div>
      )}

      <FormDialog
        open={addOpen}
        onOpenChange={setAddOpen}
        title={editingItem ? '修改 IP 条目' : '添加 IP 条目'}
        loading={saving}
        onSubmit={saveItem}
      >
        <Input label="IP 地址 / 起始 IP *" value={ipFrom} onChange={(e) => setIpFrom(e.target.value)} />
        <Input label="结束 IP（可选）" value={ipTo} onChange={(e) => setIpTo(e.target.value)} />
        <Input label="备注原因" value={reason} onChange={(e) => setReason(e.target.value)} />
      </FormDialog>
      <ConfirmDialog
        open={deleteItem !== null}
        onOpenChange={(open) => !open && setDeleteItem(null)}
        title="删除 IP 条目"
        description={`确定要删除 IP「${deleteItem?.value || deleteItem?.ipFrom || ''}」吗？`}
        confirmText="删除"
        loading={saving}
        onConfirm={removeItem}
      />
      <ConfirmDialog
        open={batchDeleteOpen}
        onOpenChange={setBatchDeleteOpen}
        title="批量删除 IP 条目"
        description={`确定要删除选中的 ${selectedIds.length} 个 IP 条目吗？`}
        confirmText="删除"
        loading={saving}
        onConfirm={removeSelectedItems}
      />
      <ConfirmDialog
        open={deleteCountOpen}
        onOpenChange={setDeleteCountOpen}
        title="批量删除搜索结果"
        description={`确定要批量删除当前搜索条件下最多 ${Math.min(items?.total || 0, 100000)} 个 IP 条目吗？`}
        confirmText="删除"
        loading={saving}
        onConfirm={removeFilteredItems}
      />
    </DetailPageFrame>
  )
}

export function IPItemAccessLogsPage() {
  const { listId = '', itemId = '' } = useParams()
  const navigate = useNavigate()
  const [data, setData] = useState<{
    ipFrom: string
    ipTo: string
    day: string
    items: {
      requestId: string
      remoteAddr: string
      host: string
      requestMethod: string
      requestURI: string
      status: number
      bytesSent: number
      requestTime: number
      timeLocal: string
      userAgent: string
    }[]
  } | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      setData(await api.get(`/servers/ip-lists/items/${itemId}/access-logs`))
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载访问日志失败')
    } finally {
      setLoading(false)
    }
  }, [itemId])
  useEffect(() => {
    void load()
  }, [load])

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <PageHeader
        back={
          <Button variant="ghost" size="sm" icon={ArrowLeftIcon} onClick={() => navigate(`/servers/ip-lists/${listId}`)}>
            返回 IP 条目
          </Button>
        }
        title="IP 访问日志"
        description={data ? `${data.ipFrom}${data.ipTo ? ` - ${data.ipTo}` : ''} · ${data.day}` : undefined}
      />
      {error && <ErrorBanner message={error} onRetry={load} />}
      {loading ? (
        <LoadingState />
      ) : !data || data.items.length === 0 ? (
        <EmptyState title="暂无访问日志" />
      ) : (
        <Table>
          <Table.Header>
            <Table.Row>
              <Table.Head>状态</Table.Head>
              <Table.Head>客户端 IP</Table.Head>
              <Table.Head>请求</Table.Head>
              <Table.Head>耗时</Table.Head>
              <Table.Head>时间</Table.Head>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {data.items.map((item) => (
              <Table.Row key={item.requestId}>
                <Table.Cell>
                  <Badge variant={item.status >= 400 ? 'error' : 'success'}>{item.status}</Badge>
                </Table.Cell>
                <Table.Cell>{item.remoteAddr}</Table.Cell>
                <Table.Cell>
                  {item.requestMethod} {item.host}
                  {item.requestURI}
                </Table.Cell>
                <Table.Cell>{item.requestTime.toFixed(3)}s</Table.Cell>
                <Table.Cell>{item.timeLocal}</Table.Cell>
              </Table.Row>
            ))}
          </Table.Body>
        </Table>
      )}
    </div>
  )
}
