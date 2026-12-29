import { Badge } from '@cloudflare/kumo/components/badge'
import { LayerCard } from '@cloudflare/kumo/components/layer-card'
import { Table } from '@cloudflare/kumo/components/table'
import { TrashIcon } from '@phosphor-icons/react'
import { useCallback, useEffect, useState } from 'react'
import { ApiError, api, type PagedResult } from '@/api/client'
import {
  ConfirmDialog,
  EmptyState,
  ErrorBanner,
  IconActionButton,
  LoadingState,
  PageHeader,
  PaginationBar,
  StatusBadge,
} from '@/components/common'

interface APINodeItem {
  id: number
  name: string
  description: string
  isOn: boolean
  isPrimary: boolean
  accessAddrs: string[]
  status?: { isActive?: boolean; buildVersion?: string }
}

export function APINodesPage() {
  const [data, setData] = useState<PagedResult<APINodeItem> | null>(null)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [deleteTarget, setDeleteTarget] = useState<APINodeItem | null>(null)
  const [saving, setSaving] = useState(false)

  const load = useCallback(
    (p = page) => {
      setLoading(true)
      setError('')
      api
        .get<PagedResult<APINodeItem>>('/settings/api-nodes', { page: p, size: 20 })
        .then(setData)
        .catch((err) => setError(err instanceof ApiError ? err.message : '加载 API 节点失败'))
        .finally(() => setLoading(false))
    },
    [page],
  )

  useEffect(() => {
    load(page)
  }, [page, load])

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
      <PageHeader title="API 节点" description="管理核心 gRPC API 节点集群与访问地址" />

      {error && <ErrorBanner message={error} onRetry={() => load(page)} />}

      {loading ? (
        <LoadingState />
      ) : !data || data.items.length === 0 ? (
        <EmptyState title="暂无 API 节点" />
      ) : (
        <LayerCard className="p-4">
          <Table>
            <Table.Header>
              <Table.Row>
                <Table.Head>节点名称</Table.Head>
                <Table.Head>访问地址</Table.Head>
                <Table.Head>版本</Table.Head>
                <Table.Head>状态</Table.Head>
                <Table.Head className="w-20">操作</Table.Head>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {data.items.map((n) => (
                <Table.Row key={n.id}>
                  <Table.Cell>
                    <div className="flex items-center gap-2">
                      <span>{n.name}</span>
                      {n.isPrimary && <Badge variant="primary">主节点</Badge>}
                    </div>
                  </Table.Cell>
                  <Table.Cell>
                    <div className="flex flex-wrap gap-1">
                      {(n.accessAddrs ?? []).map((addr) => (
                        <Badge key={addr} variant="secondary">
                          {addr}
                        </Badge>
                      ))}
                    </div>
                  </Table.Cell>
                  <Table.Cell>{n.status?.buildVersion ? `v${n.status.buildVersion}` : '-'}</Table.Cell>
                  <Table.Cell>
                    <StatusBadge active={Boolean(n.status?.isActive)} activeText="在线" inactiveText="离线" />
                  </Table.Cell>
                  <Table.Cell>
                    <IconActionButton label="删除 API 节点" icon={TrashIcon} onClick={() => setDeleteTarget(n)} />
                  </Table.Cell>
                </Table.Row>
              ))}
            </Table.Body>
          </Table>
          <PaginationBar page={data.page} perPage={data.size} total={data.total} onPageChange={setPage} />
        </LayerCard>
      )}

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="删除 API 节点"
        description={`确定要删除 API 节点「${deleteTarget?.name ?? ''}」吗？`}
        confirmText="删除"
        loading={saving}
        onConfirm={handleDelete}
      />
    </div>
  )
}
