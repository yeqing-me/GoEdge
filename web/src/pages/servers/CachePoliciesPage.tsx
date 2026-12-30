import { Badge } from '@cloudflare/kumo/components/badge'
import { Button } from '@cloudflare/kumo/components/button'
import { Input } from '@cloudflare/kumo/components/input'
import { Select } from '@cloudflare/kumo/components/select'
import { Table } from '@/components/common/Table'
import { Text } from '@cloudflare/kumo/components/text'
import { Plus as PlusIcon, Trash2 as TrashIcon } from 'lucide-react'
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
  StatusBadge,
} from '@/components/common'

interface CachePolicyItem {
  id: number
  name: string
  description: string
  type: string
  typeName?: string
  isOn: boolean
  capacity: string
  memoryCapacity?: string
  countClusters?: number
}

export function CachePoliciesPage() {
  const navigate = useNavigate()
  const [data, setData] = useState<PagedResult<CachePolicyItem> | null>(null)
  const [clusters, setClusters] = useState<{ id: number; name: string }[]>([])
  const [clusterId, setClusterId] = useState('0')
  const [storageType, setStorageType] = useState('')
  const [keyword, setKeyword] = useState('')
  const [searchInput, setSearchInput] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [type, setType] = useState('file')
  const [dir, setDir] = useState('/opt/cache')
  const [description, setDescription] = useState('')
  const [saving, setSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<CachePolicyItem | null>(null)

  const load = useCallback(
    (p = page) => {
      setLoading(true)
      setError('')
      api
        .get<PagedResult<CachePolicyItem>>('/servers/cache-policies', {
          page: p,
          size: pageSize,
          clusterId: Number(clusterId) || undefined,
          storageType: storageType || undefined,
          keyword,
        })
        .then(setData)
        .catch((err) => setError(err instanceof ApiError ? err.message : '加载缓存策略失败'))
        .finally(() => setLoading(false))
    },
    [page, pageSize, clusterId, storageType, keyword],
  )

  useEffect(() => {
    load(page)
  }, [page, load])

  useEffect(() => {
    api
      .get<PagedResult<{ id: number; name: string }>>('/clusters', { page: 1, size: 200 })
      .then((res) => setClusters(res.items))
      .catch(() => {})
  }, [])

  async function handleCreate() {
    setSaving(true)
    try {
      await api.post('/servers/cache-policies', { name, type, dir, description })
      setOpen(false)
      setName('')
      setDescription('')
      load(1)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '创建缓存策略失败')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return
    setSaving(true)
    try {
      await api.delete(`/servers/cache-policies/${deleteTarget.id}`)
      setDeleteTarget(null)
      load(page)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '删除失败')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <PageHeader
        title="缓存策略"
        description="管理边缘节点磁盘与内存缓存存储策略"
        actions={
          <Button variant="primary" icon={PlusIcon} onClick={() => setOpen(true)}>
            创建缓存策略
          </Button>
        }
      />

      {error && <ErrorBanner message={error} onRetry={() => load(page)} />}

      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          setPage(1)
          setKeyword(searchInput.trim())
        }}
      >
        <Select
          aria-label="集群"
          value={clusterId}
          onValueChange={(v) => {
            setClusterId(String(v ?? '0'))
            setPage(1)
          }}
          items={[{ value: '0', label: '全部集群' }, ...clusters.map((c) => ({ value: String(c.id), label: c.name }))]}
        />
        <Select
          aria-label="存储类型"
          value={storageType}
          onValueChange={(v) => {
            setStorageType(String(v ?? ''))
            setPage(1)
          }}
          items={[
            { value: '', label: '全部存储类型' },
            { value: 'file', label: '文件磁盘缓存' },
            { value: 'memory', label: '内存缓存' },
          ]}
        />
        <Input
          placeholder="搜索策略名称..."
          aria-label="搜索策略名称"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          className="w-56"
        />
        <Button type="submit" variant="secondary">
          搜索
        </Button>
        {(keyword || clusterId !== '0' || storageType) && (
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              setKeyword('')
              setSearchInput('')
              setClusterId('0')
              setStorageType('')
              setPage(1)
            }}
          >
            清除条件
          </Button>
        )}
      </form>

      {loading ? (
        <LoadingState />
      ) : !data || data.items.length === 0 ? (
        <EmptyState title="暂无缓存策略" />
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
              <Table.Head>策略名称</Table.Head>
              <Table.Head>存储类型</Table.Head>
              <Table.Head>容量限制</Table.Head>
              <Table.Head>集群数</Table.Head>
              <Table.Head>状态</Table.Head>
              <Table.Head className="w-24">操作</Table.Head>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {data.items.map((item) => (
              <Table.Row
                key={item.id}
                className="cursor-pointer"
                onClick={() => navigate(`/servers/components/cache/${item.id}`)}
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
                  <Badge variant="secondary">{item.typeName || (item.type === 'memory' ? '内存' : '文件磁盘')}</Badge>
                </Table.Cell>
                <Table.Cell>
                  <div className="flex flex-col gap-0.5">
                    <Text size="sm">{item.capacity || '不限'}</Text>
                    {item.type === 'file' && item.memoryCapacity && (
                      <Text variant="secondary" size="xs">
                        内存：{item.memoryCapacity}
                      </Text>
                    )}
                  </div>
                </Table.Cell>
                <Table.Cell>
                  <Badge variant="secondary">{item.countClusters ?? 0}</Badge>
                </Table.Cell>
                <Table.Cell>
                  <StatusBadge active={item.isOn} />
                </Table.Cell>
                <Table.Cell onClick={(e) => e.stopPropagation()}>
                  <IconActionButton label="删除策略" icon={TrashIcon} onClick={() => setDeleteTarget(item)} />
                </Table.Cell>
              </Table.Row>
            ))}
          </Table.Body>
        </Table>
      )}

      <FormDialog open={open} onOpenChange={setOpen} title="创建缓存策略" loading={saving} onSubmit={handleCreate}>
        <Input label="策略名称 *" value={name} onChange={(e) => setName(e.target.value)} />
        <Select
          label="存储类型"
          value={type}
          onValueChange={(v) => setType(String(v ?? 'file'))}
          items={[
            { value: 'file', label: '文件磁盘缓存' },
            { value: 'memory', label: '内存缓存' },
          ]}
        />
        {type === 'file' && (
          <div className="flex flex-col gap-1">
            <Input label="缓存目录" value={dir} onChange={(e) => setDir(e.target.value)} />
            <Text variant="secondary" size="xs">存放文件缓存的目录，通常填写绝对路径。</Text>
          </div>
        )}
        <Input label="备注" value={description} onChange={(e) => setDescription(e.target.value)} />
      </FormDialog>

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="删除缓存策略"
        description={`确定要删除缓存策略「${deleteTarget?.name ?? ''}」吗？`}
        confirmText="删除"
        loading={saving}
        onConfirm={handleDelete}
      />
    </div>
  )
}
