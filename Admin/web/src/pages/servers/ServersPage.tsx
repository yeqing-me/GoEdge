import { Badge } from '@cloudflare/kumo/components/badge'
import { Button } from '@cloudflare/kumo/components/button'
import { Checkbox } from '@cloudflare/kumo/components/checkbox'
import { Input } from '@cloudflare/kumo/components/input'
import { LayerCard } from '@cloudflare/kumo/components/layer-card'
import { Select } from '@cloudflare/kumo/components/select'
import { Table } from '@cloudflare/kumo/components/table'
import { Text } from '@cloudflare/kumo/components/text'
import { Plus as PlusIcon, Trash2 as TrashIcon } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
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

interface ServerItem {
  id: number
  name: string
  type: string
  typeName: string
  isOn: boolean
  isAuditing: boolean
  clusterId: number
  clusterName: string
  userName: string
  domains: string[]
  groupIds: number[]
  groupNames: string[]
  dnsName: string
  cname: string
}

interface OptionItem {
  id: number
  name: string
}

const PAGE_SIZE = 20

export function ServersPage() {
  const navigate = useNavigate()
  const [allServers, setAllServers] = useState<ServerItem[]>([])
  const [clusters, setClusters] = useState<OptionItem[]>([])
  const [groups, setGroups] = useState<OptionItem[]>([])
  const [clusterId, setClusterId] = useState('0')
  const [groupId, setGroupId] = useState('0')
  const [keyword, setKeyword] = useState('')
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [deleteTarget, setDeleteTarget] = useState<ServerItem | null>(null)
  const [selectedIds, setSelectedIds] = useState<number[]>([])
  const [batchDeleteOpen, setBatchDeleteOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  const load = useCallback(() => {
    setLoading(true)
    setError('')
    Promise.all([
      api.get<PagedResult<ServerItem>>('/servers', { all: 1 }),
      api.get<PagedResult<OptionItem>>('/clusters', { page: 1, size: 100 }),
      api.get<{ items: OptionItem[] }>('/servers/groups'),
    ])
      .then(([serverRes, clusterRes, groupRes]) => {
        setAllServers(serverRes.items ?? [])
        setClusters(clusterRes.items ?? [])
        setGroups(groupRes.items ?? [])
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : '加载网站列表失败'))
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const filteredServers = useMemo(() => {
    const kw = keyword.trim().toLowerCase()
    const cid = Number(clusterId) || 0
    const gid = Number(groupId) || 0

    return allServers.filter((s) => {
      if (cid > 0 && s.clusterId !== cid) return false
      if (gid > 0 && !(s.groupIds ?? []).includes(gid)) return false
      if (!kw) return true
      if (String(s.id).includes(kw)) return true
      if (s.name.toLowerCase().includes(kw)) return true
      if (s.cname && s.cname.toLowerCase().includes(kw)) return true
      if (s.dnsName && s.dnsName.toLowerCase().includes(kw)) return true
      if (s.clusterName && s.clusterName.toLowerCase().includes(kw)) return true
      if ((s.domains ?? []).some((d) => d.toLowerCase().includes(kw))) return true
      if ((s.groupNames ?? []).some((g) => g.toLowerCase().includes(kw))) return true
      return false
    })
  }, [allServers, clusterId, groupId, keyword])

  const pagedServers = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return filteredServers.slice(start, start + PAGE_SIZE)
  }, [filteredServers, page])

  async function handleBatchDelete() {
    if (selectedIds.length === 0) return
    setSubmitting(true)
    try {
      await api.post('/servers/delete-batch', { serverIds: selectedIds })
      setSelectedIds([])
      setBatchDeleteOpen(false)
      load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '批量删除网站失败')
    } finally {
      setSubmitting(false)
    }
  }

  function toggleServerSelected(id: number, checked: boolean) {
    setSelectedIds((prev) => (checked ? [...new Set([...prev, id])] : prev.filter((item) => item !== id)))
  }

  async function handleDelete() {
    if (!deleteTarget) return
    setSubmitting(true)
    try {
      await api.delete(`/servers/${deleteTarget.id}`)
      setDeleteTarget(null)
      load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '删除网站失败')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <PageHeader
        title="网站列表"
        description="管理所有 HTTP/HTTPS/TCP/UDP 代理与网站服务"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {selectedIds.length > 0 && (
              <Button variant="destructive" onClick={() => setBatchDeleteOpen(true)}>
                删除选中 ({selectedIds.length})
              </Button>
            )}
            <Button variant="primary" icon={PlusIcon} onClick={() => navigate('/servers/create')}>
              创建网站
            </Button>
          </div>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <Select
          aria-label="筛选集群"
          value={clusterId}
          onValueChange={(v) => {
            setClusterId(String(v ?? '0'))
            setPage(1)
          }}
          items={[
            { value: '0', label: '全部集群' },
            ...clusters.map((c) => ({ value: String(c.id), label: c.name })),
          ]}
        />
        <Select
          aria-label="筛选分组"
          value={groupId}
          onValueChange={(v) => {
            setGroupId(String(v ?? '0'))
            setPage(1)
          }}
          items={[
            { value: '0', label: '全部分组' },
            ...groups.map((g) => ({ value: String(g.id), label: g.name })),
          ]}
        />
        <div className="min-w-48 flex-1">
          <Input
            placeholder="实时搜索网站名称、域名、CNAME..."
            aria-label="搜索网站"
            value={keyword}
            onChange={(e) => {
              setKeyword(e.target.value)
              setPage(1)
            }}
            className="w-full"
          />
        </div>
      </div>

      {error && <ErrorBanner message={error} onRetry={load} />}

      {loading ? (
        <LoadingState />
      ) : filteredServers.length === 0 ? (
        <EmptyState
          title={allServers.length === 0 ? '暂无网站服务' : '未找到匹配的网站'}
          description={allServers.length === 0 ? '点击右上角创建第一个网站服务。' : '请尝试修改搜索关键词或筛选条件。'}
          action={
            allServers.length === 0 ? (
              <Button variant="primary" icon={PlusIcon} onClick={() => navigate('/servers/create')}>
                创建网站
              </Button>
            ) : undefined
          }
        />
      ) : (
        <LayerCard className="p-4">
          <div className="overflow-x-auto">
            <Table>
              <Table.Header>
                <Table.Row>
                  <Table.Head className="w-10">
                    <Checkbox
                      aria-label="全选网站"
                      checked={pagedServers.length > 0 && pagedServers.every((server) => selectedIds.includes(server.id))}
                      onCheckedChange={(checked) =>
                        setSelectedIds((prev) => {
                          const pageIds = pagedServers.map((server) => server.id)
                          if (checked === true) return [...new Set([...prev, ...pageIds])]
                          return prev.filter((id) => !pageIds.includes(id))
                        })
                      }
                    />
                  </Table.Head>
                  <Table.Head>网站名称 / 域名</Table.Head>
                  <Table.Head>CNAME</Table.Head>
                  <Table.Head>部署集群</Table.Head>
                  <Table.Head>类型</Table.Head>
                  <Table.Head>状态</Table.Head>
                  <Table.Head className="w-36">操作</Table.Head>
                </Table.Row>
              </Table.Header>
              <Table.Body>
                {pagedServers.map((server) => (
                  <Table.Row key={server.id}>
                    <Table.Cell>
                      <Checkbox
                        aria-label={`选择网站 ${server.name}`}
                        checked={selectedIds.includes(server.id)}
                        onCheckedChange={(checked) => toggleServerSelected(server.id, checked === true)}
                      />
                    </Table.Cell>
                    <Table.Cell>
                      <div className="flex flex-col gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => navigate(`/servers/${server.id}`)}
                        >
                          {server.name}
                        </Button>
                        {(server.domains?.length ?? 0) > 0 && (
                          <div className="flex flex-wrap gap-1 px-2">
                            {server.domains.slice(0, 3).map((d) => (
                              <Badge key={d} variant="secondary">
                                {d}
                              </Badge>
                            ))}
                            {server.domains.length > 3 && (
                              <Badge variant="secondary">+{server.domains.length - 3}</Badge>
                            )}
                          </div>
                        )}
                      </div>
                    </Table.Cell>
                    <Table.Cell>
                      <Text variant="secondary" size="xs">
                        {server.cname || server.dnsName || '-'}
                      </Text>
                    </Table.Cell>
                    <Table.Cell>
                      <Text variant="secondary" size="sm">
                        {server.clusterName || '-'}
                      </Text>
                    </Table.Cell>
                    <Table.Cell>
                      <Badge variant="secondary">{server.typeName || server.type}</Badge>
                    </Table.Cell>
                    <Table.Cell>
                      <div className="flex flex-wrap gap-1">
                        <StatusBadge active={server.isOn} />
                        {server.isAuditing && <Badge variant="beta">审核中</Badge>}
                      </div>
                    </Table.Cell>
                    <Table.Cell>
                      <div className="flex items-center gap-1">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => navigate(`/servers/${server.id}`)}
                        >
                          管理
                        </Button>
                        <IconActionButton
                          label="删除网站"
                          icon={TrashIcon}
                          onClick={() => setDeleteTarget(server)}
                        />
                      </div>
                    </Table.Cell>
                  </Table.Row>
                ))}
              </Table.Body>
            </Table>
          </div>
          <PaginationBar
            page={page}
            perPage={PAGE_SIZE}
            total={filteredServers.length}
            onPageChange={setPage}
          />
        </LayerCard>
      )}

      <ConfirmDialog
        open={batchDeleteOpen}
        onOpenChange={setBatchDeleteOpen}
        title="批量删除网站"
        description={`确定要删除选中的 ${selectedIds.length} 个网站吗？`}
        confirmText="删除"
        loading={submitting}
        onConfirm={handleBatchDelete}
      />
      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="删除网站"
        description={`确定要删除网站「${deleteTarget?.name ?? ''}」吗？`}
        confirmText="删除"
        loading={submitting}
        onConfirm={handleDelete}
      />
    </div>
  )
}
