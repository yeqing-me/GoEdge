import { Badge } from '@cloudflare/kumo/components/badge'
import { Button } from '@cloudflare/kumo/components/button'
import { Input } from '@cloudflare/kumo/components/input'
import { LayerCard } from '@cloudflare/kumo/components/layer-card'
import { Table } from '@cloudflare/kumo/components/table'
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

interface ClusterItem {
  id: number
  name: string
  installDir: string
  timeZone: string
  dnsName: string
  dnsDomainId: number
  dnsDomainName: string
  countAllNodes: number
  countActiveNodes: number
  countUpgradeNodes: number
  isPinned?: boolean
}

export function ClustersPage() {
  const navigate = useNavigate()
  const [data, setData] = useState<PagedResult<ClusterItem> | null>(null)
  const [page, setPage] = useState(1)
  const [keyword, setKeyword] = useState('')
  const [searchInput, setSearchInput] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [createOpen, setCreateOpen] = useState(false)
  const [createName, setCreateName] = useState('')
  const [createInstallDir, setCreateInstallDir] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<ClusterItem | null>(null)

  const load = useCallback(
    (targetPage = page, kw = keyword) => {
      setLoading(true)
      setError('')
      api
        .get<PagedResult<ClusterItem>>('/clusters', { page: targetPage, size: 20, keyword: kw })
        .then(setData)
        .catch((err) => setError(err instanceof ApiError ? err.message : '加载集群列表失败'))
        .finally(() => setLoading(false))
    },
    [page, keyword],
  )

  useEffect(() => {
    load(page, keyword)
  }, [page, keyword, load])

  async function handleCreate() {
    setSubmitting(true)
    setError('')
    try {
      await api.post('/clusters', { name: createName, installDir: createInstallDir })
      setCreateOpen(false)
      setCreateName('')
      setCreateInstallDir('')
      load(1, keyword)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '创建集群失败')
    } finally {
      setSubmitting(false)
    }
  }

  async function togglePin(cluster: ClusterItem) {
    setError('')
    try {
      await api.put(`/clusters/${cluster.id}/pinned`, { isPinned: !cluster.isPinned })
      load(page, keyword)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '更新置顶状态失败')
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return
    setSubmitting(true)
    try {
      await api.delete(`/clusters/${deleteTarget.id}`)
      setDeleteTarget(null)
      load(page, keyword)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '删除集群失败')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <PageHeader
        title="节点集群"
        description="管理边缘节点集群、部署节点与同步配置"
        actions={
          <Button variant="primary" icon={PlusIcon} onClick={() => setCreateOpen(true)}>
            创建集群
          </Button>
        }
      />

      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          setPage(1)
          setKeyword(searchInput.trim())
        }}
      >
        <Input
          placeholder="搜索集群名称..."
          aria-label="搜索集群名称"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          className="w-64"
        />
        <Button type="submit" variant="secondary">
          搜索
        </Button>
        {keyword && (
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              setSearchInput('')
              setKeyword('')
              setPage(1)
            }}
          >
            重置
          </Button>
        )}
      </form>

      {error && <ErrorBanner message={error} onRetry={() => load(page, keyword)} />}

      {loading ? (
        <LoadingState />
      ) : !data || data.items.length === 0 ? (
        <EmptyState
          title="暂无节点集群"
          description="点击右上角创建第一个边缘节点集群。"
          action={
            <Button variant="primary" icon={PlusIcon} onClick={() => setCreateOpen(true)}>
              创建集群
            </Button>
          }
        />
      ) : (
        <LayerCard className="p-4">
          <div className="overflow-x-auto">
            <Table>
              <Table.Header>
                <Table.Row>
                  <Table.Head>集群名称</Table.Head>
                  <Table.Head>节点数 / 在线</Table.Head>
                  <Table.Head>DNS 子域名</Table.Head>
                  <Table.Head>安装目录</Table.Head>
                  <Table.Head className="w-40">操作</Table.Head>
                </Table.Row>
              </Table.Header>
              <Table.Body>
                {data.items.map((cluster) => (
                  <Table.Row key={cluster.id}>
                    <Table.Cell>
                      <div className="flex items-center gap-2">
                        <Button variant="ghost" size="sm" onClick={() => navigate(`/clusters/${cluster.id}`)}>
                          {cluster.name}
                        </Button>
                        {cluster.isPinned && <Badge variant="beta">已置顶</Badge>}
                      </div>
                    </Table.Cell>
                    <Table.Cell>
                      <div className="flex items-center gap-2">
                        <Badge variant={cluster.countActiveNodes > 0 ? 'success' : 'secondary'}>
                          {cluster.countActiveNodes} / {cluster.countAllNodes}
                        </Badge>
                        {cluster.countUpgradeNodes > 0 && (
                          <Badge variant="beta">待升级 {cluster.countUpgradeNodes}</Badge>
                        )}
                      </div>
                    </Table.Cell>
                    <Table.Cell>
                      <Text variant="secondary" size="sm">
                        {cluster.dnsName && cluster.dnsDomainName
                          ? `${cluster.dnsName}.${cluster.dnsDomainName}`
                          : '-'}
                      </Text>
                    </Table.Cell>
                    <Table.Cell>
                      <Text variant="secondary" size="xs">
                        {cluster.installDir || '默认目录'}
                      </Text>
                    </Table.Cell>
                    <Table.Cell>
                      <div className="flex items-center gap-1">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => navigate(`/clusters/${cluster.id}`)}
                        >
                          管理
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => void togglePin(cluster)}>
                          {cluster.isPinned ? '取消置顶' : '置顶'}
                        </Button>
                        <IconActionButton
                          label="删除集群"
                          icon={TrashIcon}
                          onClick={() => setDeleteTarget(cluster)}
                        />
                      </div>
                    </Table.Cell>
                  </Table.Row>
                ))}
              </Table.Body>
            </Table>
          </div>
          <PaginationBar page={data.page} perPage={data.size} total={data.total} onPageChange={setPage} />
        </LayerCard>
      )}

      <FormDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        title="创建节点集群"
        submitText="创建"
        loading={submitting}
        onSubmit={handleCreate}
      >
        <Input
          label="集群名称"
          placeholder="例如：华东节点集群"
          value={createName}
          onChange={(e) => setCreateName(e.target.value)}
        />
        <Input
          label="默认安装目录（可选）"
          placeholder="例如：/usr/local/goedge"
          value={createInstallDir}
          onChange={(e) => setCreateInstallDir(e.target.value)}
        />
      </FormDialog>

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="删除集群"
        description={`确定要删除集群「${deleteTarget?.name ?? ''}」吗？此操作不可恢复。`}
        confirmText="删除"
        loading={submitting}
        onConfirm={handleDelete}
      />
    </div>
  )
}
