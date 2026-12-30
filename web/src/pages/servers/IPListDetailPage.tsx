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
import { DateTimeInput } from '@/components/DateTimeInput'
import { DetailPageFrame, DetailSidebar, type SideNavGroup } from '@/components/DetailSidebar'
import { FileDropTextarea } from '@/components/FileDropTextarea'
import { FileUploadField } from '@/components/FileUploadField'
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
  type?: string
  eventLevel?: string
  expiredAt?: number
  reason: string
  isRead?: boolean
  isGlobal?: boolean
  listType?: string
  serverId?: number
  nodeId?: number
  sourcePolicyName?: string
  sourceGroupName?: string
  sourceSetName?: string
  sourceServerName?: string
  sourceNodeName?: string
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
  const [itemType, setItemType] = useState('ipv4')
  const [itemEventLevel, setItemEventLevel] = useState('')
  const [itemExpiredAt, setItemExpiredAt] = useState(0)
  const [deleteItem, setDeleteItem] = useState<IPItem | null>(null)
  const [batchOpen, setBatchOpen] = useState(false)
  const [batchText, setBatchText] = useState('')
  const [batchEventLevel, setBatchEventLevel] = useState('')
  const [firewallPolicies, setFirewallPolicies] = useState<{ id: number; name: string; isSelected: boolean }[]>([])
  const [importFile, setImportFile] = useState<{ fileId: number; filename: string; size: number } | null>(null)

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
      } else if (section === 'firewall') {
        const res = await api.get<{ items?: { id: number; name: string; isSelected: boolean }[] }>(
          `/servers/ip-lists/${listId}/firewall-policies`,
        )
        setFirewallPolicies(res.items ?? [])
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载 IP名单失败')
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
      setNotice('保存成功')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }

  function formatExpiredAt(value?: number) {
    if (!value || value <= 0) return '不过期'
    return new Date(value * 1000).toLocaleString('zh-CN', { hour12: false })
  }
  function openAdd() {
    setEditingItem(null)
    setIpFrom('')
    setIpTo('')
    setReason('')
    setItemType('ipv4')
    setItemEventLevel('')
    setItemExpiredAt(0)
    setAddOpen(true)
  }
  function openEdit(item: IPItem) {
    setEditingItem(item)
    setIpFrom(item.value || item.ipFrom)
    setIpTo(item.ipTo || '')
    setReason(item.reason || '')
    setItemType(item.type || 'ipv4')
    setItemEventLevel(item.eventLevel || '')
    setItemExpiredAt(item.expiredAt || 0)
    setAddOpen(true)
  }
  async function saveItem() {
    setSaving(true)
    setError('')
    try {
      const expiredAt = itemExpiredAt
      if (editingItem) {
        await api.put(`/servers/ip-lists/${listId}/items/${editingItem.id}`, {
          value: ipFrom,
          ipFrom,
          ipTo,
          reason,
          expiredAt,
          type: itemType,
          eventLevel: itemEventLevel,
        })
        setNotice('IP条目已更新')
      } else {
        await api.post(`/servers/ip-lists/${listId}/items`, {
          ipFrom,
          ipTo,
          reason,
          expiredAt,
          type: itemType,
          eventLevel: itemEventLevel,
        })
        setNotice('IP条目已添加')
      }
      setAddOpen(false)
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存 IP条目失败')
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
      setError(err instanceof ApiError ? err.message : '删除 IP条目失败')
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
      setNotice(`已批量删除 ${res.count} 个 IP条目`)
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
      setNotice('已批量删除 IP条目')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '批量删除 IP条目失败')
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
  async function importFileItems(fileId: number) {
    if (!fileId) return
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const res = await api.post<{ count: number }>(`/servers/ip-lists/${listId}/items/import-file`, { fileId })
      setNotice(`已从文件导入 ${res.count} 条 IP`)
      setImportFile(null)
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '文件导入失败')
    } finally {
      setSaving(false)
    }
  }
  async function batchAdd() {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const res = await api.post<{ count: number }>(`/servers/ip-lists/${listId}/items/import`, {
        text: batchText,
        eventLevel: batchEventLevel,
      })
      setNotice(`已批量添加 ${res.count} 条 IP`)
      setBatchOpen(false)
      setBatchText('')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '批量添加失败')
    } finally {
      setSaving(false)
    }
  }
  async function bindPolicy(policyId: number, bind: boolean) {
    setSaving(true)
    setError('')
    try {
      if (bind) {
        await api.post(`/servers/ip-lists/${listId}/firewall-policies`, { policyId })
      } else {
        await api.delete(`/servers/ip-lists/${listId}/firewall-policies/${policyId}`)
      }
      setNotice(bind ? '已绑定 WAF策略' : '已解绑 WAF策略')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '操作失败')
    } finally {
      setSaving(false)
    }
  }

  const groups: SideNavGroup[] = [
    {
      title: 'IP名单',
      items: [
        { label: 'IP条目', to: base, end: true },
        { label: '修改名单', to: `${base}/update` },
        { label: '名单测试', to: `${base}/test` },
        { label: '导入 / 导出', to: `${base}/transfer` },
        { label: '绑定 WAF策略', to: `${base}/firewall` },
      ],
    },
    { title: '其他', items: [{ label: '返回 IP名单', to: '/servers/iplists', end: true }] },
  ]

  return (
    <DetailPageFrame
      sidebar={
        <DetailSidebar
          backTo="/servers/iplists"
          backLabel="返回 IP名单"
          title={detail?.name || `IP名单 #${listId}`}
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
              IP条目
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
              <Button variant="secondary" size="sm" onClick={() => setBatchOpen(true)}>
                批量添加
              </Button>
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
            <EmptyState title="暂无 IP条目" />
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
                      aria-label="全选 IP条目"
                      checked={items.items.length > 0 && selectedIds.length === items.items.length}
                      onCheckedChange={(checked) =>
                        setSelectedIds(checked === true ? items.items.map((item) => item.id) : [])
                      }
                    />
                  </Table.Head>
                  <Table.Head>IP / 起始 IP</Table.Head>
                  <Table.Head>结束 IP</Table.Head>
                  <Table.Head>类型</Table.Head>
                  <Table.Head>级别</Table.Head>
                  <Table.Head>过期时间</Table.Head>
                  <Table.Head>来源</Table.Head>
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
                    <Table.Cell>
                      <div className="flex items-center gap-1">
                        {item.value || item.ipFrom}
                        {item.isRead === false && <Badge variant="beta">New</Badge>}
                      </div>
                    </Table.Cell>
                    <Table.Cell>{item.ipTo || '-'}</Table.Cell>
                    <Table.Cell>{item.type || '-'}</Table.Cell>
                    <Table.Cell>{item.eventLevel || '-'}</Table.Cell>
                    <Table.Cell>
                      <Text variant="secondary" size="xs">
                        {formatExpiredAt(item.expiredAt)}
                      </Text>
                    </Table.Cell>
                    <Table.Cell>
                      <Text variant="secondary" size="xs">
                        {[item.sourcePolicyName, item.sourceGroupName, item.sourceSetName, item.sourceServerName, item.sourceNodeName]
                          .filter(Boolean)
                          .join(' / ') || '-'}
                      </Text>
                    </Table.Cell>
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
                          onClick={() => navigate(`/servers/iplists/${listId}/items/${item.id}/logs`)}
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
              <div className="flex flex-col gap-1">
                <Input label="代号" value={code} onChange={(e) => setCode(e.target.value)} />
                <Text variant="secondary" size="xs">可选参数，只能是英文字母、数字、中划线、下划线的组合。</Text>
              </div>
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
                <div className="flex flex-col gap-1">
                  <Input
                    label="IP地址"
                    placeholder="1.2.3.4"
                    value={testIP}
                    onChange={(e) => setTestIP(e.target.value)}
                    className="w-52"
                  />
                  <Text variant="secondary" size="xs">要检查的IP。</Text>
                </div>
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
                <Text variant="secondary" size="xs">导出所有的IP，并以文件格式下载。注意v1.3.5版本及以后导出的数据不能在之前的版本中导入。</Text>
                <div className="flex flex-wrap gap-2">
                  {['txt', 'csv', 'json', 'xlsx'].map((format) => (
                    <a
                      key={format}
                      className="inline-flex h-9 items-center rounded-lg border border-kumo-line px-3 text-sm font-medium text-kumo-default hover:bg-kumo-tint"
                      href={`/api/v1/servers/ip-lists/${listId}/items/export-file?format=${format}`}
                    >
                      导出 {format.toUpperCase()}
                    </a>
                  ))}
                </div>
                <Textarea aria-label="导出 IP 列表" rows={10} value={exportText} readOnly />
              </section>
              <section className="flex flex-col gap-3 border-t border-kumo-line pt-5">
                <Text variant="heading" as="h3">
                  从文件导入（支持 xlsx / csv / json / txt）
                </Text>
                <div className="flex flex-col gap-1">
                  <FileUploadField
                    label="选择 IP 列表文件"
                    accept=".xlsx,.csv,.json,.txt"
                    fileId={importFile?.fileId}
                    onUploaded={(file) => {
                      setImportFile(file)
                      void importFileItems(file.fileId)
                    }}
                    onClear={() => setImportFile(null)}
                  />
                  <Text variant="secondary" size="xs">文件名类似于ip-list-123.xxx，支持Excel、CSV、JSON和纯文本TXT。</Text>
                </div>
              </section>
              <section className="flex flex-col gap-3 border-t border-kumo-line pt-5">
                <Text variant="heading" as="h3">
                  粘贴导入 IP 列表
                </Text>
                <FileDropTextarea
                  label="每行一条，支持 IP,过期时间戳,类型,级别,备注"
                  rows={10}
                  placeholder={'1.2.3.4,0,ipv4,warning,手动封禁\n5.6.7.0/24'}
                  value={importText}
                  onChange={setImportText}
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

      {section === 'firewall' && (
        <div className="flex flex-col gap-5">
          <Text variant="heading" size="lg" as="h2">
            绑定 WAF策略
          </Text>
          {loading ? (
            <LoadingState />
          ) : firewallPolicies.length === 0 ? (
            <EmptyState title="暂无 WAF策略" />
          ) : (
            <Table>
              <Table.Header>
                <Table.Row>
                  <Table.Head>策略名称</Table.Head>
                  <Table.Head>状态</Table.Head>
                  <Table.Head className="w-28">操作</Table.Head>
                </Table.Row>
              </Table.Header>
              <Table.Body>
                {firewallPolicies.map((policy) => (
                  <Table.Row key={policy.id}>
                    <Table.Cell>{policy.name}</Table.Cell>
                    <Table.Cell>
                      <Badge variant={policy.isSelected ? 'success' : 'secondary'}>{policy.isSelected ? '已绑定' : '未绑定'}</Badge>
                    </Table.Cell>
                    <Table.Cell>
                      <Button
                        variant={policy.isSelected ? 'ghost' : 'secondary'}
                        size="sm"
                        loading={saving}
                        onClick={() => void bindPolicy(policy.id, !policy.isSelected)}
                      >
                        {policy.isSelected ? '解绑' : '绑定'}
                      </Button>
                    </Table.Cell>
                  </Table.Row>
                ))}
              </Table.Body>
            </Table>
          )}
        </div>
      )}

      {section !== 'items' && section !== 'update' && section !== 'test' && section !== 'transfer' && section !== 'firewall' && (
        <div className="flex flex-col gap-3">
          <Text variant="heading" size="lg" as="h2">
            未找到页面
          </Text>
          <Button variant="secondary" onClick={() => navigate(base)}>
            返回 IP条目
          </Button>
        </div>
      )}

      <FormDialog
        open={addOpen}
        onOpenChange={setAddOpen}
        title={editingItem ? '修改 IP条目' : '添加 IP条目'}
        loading={saving}
        onSubmit={saveItem}
      >
        <div className="flex flex-col gap-1">
          <Input label="IP地址 / 起始 IP *" value={ipFrom} onChange={(e) => setIpFrom(e.target.value)} />
          <Text variant="secondary" size="xs">支持IPv4和IPv6；支持三种格式：单个IP（比如192.168.1.100）、IP范围（比如192.168.1.1-192.168.1.255）、CIDR（比如192.168.1.1/24）。</Text>
        </div>
        <Input label="结束 IP（可选）" value={ipTo} onChange={(e) => setIpTo(e.target.value)} />
        <div className="flex flex-col gap-1">
          <Select
            label="IP 类型"
            value={itemType}
            onValueChange={(v) => setItemType(String(v ?? 'ipv4'))}
            items={[
              { value: 'ipv4', label: 'IPv4' },
              { value: 'ipv6', label: 'IPv6' },
            ]}
          />
          <Text variant="secondary" size="xs">{itemType === 'ipv6' ? '单个IPv6或一个IPv6范围。' : '单个IPv4或一个IPv4范围。'}</Text>
        </div>
        <div className="flex flex-col gap-1">
          <Select
            label="事件级别"
            value={itemEventLevel}
            onValueChange={(v) => setItemEventLevel(String(v ?? ''))}
            items={[
              { value: '', label: '默认级别' },
              { value: 'debug', label: '调试' },
              { value: 'notice', label: '通知' },
              { value: 'warning', label: '警告' },
              { value: 'error', label: '错误' },
              { value: 'critical', label: '严重' },
              { value: 'fatal', label: '致命' },
            ]}
          />
          <Text variant="secondary" size="xs">
            {itemEventLevel === 'debug'
              ? '仅作为调试用途'
              : itemEventLevel === 'notice'
                ? '需要通知的事件'
                : itemEventLevel === 'warning'
                  ? '需要警告的事件'
                  : itemEventLevel === 'error'
                    ? '发生系统错误的事件'
                    : itemEventLevel === 'critical'
                      ? '性质较为严重的事件'
                      : itemEventLevel === 'fatal'
                        ? '对系统有重大影响的事件'
                        : ''}
          </Text>
        </div>
        <div className="flex flex-col gap-1">
          <DateTimeInput label="过期时间（可选）" value={itemExpiredAt} onChange={setItemExpiredAt} />
          <Text variant="secondary" size="xs">在加入名单某一段时间后会失效，留空表示永久有效。</Text>
        </div>
        <Input label="备注原因" value={reason} onChange={(e) => setReason(e.target.value)} />
      </FormDialog>
      <FormDialog
        open={batchOpen}
        onOpenChange={setBatchOpen}
        title="批量添加 IP条目"
        loading={saving}
        onSubmit={batchAdd}
      >
        <FileDropTextarea
          label="每行一条，支持 IP,过期时间戳,类型,级别,备注"
          rows={8}
          value={batchText}
          onChange={setBatchText}
        />
        <div className="flex flex-col gap-1">
          <Select
            label="事件级别"
            value={batchEventLevel}
            onValueChange={(v) => setBatchEventLevel(String(v ?? ''))}
            items={[
              { value: '', label: '默认级别' },
              { value: 'debug', label: '调试' },
              { value: 'notice', label: '通知' },
              { value: 'warning', label: '警告' },
              { value: 'error', label: '错误' },
              { value: 'critical', label: '严重' },
              { value: 'fatal', label: '致命' },
            ]}
          />
          <Text variant="secondary" size="xs">
            {batchEventLevel === 'debug'
              ? '仅作为调试用途'
              : batchEventLevel === 'notice'
                ? '需要通知的事件'
                : batchEventLevel === 'warning'
                  ? '需要警告的事件'
                  : batchEventLevel === 'error'
                    ? '发生系统错误的事件'
                    : batchEventLevel === 'critical'
                      ? '性质较为严重的事件'
                      : batchEventLevel === 'fatal'
                        ? '对系统有重大影响的事件'
                        : ''}
          </Text>
        </div>
      </FormDialog>
      <ConfirmDialog
        open={deleteItem !== null}
        onOpenChange={(open) => !open && setDeleteItem(null)}
        title="删除 IP条目"
        description={`确定要删除 IP「${deleteItem?.value || deleteItem?.ipFrom || ''}」吗？`}
        confirmText="删除"
        loading={saving}
        onConfirm={removeItem}
      />
      <ConfirmDialog
        open={batchDeleteOpen}
        onOpenChange={setBatchDeleteOpen}
        title="批量删除 IP条目"
        description={`确定要删除选中的 ${selectedIds.length} 个 IP条目吗？`}
        confirmText="删除"
        loading={saving}
        onConfirm={removeSelectedItems}
      />
      <ConfirmDialog
        open={deleteCountOpen}
        onOpenChange={setDeleteCountOpen}
        title="批量删除搜索结果"
        description={`确定要批量删除当前搜索条件下最多 ${Math.min(items?.total || 0, 100000)} 个 IP条目吗？`}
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
          <Button variant="ghost" size="sm" icon={ArrowLeftIcon} onClick={() => navigate(`/servers/iplists/${listId}`)}>
            返回 IP条目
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
