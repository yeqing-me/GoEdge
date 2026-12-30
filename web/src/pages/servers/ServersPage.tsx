import { Badge } from '@cloudflare/kumo/components/badge'
import { Banner } from '@cloudflare/kumo/components/banner'
import { Button } from '@cloudflare/kumo/components/button'
import { Checkbox } from '@cloudflare/kumo/components/checkbox'
import { ClipboardText } from '@cloudflare/kumo/components/clipboard-text'
import { Input } from '@cloudflare/kumo/components/input'
import { Select } from '@cloudflare/kumo/components/select'
import { Switch } from '@cloudflare/kumo/components/switch'
import { Table } from '@/components/common/Table'
import { Text } from '@cloudflare/kumo/components/text'
import { Tooltip } from '@cloudflare/kumo/components/tooltip'
import { CircleAlert as WarningCircleIcon, Plus as PlusIcon, Trash2 as TrashIcon } from 'lucide-react'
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
import { formatBitsPerSecond, formatNumber } from '@/lib/format'

interface PortInfo {
  protocol: string
  portRange: string
}

interface ServerItem {
  id: number
  name: string
  type: string
  typeName: string
  isOn: boolean
  isAuditing: boolean
  auditingIsOk?: boolean
  auditingTime?: string
  clusterId: number
  clusterName: string
  userId?: number
  userName: string
  domains: string[]
  groupIds: number[]
  groupNames: string[]
  ports?: PortInfo[]
  dnsName: string
  cname: string
  bandwidthBits?: number
  qps?: number
  attackQPS?: number
}

interface OptionItem {
  id: number
  name: string
}

interface ServersMeta {
  latestServers: OptionItem[]
  countAuditing: number
  countNeedFixLogs: number
  hasUsers: boolean
}

export function ServersPage() {
  const navigate = useNavigate()
  const [allServers, setAllServers] = useState<ServerItem[]>([])
  const [clusters, setClusters] = useState<OptionItem[]>([])
  const [groups, setGroups] = useState<OptionItem[]>([])
  const [users, setUsers] = useState<OptionItem[]>([])
  const [meta, setMeta] = useState<ServersMeta | null>(null)
  const [clusterId, setClusterId] = useState('0')
  const [groupId, setGroupId] = useState('0')
  const [userId, setUserId] = useState('0')
  const [auditingFlag, setAuditingFlag] = useState('0')
  const [keyword, setKeyword] = useState('')
  const [sort, setSort] = useState('')
  const [checkDNS, setCheckDNS] = useState(false)
  const [dnsStatus, setDnsStatus] = useState<Record<number, { status: 'ok' | 'error' | 'pending'; message: string }>>({})
  const [latestVisible, setLatestVisible] = useState(false)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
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
      api.get<{ items: OptionItem[] }>('/servers/users/options'),
      api.get<ServersMeta>('/servers/meta'),
    ])
      .then(([serverRes, clusterRes, groupRes, userRes, metaRes]) => {
        setAllServers(serverRes.items ?? [])
        setClusters(clusterRes.items ?? [])
        setGroups(groupRes.items ?? [])
        setUsers(userRes.items ?? [])
        setMeta(metaRes)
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
    const uid = Number(userId) || 0
    const list = allServers.filter((s) => {
      if (cid > 0 && s.clusterId !== cid) return false
      if (gid > 0 && !(s.groupIds ?? []).includes(gid)) return false
      if (gid < 0 && (s.groupIds ?? []).length > 0) return false
      if (uid > 0 && Number(s.userId ?? 0) !== uid) return false
      if (auditingFlag === '1' && !s.isAuditing) return false
      if (!kw) return true
      if (String(s.id).includes(kw)) return true
      if (s.name.toLowerCase().includes(kw)) return true
      if (s.cname && s.cname.toLowerCase().includes(kw)) return true
      if (s.dnsName && s.dnsName.toLowerCase().includes(kw)) return true
      if (s.clusterName && s.clusterName.toLowerCase().includes(kw)) return true
      if (s.userName && s.userName.toLowerCase().includes(kw)) return true
      if ((s.domains ?? []).some((d) => d.toLowerCase().includes(kw))) return true
      if ((s.groupNames ?? []).some((g) => g.toLowerCase().includes(kw))) return true
      if ((s.ports ?? []).some((p) => `${p.portRange} ${p.protocol}`.toLowerCase().includes(kw))) return true
      return false
    })
    if (!sort) return list
    const factor = sort.endsWith('Asc') ? 1 : -1
    const field = sort.startsWith('trafficOut') ? 'bandwidthBits' : sort.startsWith('requests') && !sort.startsWith('attack') ? 'qps' : 'attackQPS'
    return [...list].sort((a, b) => {
      const av = Number(a[field as keyof ServerItem] ?? 0)
      const bv = Number(b[field as keyof ServerItem] ?? 0)
      return (av - bv) * factor
    })
  }, [allServers, clusterId, groupId, userId, auditingFlag, keyword, sort])

  const pagedServers = useMemo(() => {
    const start = (page - 1) * pageSize
    return filteredServers.slice(start, start + pageSize)
  }, [filteredServers, page, pageSize])

  useEffect(() => {
    if (!checkDNS) {
      setDnsStatus({})
      return
    }
    let cancelled = false
    pagedServers.forEach((server) => {
      setDnsStatus((prev) => ({ ...prev, [server.id]: { status: 'pending', message: '检查中' } }))
      api
        .get<{ items?: { name: string; status: string }[] }>(`/servers/${server.id}/domains/status`)
        .then((res) => {
          if (cancelled) return
          const items = res.items ?? []
          if (items.length === 0) {
            setDnsStatus((prev) => ({ ...prev, [server.id]: { status: 'ok', message: '未绑定域名' } }))
            return
          }
          if (items.some((item) => item.status === 'error')) {
            setDnsStatus((prev) => ({ ...prev, [server.id]: { status: 'error', message: '解析错误' } }))
          } else if (items.every((item) => item.status === 'ok')) {
            setDnsStatus((prev) => ({ ...prev, [server.id]: { status: 'ok', message: '正常' } }))
          } else {
            setDnsStatus((prev) => ({ ...prev, [server.id]: { status: 'pending', message: '待检测' } }))
          }
        })
        .catch(() => {
          if (!cancelled) {
            setDnsStatus((prev) => ({ ...prev, [server.id]: { status: 'error', message: '检查失败' } }))
          }
        })
    })
    return () => {
      cancelled = true
    }
  }, [checkDNS, pagedServers])

  const hasSearch = Number(clusterId) > 0 || Number(groupId) !== 0 || Number(userId) > 0 || auditingFlag === '1' || keyword.trim().length > 0 || sort !== ''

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
        description="管理所有 HTTP/HTTPS/TCP/UDP 代理与网站列表"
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

      {meta && meta.countNeedFixLogs > 0 && (
        <Banner
          variant="error"
          icon={<WarningCircleIcon />}
          description={`有 ${meta.countNeedFixLogs} 个网站相关的错误需要修复。`}
          action={
            <Button variant="secondary" size="sm" onClick={() => navigate('/clusters/logs?type=needFix')}>
              前往查看
            </Button>
          }
        />
      )}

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
            { value: '-1', label: '未分组' },
            ...groups.map((g) => ({ value: String(g.id), label: g.name })),
          ]}
        />
        {meta?.hasUsers && (
          <Select
            aria-label="筛选用户"
            value={userId}
            onValueChange={(v) => {
              setUserId(String(v ?? '0'))
              setPage(1)
            }}
            items={[
              { value: '0', label: '全部用户' },
              ...users.map((u) => ({ value: String(u.id), label: u.name })),
            ]}
          />
        )}
        <Select
          aria-label="排序"
          value={sort}
          onValueChange={(v) => setSort(String(v ?? ''))}
          items={[
            { value: '', label: '默认排序' },
            { value: 'trafficOutDesc', label: '带宽从高到低' },
            { value: 'trafficOutAsc', label: '带宽从低到高' },
            { value: 'requestsDesc', label: 'QPS 从高到低' },
            { value: 'requestsAsc', label: 'QPS 从低到高' },
            { value: 'attackRequestsDesc', label: '攻击 QPS 从高到低' },
            { value: 'attackRequestsAsc', label: '攻击 QPS 从低到高' },
          ]}
        />
        <div className="min-w-48 flex-1">
          <Input
            placeholder="实时搜索网站名称、域名、端口、CNAME..."
            aria-label="搜索网站"
            value={keyword}
            onChange={(e) => {
              setKeyword(e.target.value)
              setPage(1)
            }}
            className="w-full"
          />
        </div>
        <div className="flex items-center gap-2">
          <Switch label="检查域名解析" checked={checkDNS} onCheckedChange={setCheckDNS} />
        </div>
        <Button
          variant={auditingFlag === '1' ? 'primary' : 'secondary'}
          size="sm"
          onClick={() => {
            setAuditingFlag(auditingFlag === '1' ? '0' : '1')
            setPage(1)
          }}
        >
          待审核{meta && meta.countAuditing > 0 ? ` (${meta.countAuditing})` : ''}
        </Button>
        {hasSearch && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setClusterId('0')
              setGroupId('0')
              setUserId('0')
              setAuditingFlag('0')
              setKeyword('')
              setSort('')
              setPage(1)
            }}
          >
            清除条件
          </Button>
        )}
      </div>

      {meta && meta.latestServers.length > 0 && !hasSearch && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <button type="button" className="text-kumo-brand hover:underline" onClick={() => setLatestVisible((v) => !v)}>
            常用 {latestVisible ? '▴' : '▾'}
          </button>
          {latestVisible &&
            meta.latestServers.map((server, index) => (
              <span key={server.id} className="inline-flex items-center gap-2">
                <button type="button" className="text-kumo-brand hover:underline" onClick={() => navigate(`/servers/${server.id}`)}>
                  {server.name}
                </button>
                {index < meta.latestServers.length - 1 && <span className="text-kumo-subtle">|</span>}
              </span>
            ))}
        </div>
      )}

      {error && <ErrorBanner message={error} onRetry={load} />}

      {loading ? (
        <LoadingState />
      ) : filteredServers.length === 0 ? (
        <EmptyState
          title={allServers.length === 0 ? '暂无网站列表' : '未找到匹配的网站'}
          description={allServers.length === 0 ? '点击右上角创建第一个网站列表。' : '请尝试修改搜索关键词或筛选条件。'}
          action={
            allServers.length === 0 ? (
              <Button variant="primary" icon={PlusIcon} onClick={() => navigate('/servers/create')}>
                创建网站
              </Button>
            ) : undefined
          }
        />
      ) : (
        <Table
          footer={
            <PaginationBar
              page={page}
              perPage={pageSize}
              total={filteredServers.length}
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
              <Table.Head>网站名称</Table.Head>
              <Table.Head>所属用户</Table.Head>
              <Table.Head>部署集群</Table.Head>
              <Table.Head>域名</Table.Head>
              <Table.Head>端口</Table.Head>
              <Table.Head>下行带宽</Table.Head>
              <Table.Head>QPS</Table.Head>
              <Table.Head>攻击 QPS</Table.Head>
              <Table.Head>CNAME</Table.Head>
              <Table.Head>状态</Table.Head>
              <Table.Head className="w-36">操作</Table.Head>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {pagedServers.map((server) => (
              <Table.Row
                key={server.id}
                className="cursor-pointer"
                onClick={() => navigate(`/servers/${server.id}`)}
              >
                <Table.Cell onClick={(e) => e.stopPropagation()}>
                  <Checkbox
                    aria-label={`选择网站 ${server.name}`}
                    checked={selectedIds.includes(server.id)}
                    onCheckedChange={(checked) => toggleServerSelected(server.id, checked === true)}
                  />
                </Table.Cell>
                <Table.Cell>
                  <div className="flex flex-col gap-1">
                    <span className="truncate font-medium text-kumo-default">{server.name}</span>
                    <Badge variant="secondary">{server.typeName || server.type}</Badge>
                  </div>
                </Table.Cell>
                <Table.Cell>
                  {server.userId ? (
                    <button
                      type="button"
                      className="text-sm text-kumo-brand hover:underline"
                      onClick={(e) => {
                        e.stopPropagation()
                        navigate(`/users/${server.userId}`)
                      }}
                    >
                      {server.userName || `#${server.userId}`}
                    </button>
                  ) : (
                    <Text variant="secondary" size="xs">
                      -
                    </Text>
                  )}
                </Table.Cell>
                <Table.Cell>{server.clusterName || '-'}</Table.Cell>
                <Table.Cell>
                  {(server.domains?.length ?? 0) > 0 ? (
                    <div className="flex flex-col gap-1">
                      <div className="flex flex-wrap items-center gap-1">
                        <Badge variant="secondary">{server.domains[0]}</Badge>
                        {server.domains.length > 1 && (
                          <span onClick={(e) => e.stopPropagation()}>
                            <Tooltip
                              content={
                                <div className="flex flex-col gap-1">
                                  {server.domains.slice(1).map((d) => (
                                    <span key={d}>{d}</span>
                                  ))}
                                </div>
                              }
                              render={<span className="inline-flex cursor-default" />}
                            >
                              <Badge variant="secondary">+{server.domains.length - 1}</Badge>
                            </Tooltip>
                          </span>
                        )}
                      </div>
                      {server.isAuditing && (
                        <button
                          type="button"
                          className="w-fit text-left text-xs text-kumo-danger hover:underline"
                          onClick={(e) => {
                            e.stopPropagation()
                            navigate(`/servers/${server.id}/domains`)
                          }}
                        >
                          审核中{server.auditingTime ? `（${server.auditingTime}）` : ''}
                        </button>
                      )}
                      {server.auditingIsOk === false && (
                        <button
                          type="button"
                          className="w-fit text-left text-xs text-kumo-danger hover:underline"
                          onClick={(e) => {
                            e.stopPropagation()
                            navigate(`/servers/${server.id}/domains`)
                          }}
                        >
                          审核不通过
                        </button>
                      )}
                    </div>
                  ) : (
                    <Text variant="secondary" size="xs">
                      -
                    </Text>
                  )}
                </Table.Cell>
                <Table.Cell>
                  {(server.ports ?? []).length === 0 ? (
                    <Text variant="secondary" size="xs">
                      -
                    </Text>
                  ) : (
                    <div className="flex flex-col gap-1">
                      {(server.ports ?? []).map((port, index) => (
                        <Badge key={`${port.protocol}-${port.portRange}-${index}`} variant="secondary">
                          {port.portRange}（{port.protocol}）
                        </Badge>
                      ))}
                    </div>
                  )}
                </Table.Cell>
                <Table.Cell>
                  {(server.bandwidthBits ?? 0) > 0 ? (
                    formatBitsPerSecond(server.bandwidthBits ?? 0)
                  ) : (
                    <Text variant="secondary" size="xs">
                      -
                    </Text>
                  )}
                </Table.Cell>
                <Table.Cell>{(server.qps ?? 0) > 0 ? formatNumber(server.qps ?? 0) : '-'}</Table.Cell>
                <Table.Cell>{(server.attackQPS ?? 0) > 0 ? formatNumber(server.attackQPS ?? 0) : '-'}</Table.Cell>
                <Table.Cell onClick={(e) => e.stopPropagation()}>
                  {server.cname || server.dnsName ? (
                    <div className="max-w-[220px]">
                      <ClipboardText text={server.cname || server.dnsName} size="sm" />
                    </div>
                  ) : (
                    <Text variant="secondary" size="xs">
                      -
                    </Text>
                  )}
                </Table.Cell>
                <Table.Cell>
                  {checkDNS ? (
                    <div className="flex flex-col gap-1">
                      <StatusBadge
                        active={server.isOn}
                        activeText={dnsStatus[server.id]?.status === 'ok' ? '正常' : dnsStatus[server.id]?.status === 'pending' ? '待检测' : '异常'}
                        inactiveText="停用中"
                      />
                      {dnsStatus[server.id]?.message && (
                        <Text variant="secondary" size="xs">
                          {dnsStatus[server.id].message}
                        </Text>
                      )}
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-1">
                      <StatusBadge active={server.isOn} />
                      {server.isAuditing && <Badge variant="beta">审核中</Badge>}
                    </div>
                  )}
                </Table.Cell>
                <Table.Cell onClick={(e) => e.stopPropagation()}>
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
