import { Badge } from '@cloudflare/kumo/components/badge'
import { Button } from '@cloudflare/kumo/components/button'
import { Input } from '@cloudflare/kumo/components/input'
import { Select } from '@cloudflare/kumo/components/select'
import { Switch } from '@cloudflare/kumo/components/switch'
import { Table } from '@/components/common/Table'
import { Tabs } from '@cloudflare/kumo/components/tabs'
import { Text } from '@cloudflare/kumo/components/text'
import { Plus as PlusIcon, Trash2 as TrashIcon } from 'lucide-react'
import { TipMessageBox } from '@/components/TipMessageBox'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ApiError, api, type PagedResult } from '@/api/client'
import {
  ConfirmDialog,
  EmptyState,
  ErrorBanner,
  FormDialog,
  IconActionButton,
  LoadingState,
  PageHeader,
  PaginationBar,
} from '@/components/common'

interface IPListItem {
  id: number
  name: string
  type: string
  code: string
  description: string
  isGlobal: boolean
  countItems: number
}

interface IPItemRecord {
  id: number
  ipFrom: string
  ipTo: string
  reason: string
  createdTime: string
}

export function IPListsPage() {
  const navigate = useNavigate()
  const [listType, setListType] = useState('black')
  const [data, setData] = useState<PagedResult<IPListItem> | null>(null)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [createOpen, setCreateOpen] = useState(false)
  const [name, setName] = useState('')
  const [type, setType] = useState('black')
  const [description, setDescription] = useState('')
  const [isGlobal, setIsGlobal] = useState(false)
  const [saving, setSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<IPListItem | null>(null)

  const [activeList, setActiveList] = useState<IPListItem | null>(null)
  const [ipItems, setIpItems] = useState<PagedResult<IPItemRecord> | null>(null)
  const [addIPOpen, setAddIPOpen] = useState(false)
  const [ipFrom, setIpFrom] = useState('')
  const [ipTo, setIpTo] = useState('')
  const [reason, setReason] = useState('')

  const load = useCallback(
    (p = page) => {
      setLoading(true)
      setError('')
      api
        .get<PagedResult<IPListItem>>('/servers/ip-lists', { page: p, size: pageSize, type: listType })
        .then(setData)
        .catch((err) => setError(err instanceof ApiError ? err.message : '加载 IP 名单失败'))
        .finally(() => setLoading(false))
    },
    [page, pageSize, listType],
  )

  useEffect(() => {
    load(page)
  }, [page, load])

  const loadListItems = useCallback((list: IPListItem) => {
    setActiveList(list)
    api
      .get<PagedResult<IPItemRecord>>(`/servers/ip-lists/${list.id}/items`, { page: 1, size: 50 })
      .then(setIpItems)
      .catch((err) => setError(err instanceof ApiError ? err.message : '加载 IP 列表失败'))
  }, [])

  async function handleCreateList() {
    setSaving(true)
    try {
      await api.post('/servers/ip-lists', { name, type, description, isGlobal })
      setCreateOpen(false)
      setName('')
      setDescription('')
      load(1)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '创建 IP 名单失败')
    } finally {
      setSaving(false)
    }
  }

  async function handleDeleteList() {
    if (!deleteTarget) return
    setSaving(true)
    try {
      await api.delete(`/servers/ip-lists/${deleteTarget.id}`)
      if (activeList?.id === deleteTarget.id) {
        setActiveList(null)
        setIpItems(null)
      }
      setDeleteTarget(null)
      load(page)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '删除失败')
    } finally {
      setSaving(false)
    }
  }

  async function handleAddIP() {
    if (!activeList) return
    setSaving(true)
    try {
      await api.post(`/servers/ip-lists/${activeList.id}/items`, { ipFrom, ipTo, reason })
      setAddIPOpen(false)
      setIpFrom('')
      setIpTo('')
      setReason('')
      loadListItems(activeList)
      load(page)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '添加 IP 失败')
    } finally {
      setSaving(false)
    }
  }

  async function handleDeleteIP(itemId: number) {
    if (!activeList) return
    try {
      await api.delete(`/servers/ip-lists/${activeList.id}/items/${itemId}`)
      loadListItems(activeList)
      load(page)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '删除 IP 失败')
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <PageHeader
        title="IP 名单"
        description="管理公共黑名单、白名单与灰名单及 IP 条目"
        actions={
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                api
                  .post('/servers/ip-lists/read-all')
                  .then(() => load(page))
                  .catch((err) => setError(err instanceof ApiError ? err.message : '操作失败'))
              }}
            >
              全部设为已读
            </Button>
            <Button variant="primary" icon={PlusIcon} onClick={() => setCreateOpen(true)}>
              创建名单
            </Button>
          </div>
        }
      />

      <TipMessageBox code="iplist-public-tip">这里是公用的 IP 名单，可以在 WAF 策略里直接引用。</TipMessageBox>

      <Tabs className="w-fit max-w-full"
        variant="segmented"
        value={listType}
        onValueChange={(v) => {
          setListType(v)
          setPage(1)
          setActiveList(null)
        }}
        tabs={[
          { value: 'black', label: '黑名单' },
          { value: 'white', label: '白名单' },
          { value: 'grey', label: '灰名单' },
        ]}
      />

      {error && <ErrorBanner message={error} onRetry={() => load(page)} />}

      {loading ? (
        <LoadingState />
      ) : !data || data.items.length === 0 ? (
        <EmptyState title="暂无 IP 名单" />
      ) : (
        <Table
          footer={
            <PaginationBar
              page={data.page}
              perPage={data.size}
              total={data.total}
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
              <Table.Head>名单名称</Table.Head>
              <Table.Head>IP 数量</Table.Head>
              <Table.Head>全局生效</Table.Head>
              <Table.Head className="w-40">操作</Table.Head>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {data.items.map((item) => (
              <Table.Row
                key={item.id}
                className="cursor-pointer"
                onClick={() => navigate(`/servers/iplists/${item.id}`)}
              >
                <Table.Cell>
                  <div className="flex flex-col">
                    <Text size="sm">{item.name}</Text>
                    {item.description && (
                      <Text variant="secondary" size="xs">
                        {item.description}
                      </Text>
                    )}
                  </div>
                </Table.Cell>
                <Table.Cell>
                  <Badge variant="secondary">{item.countItems}</Badge>
                </Table.Cell>
                <Table.Cell>
                  <Badge variant={item.isGlobal ? 'success' : 'secondary'}>
                    {item.isGlobal ? '全局' : '局部'}
                  </Badge>
                </Table.Cell>
                <Table.Cell onClick={(e) => e.stopPropagation()}>
                  <div className="flex items-center gap-1">
                    <Button variant="secondary" size="sm" onClick={() => loadListItems(item)}>
                      查看 IP
                    </Button>
                    <IconActionButton label="删除名单" icon={TrashIcon} onClick={() => setDeleteTarget(item)} />
                  </div>
                </Table.Cell>
              </Table.Row>
            ))}
          </Table.Body>
        </Table>
      )}

      {activeList && (
        <section className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <Text variant="heading" as="h2">
              {activeList.name} — IP 条目
            </Text>
            <Button variant="primary" icon={PlusIcon} onClick={() => setAddIPOpen(true)}>
              添加 IP
            </Button>
          </div>
          {!ipItems || ipItems.items.length === 0 ? (
            <Text variant="secondary" size="sm">
              该名单暂无 IP 条目
            </Text>
          ) : (
            <Table>
              <Table.Header>
                <Table.Row>
                  <Table.Head>IP / 起始 IP</Table.Head>
                  <Table.Head>结束 IP</Table.Head>
                  <Table.Head>备注原因</Table.Head>
                  <Table.Head>添加时间</Table.Head>
                  <Table.Head className="w-20">操作</Table.Head>
                </Table.Row>
              </Table.Header>
              <Table.Body>
                {ipItems.items.map((ip) => (
                  <Table.Row key={ip.id}>
                    <Table.Cell>{ip.ipFrom}</Table.Cell>
                    <Table.Cell>{ip.ipTo || '-'}</Table.Cell>
                    <Table.Cell>{ip.reason || '-'}</Table.Cell>
                    <Table.Cell>
                      <Text variant="secondary" size="xs">
                        {ip.createdTime}
                      </Text>
                    </Table.Cell>
                    <Table.Cell>
                      <IconActionButton label="删除 IP" icon={TrashIcon} onClick={() => handleDeleteIP(ip.id)} />
                    </Table.Cell>
                  </Table.Row>
                ))}
              </Table.Body>
            </Table>
          )}
        </section>
      )}

      <FormDialog open={createOpen} onOpenChange={setCreateOpen} title="创建 IP 名单" loading={saving} onSubmit={handleCreateList}>
        <Input label="名单名称 *" value={name} onChange={(e) => setName(e.target.value)} />
        <Select
          label="类型"
          value={type}
          onValueChange={(v) => setType(String(v ?? 'black'))}
          items={[
            { value: 'black', label: '黑名单' },
            { value: 'white', label: '白名单' },
            { value: 'grey', label: '灰名单' },
          ]}
        />
        <Switch label="全局生效" checked={isGlobal} onCheckedChange={setIsGlobal} />
        <Input label="备注" value={description} onChange={(e) => setDescription(e.target.value)} />
      </FormDialog>

      <FormDialog open={addIPOpen} onOpenChange={setAddIPOpen} title="添加 IP 条目" loading={saving} onSubmit={handleAddIP}>
        <Input label="IP 地址 / 起始 IP *" placeholder="例如：1.2.3.4" value={ipFrom} onChange={(e) => setIpFrom(e.target.value)} />
        <Input label="结束 IP（可选，填写表示 IP 段）" value={ipTo} onChange={(e) => setIpTo(e.target.value)} />
        <Input label="原因备注" value={reason} onChange={(e) => setReason(e.target.value)} />
      </FormDialog>

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="删除 IP 名单"
        description={`确定要删除 IP 名单「${deleteTarget?.name ?? ''}」吗？`}
        confirmText="删除"
        loading={saving}
        onConfirm={handleDeleteList}
      />
    </div>
  )
}
