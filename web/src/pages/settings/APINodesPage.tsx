import { Badge } from '@cloudflare/kumo/components/badge'
import { Button } from '@cloudflare/kumo/components/button'
import { Input, Textarea } from '@cloudflare/kumo/components/input'
import { Switch } from '@cloudflare/kumo/components/switch'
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
} from '@/components/common'

interface APINodeItem {
  id: number
  name: string
  description: string
  isOn: boolean
  isPrimary: boolean
  accessAddrs: string[]
  restAccessAddrs?: string[]
  status?: {
    isActive?: boolean
    buildVersion?: string
    latestVersion?: string
    shouldUpgrade?: boolean
    canUpgrade?: boolean
    cpuUsage?: number
    memUsage?: number
    cpuUsageText?: string
    memUsageText?: string
    updatedAt?: number
  }
}

export function APINodesPage() {
  const navigate = useNavigate()
  const [data, setData] = useState<PagedResult<APINodeItem> | null>(null)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [deleteTarget, setDeleteTarget] = useState<APINodeItem | null>(null)
  const [saving, setSaving] = useState(false)
  const [createOpen, setCreateOpen] = useState(false)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [accessAddrsText, setAccessAddrsText] = useState('')
  const [isPrimary, setIsPrimary] = useState(false)

  const load = useCallback(
    (p = page) => {
      setLoading(true)
      setError('')
      api
        .get<PagedResult<APINodeItem>>('/settings/api-nodes', { page: p, size: pageSize })
        .then(setData)
        .catch((err) => setError(err instanceof ApiError ? err.message : '加载 API节点失败'))
        .finally(() => setLoading(false))
    },
    [page, pageSize],
  )

  useEffect(() => {
    load(page)
  }, [page, load])

  async function handleCreate() {
    setSaving(true)
    setError('')
    try {
      await api.post('/settings/api-nodes', {
        name,
        description,
        isOn: true,
        restIsOn: false,
        isPrimary,
        accessAddrs: accessAddrsText
          .split(/[\n,]+/)
          .map((s) => s.trim())
          .filter(Boolean),
      })
      setCreateOpen(false)
      setName('')
      setDescription('')
      setAccessAddrsText('')
      setIsPrimary(false)
      load(1)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '创建 API节点失败')
    } finally {
      setSaving(false)
    }
  }

  async function upgradeNode(node: APINodeItem) {
    setSaving(true)
    setError('')
    try {
      await api.post(`/settings/api-nodes/${node.id}/upgrade`)
      load(page)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '升级失败')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return
    setSaving(true)
    try {
      await api.delete(`/settings/api-nodes/${deleteTarget.id}`)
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
        title="API节点"
        description="管理核心 gRPC API节点集群与访问地址"
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={() => navigate('/settings/api/method-stats')}>
              方法耗时统计
            </Button>
            <Button variant="primary" size="sm" icon={PlusIcon} onClick={() => setCreateOpen(true)}>
              添加 API节点
            </Button>
          </div>
        }
      />

      {error && <ErrorBanner message={error} onRetry={() => load(page)} />}

      {loading ? (
        <LoadingState />
      ) : !data || data.items.length === 0 ? (
        <EmptyState title="暂无 API节点" />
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
              <Table.Head>节点名称</Table.Head>
              <Table.Head>GRPC / HTTP 访问地址</Table.Head>
              <Table.Head>版本</Table.Head>
              <Table.Head>CPU / 内存</Table.Head>
              <Table.Head>状态</Table.Head>
              <Table.Head className="w-24">操作</Table.Head>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {data.items.map((n) => (
              <Table.Row
                key={n.id}
                className="cursor-pointer"
                onClick={() => navigate(`/settings/api/nodes/${n.id}`)}
              >
                <Table.Cell>
                  <div className="flex flex-col gap-1">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-kumo-default">{n.name}</span>
                      {n.isPrimary && <Badge variant="primary">主节点</Badge>}
                    </div>
                    {n.status?.shouldUpgrade && (
                      <div className="flex flex-wrap items-center gap-1 text-xs text-kumo-danger">
                        <span>
                          v{n.status.buildVersion} → v{n.status.latestVersion}
                        </span>
                        {n.status.canUpgrade && (
                          <Button variant="ghost" size="sm" loading={saving} onClick={(e) => { e.stopPropagation(); void upgradeNode(n) }}>
                            远程升级
                          </Button>
                        )}
                      </div>
                    )}
                  </div>
                </Table.Cell>
                <Table.Cell>
                  <div className="flex flex-col gap-1">
                    {(n.accessAddrs ?? []).map((addr) => (
                      <Badge key={`grpc-${addr}`} variant="secondary">
                        gRPC: {addr}
                      </Badge>
                    ))}
                    {(n.restAccessAddrs ?? []).map((addr) => (
                      <Badge key={`http-${addr}`} variant="secondary">
                        HTTP: {addr}
                      </Badge>
                    ))}
                  </div>
                </Table.Cell>
                <Table.Cell>{n.status?.buildVersion ? `v${n.status.buildVersion}` : '-'}</Table.Cell>
                <Table.Cell>
                  {n.status?.isActive ? (
                    <Text variant="secondary" size="xs">
                      {n.status.cpuUsageText ?? '-'} / {n.status.memUsageText ?? '-'}
                    </Text>
                  ) : (
                    '-'
                  )}
                </Table.Cell>
                <Table.Cell>
                  {!n.isOn ? (
                    <Badge variant="secondary">已停用</Badge>
                  ) : n.status?.isActive ? (
                    <Badge variant="success">运行中</Badge>
                  ) : n.status?.updatedAt ? (
                    <Badge variant="error">已断开</Badge>
                  ) : (
                    <Badge variant="error">未连接</Badge>
                  )}
                </Table.Cell>
                <Table.Cell onClick={(e) => e.stopPropagation()}>
                  <IconActionButton label="删除 API节点" icon={TrashIcon} onClick={() => setDeleteTarget(n)} />
                </Table.Cell>
              </Table.Row>
            ))}
          </Table.Body>
        </Table>
      )}

      <FormDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        title="添加 API节点"
        loading={saving}
        onSubmit={handleCreate}
      >
        <Input label="节点名称 *" value={name} onChange={(e) => setName(e.target.value)} />
        <Input label="描述" value={description} onChange={(e) => setDescription(e.target.value)} />
        <Textarea
          label="访问地址（每行一个，例如 1.2.3.4:8001）"
          rows={3}
          value={accessAddrsText}
          onChange={(e) => setAccessAddrsText(e.target.value)}
        />
        <Switch label="设为主节点" checked={isPrimary} onCheckedChange={setIsPrimary} />
      </FormDialog>

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="删除 API节点"
        description={`确定要删除 API节点「${deleteTarget?.name ?? ''}」吗？`}
        confirmText="删除"
        loading={saving}
        onConfirm={handleDelete}
      />
    </div>
  )
}
