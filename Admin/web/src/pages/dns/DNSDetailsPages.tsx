import { Badge } from '@cloudflare/kumo/components/badge'
import { Button } from '@cloudflare/kumo/components/button'
import { ClipboardText } from '@cloudflare/kumo/components/clipboard-text'
import { Input } from '@cloudflare/kumo/components/input'
import { Select } from '@cloudflare/kumo/components/select'
import { Switch } from '@cloudflare/kumo/components/switch'
import { Table } from '@/components/common/Table'
import { Tabs } from '@cloudflare/kumo/components/tabs'
import { Text } from '@cloudflare/kumo/components/text'
import { ArrowLeft as ArrowLeftIcon, RotateCw as ArrowClockwiseIcon, Plus as PlusIcon, Trash2 as TrashIcon } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ApiError, api, type PagedResult } from '@/api/client'
import { ConfigForm, parseObject } from '@/components/ConfigForm'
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
  SuccessBanner,
} from '@/components/common'

type JsonObject = Record<string, unknown>

export function DNSClusterDetailPage() {
  const { clusterId = '' } = useParams()
  const navigate = useNavigate()
  const [data, setData] = useState<JsonObject | null>(null)
  const [tab, setTab] = useState('overview')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [form, setForm] = useState<JsonObject>({})

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await api.get<JsonObject>(`/dns/clusters/${clusterId}`)
      setData(res)
      setForm(parseObject(res.dns))
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载 DNS 集群失败')
    } finally {
      setLoading(false)
    }
  }, [clusterId])
  useEffect(() => {
    void load()
  }, [load])

  async function save() {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.put(`/dns/clusters/${clusterId}`, {
        dnsName: form.dnsName,
        domainId: form.domainId,
        nodesAutoSync: form.nodesAutoSync,
        serversAutoSync: form.serversAutoSync,
        cnameRecords: form.cnameRecords ?? [],
        ttl: form.ttl,
        cnameAsDomain: form.cnameAsDomain,
        includingLnNodes: form.includingLnNodes,
        generateServerCNAME: form.generateServerCNAME,
      })
      setNotice('DNS 配置已保存')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }
  async function sync() {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.post(`/dns/clusters/${clusterId}/sync`)
      setNotice('DNS 解析记录同步已触发')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '同步失败')
    } finally {
      setSaving(false)
    }
  }

  if (loading && !data) return <LoadingState />
  if (!data) {
    return (
      <div className="mx-auto w-full max-w-3xl">
        <ErrorBanner message={error || '找不到集群'} onRetry={load} />
      </div>
    )
  }
  const cluster = parseObject(data.cluster)
  const domains = Array.isArray(data.domains) ? (data.domains as { id: number; name: string; providerName?: string }[]) : []
  const nodes = Array.isArray(data.nodes) ? (data.nodes as JsonObject[]) : []
  const servers = Array.isArray(data.servers) ? (data.servers as JsonObject[]) : []
  const issues = Array.isArray(data.issues) ? (data.issues as JsonObject[]) : []
  const tasks = Array.isArray(data.tasks) ? (data.tasks as JsonObject[]) : []

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <PageHeader
        back={
          <Button variant="ghost" size="sm" icon={ArrowLeftIcon} onClick={() => navigate('/dns')}>
            返回 DNS 集群
          </Button>
        }
        title={String(cluster.name || 'DNS 集群')}
        description={data.dnsHasChanges ? '检测到解析记录有变化，需要同步' : '集群节点与网站的 DNS 解析配置'}
        actions={
          <Button variant="secondary" loading={saving} icon={ArrowClockwiseIcon} onClick={sync}>
            同步解析
          </Button>
        }
      />
      {error && <ErrorBanner message={error} onRetry={load} />}
      {notice && <SuccessBanner message={notice} />}
      <Tabs className="w-fit max-w-full"
        variant="underline"
        value={tab}
        onValueChange={setTab}
        tabs={[
          { value: 'overview', label: '概览配置' },
          { value: 'records', label: '解析记录' },
          { value: 'issues', label: '问题与任务' },
        ]}
      />

      {tab === 'overview' && (
        <div className="flex max-w-xl flex-col gap-4 border-t border-kumo-line pt-5">
          <Select
            label="主域名"
            value={String(form.domainId ?? 0)}
            onValueChange={(v) => setForm({ ...form, domainId: Number(v) || 0 })}
            items={[
              { value: '0', label: '不使用主域名' },
              ...domains.map((d) => ({ value: String(d.id), label: d.providerName ? `${d.name} (${d.providerName})` : d.name })),
            ]}
          />
          <Input label="DNS 子域名" value={String(form.dnsName ?? '')} onChange={(e) => setForm({ ...form, dnsName: e.target.value })} />
          <Switch label="自动同步节点解析" checked={Boolean(form.nodesAutoSync)} onCheckedChange={(v) => setForm({ ...form, nodesAutoSync: v })} />
          <Switch label="自动同步网站解析" checked={Boolean(form.serversAutoSync)} onCheckedChange={(v) => setForm({ ...form, serversAutoSync: v })} />
          <Switch label="为每个网站生成 CNAME" checked={Boolean(form.generateServerCNAME)} onCheckedChange={(v) => setForm({ ...form, generateServerCNAME: v })} />
          <Switch label="允许使用 CNAME 访问网站" checked={Boolean(form.cnameAsDomain)} onCheckedChange={(v) => setForm({ ...form, cnameAsDomain: v })} />
          <Switch label="包含 Ln 节点" checked={Boolean(form.includingLnNodes)} onCheckedChange={(v) => setForm({ ...form, includingLnNodes: v })} />
          <Input label="TTL（秒）" type="number" value={String(form.ttl ?? 0)} onChange={(e) => setForm({ ...form, ttl: Number(e.target.value) || 0 })} />
          <div>
            <Button variant="primary" loading={saving} onClick={save}>
              保存 DNS 设置
            </Button>
          </div>
        </div>
      )}

      {tab === 'records' && (
        <div className="flex flex-col gap-6">
          <section className="flex flex-col gap-3 border-t border-kumo-line pt-5">
            <Text variant="heading" as="h3">
              节点解析记录
            </Text>
            {nodes.length === 0 ? (
              <Text variant="secondary" size="sm">
                暂无节点解析记录
              </Text>
            ) : (
              <Table>
                <Table.Header>
                  <Table.Row>
                    <Table.Head>节点</Table.Head>
                    <Table.Head>IP</Table.Head>
                    <Table.Head>线路</Table.Head>
                    <Table.Head>状态</Table.Head>
                  </Table.Row>
                </Table.Header>
                <Table.Body>
                  {nodes.map((node, index) => (
                    <Table.Row key={`${String(node.id)}-${index}`}>
                      <Table.Cell>{String(node.name ?? '')}</Table.Cell>
                      <Table.Cell>{String(node.ipAddr || '-')}</Table.Cell>
                      <Table.Cell>{String(node.routeName || node.routeCode || '默认')}</Table.Cell>
                      <Table.Cell>
                        <Badge variant={node.isResolved ? 'success' : 'beta'}>
                          {node.isResolved ? '已解析' : node.isInstalled ? '待解析' : '未安装'}
                        </Badge>
                      </Table.Cell>
                    </Table.Row>
                  ))}
                </Table.Body>
              </Table>
            )}
          </section>
          <section className="flex flex-col gap-3 border-t border-kumo-line pt-5">
            <Text variant="heading" as="h3">
              网站解析记录
            </Text>
            {servers.length === 0 ? (
              <Text variant="secondary" size="sm">
                暂无网站解析记录
              </Text>
            ) : (
              <Table>
                <Table.Header>
                  <Table.Row>
                    <Table.Head>网站</Table.Head>
                    <Table.Head>CNAME</Table.Head>
                    <Table.Head>状态</Table.Head>
                  </Table.Row>
                </Table.Header>
                <Table.Body>
                  {servers.map((server) => (
                    <Table.Row key={String(server.id)}>
                      <Table.Cell>{String(server.name ?? '')}</Table.Cell>
                      <Table.Cell>
                        {server.dnsName ? (
                          <div className="max-w-[260px]">
                            <ClipboardText text={String(server.dnsName)} size="sm" />
                          </div>
                        ) : (
                          '-'
                        )}
                      </Table.Cell>
                      <Table.Cell>
                        <Badge variant={server.isResolved ? 'success' : 'beta'}>{server.isResolved ? '已解析' : '待解析'}</Badge>
                      </Table.Cell>
                    </Table.Row>
                  ))}
                </Table.Body>
              </Table>
            )}
          </section>
        </div>
      )}

      {tab === 'issues' && (
        <div className="flex flex-col gap-6">
          <section className="flex flex-col gap-3 border-t border-kumo-line pt-5">
            <Text variant="heading" as="h3">
              需要修复的问题
            </Text>
            {issues.length === 0 ? (
              <Text variant="secondary" size="sm">
                暂无问题
              </Text>
            ) : (
              <Table>
                <Table.Header>
                  <Table.Row>
                    <Table.Head>对象</Table.Head>
                    <Table.Head>问题描述</Table.Head>
                  </Table.Row>
                </Table.Header>
                <Table.Body>
                  {issues.map((issue, index) => (
                    <Table.Row key={index}>
                      <Table.Cell>{String(issue.target ?? '')}</Table.Cell>
                      <Table.Cell>{String(issue.description ?? '')}</Table.Cell>
                    </Table.Row>
                  ))}
                </Table.Body>
              </Table>
            )}
          </section>
          <section className="flex flex-col gap-3 border-t border-kumo-line pt-5">
            <Text variant="heading" as="h3">
              正在执行的任务
            </Text>
            {tasks.length === 0 ? (
              <Text variant="secondary" size="sm">
                暂无任务
              </Text>
            ) : (
              <Table>
                <Table.Header>
                  <Table.Row>
                    <Table.Head>类型</Table.Head>
                    <Table.Head>状态</Table.Head>
                    <Table.Head>更新时间</Table.Head>
                  </Table.Row>
                </Table.Header>
                <Table.Body>
                  {tasks.map((task) => (
                    <Table.Row key={String(task.id)}>
                      <Table.Cell>{String(task.type ?? '')}</Table.Cell>
                      <Table.Cell>{task.isDone ? (task.isOk ? '完成' : String(task.error || '失败')) : '同步中'}</Table.Cell>
                      <Table.Cell>{String(task.updatedTime ?? '')}</Table.Cell>
                    </Table.Row>
                  ))}
                </Table.Body>
              </Table>
            )}
          </section>
        </div>
      )}
    </div>
  )
}

interface ProviderDetailData {
  provider: {
    id: number
    name: string
    type: string
    typeName: string
    minTTL: number
    apiParams: JsonObject
  }
  domains: PagedResult<ProviderDomain>
}

interface ProviderDomain {
  id: number
  name: string
  isOn: boolean
  isUp: boolean
  isDeleted: boolean
  dataUpdatedTime: string
  countRoutes: number
  countServerRecords: number
  countNodeRecords: number
  countClusters: number
  serversChanged: boolean
  nodesChanged: boolean
}

export function DNSProviderDetailPage() {
  const { providerId = '' } = useParams()
  const navigate = useNavigate()
  const [data, setData] = useState<ProviderDetailData | null>(null)
  const [filter, setFilter] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [name, setName] = useState('')
  const [minTTL, setMinTTL] = useState('600')
  const [apiParams, setApiParams] = useState<JsonObject>({})
  const [domainOpen, setDomainOpen] = useState(false)
  const [domainName, setDomainName] = useState('')
  const [deleteDomain, setDeleteDomain] = useState<ProviderDomain | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await api.get<ProviderDetailData>(`/dns/providers/${providerId}`, { page, size: pageSize, filter })
      setData(res)
      setName(res.provider.name)
      setMinTTL(String(res.provider.minTTL || 600))
      setApiParams(res.provider.apiParams || {})
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载 DNS 服务商失败')
    } finally {
      setLoading(false)
    }
  }, [providerId, page, pageSize, filter])
  useEffect(() => {
    void load()
  }, [load])

  async function save() {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.put(`/dns/providers/${providerId}`, { name, minTTL: Number(minTTL) || 0, apiParams })
      setNotice('服务商配置已保存')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }
  async function syncProvider() {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.post(`/dns/providers/${providerId}/sync-domains`)
      setNotice('域名列表同步完成')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '同步失败')
    } finally {
      setSaving(false)
    }
  }
  async function createDomain() {
    setSaving(true)
    setError('')
    try {
      await api.post(`/dns/providers/${providerId}/domains`, { name: domainName })
      setDomainOpen(false)
      setDomainName('')
      setNotice('域名已添加')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '添加域名失败')
    } finally {
      setSaving(false)
    }
  }
  async function removeDomain() {
    if (!deleteDomain) return
    setSaving(true)
    try {
      await api.delete(`/dns/domains/${deleteDomain.id}`)
      setDeleteDomain(null)
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '删除域名失败')
    } finally {
      setSaving(false)
    }
  }

  if (loading && !data) return <LoadingState />
  if (!data) {
    return (
      <div className="mx-auto w-full max-w-3xl">
        <ErrorBanner message={error || '找不到服务商'} onRetry={load} />
      </div>
    )
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <PageHeader
        back={
          <Button variant="ghost" size="sm" icon={ArrowLeftIcon} onClick={() => navigate('/dns/providers')}>
            返回 DNS 服务商
          </Button>
        }
        title={data.provider.name}
        description={data.provider.typeName || data.provider.type}
        actions={
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" icon={ArrowClockwiseIcon} loading={saving} onClick={syncProvider}>
              同步域名
            </Button>
            <Button variant="primary" size="sm" icon={PlusIcon} onClick={() => setDomainOpen(true)}>
              添加域名
            </Button>
          </div>
        }
      />
      {error && <ErrorBanner message={error} onRetry={load} />}
      {notice && <SuccessBanner message={notice} />}

      <section className="flex flex-col gap-4 border-t border-kumo-line pt-5">
        <Text variant="heading" as="h3">
          账号配置
        </Text>
        <div className="max-w-xl">
          <div className="mb-4 flex max-w-xl flex-col gap-4">
            <Input label="账号名称" value={name} onChange={(e) => setName(e.target.value)} />
            <Input label="最小 TTL（秒）" type="number" value={minTTL} onChange={(e) => setMinTTL(e.target.value)} />
          </div>
          <ConfigForm value={apiParams} onChange={setApiParams} fields={[]} jsonRows={8} />
        </div>
        <div>
          <Button variant="primary" loading={saving} onClick={save}>
            保存配置
          </Button>
        </div>
      </section>

      <section className="flex flex-col gap-3 border-t border-kumo-line pt-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Text variant="heading" as="h3">
            域名列表
          </Text>
          <Select
            aria-label="筛选域名"
            value={filter}
            onValueChange={(v) => {
              setFilter(String(v ?? ''))
              setPage(1)
            }}
            items={[
              { value: '', label: '全部域名' },
              { value: 'down', label: '解析异常' },
              { value: 'deleted', label: '已删除' },
            ]}
          />
        </div>
        {loading ? (
          <LoadingState />
        ) : data.domains.items.length === 0 ? (
          <EmptyState title="暂无域名" />
        ) : (
          <Table
            footer={
              <PaginationBar
                page={data.domains.page}
                perPage={data.domains.size}
                total={data.domains.total}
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
                <Table.Head>域名</Table.Head>
                <Table.Head>状态</Table.Head>
                <Table.Head>解析记录</Table.Head>
                <Table.Head>更新时间</Table.Head>
                <Table.Head className="w-24">操作</Table.Head>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {data.domains.items.map((domain) => (
                <Table.Row
                  key={domain.id}
                  className="cursor-pointer"
                  onClick={() => navigate(`/dns/domains/${domain.id}`)}
                >
                  <Table.Cell>
                    <span className="font-medium text-kumo-default">{domain.name}</span>
                  </Table.Cell>
                  <Table.Cell>
                    <div className="flex flex-wrap gap-1">
                      <StatusBadge active={domain.isUp} activeText="正常" inactiveText="异常" />
                      {domain.isDeleted && <Badge variant="error">已删除</Badge>}
                    </div>
                  </Table.Cell>
                  <Table.Cell>
                    <Text variant="secondary" size="xs">
                      节点 {domain.countNodeRecords} / 网站 {domain.countServerRecords} / 集群 {domain.countClusters}
                    </Text>
                  </Table.Cell>
                  <Table.Cell>
                    <Text variant="secondary" size="xs">
                      {domain.dataUpdatedTime || '-'}
                    </Text>
                  </Table.Cell>
                  <Table.Cell onClick={(e) => e.stopPropagation()}>
                    <IconActionButton label="删除域名" icon={TrashIcon} onClick={() => setDeleteDomain(domain)} />
                  </Table.Cell>
                </Table.Row>
              ))}
            </Table.Body>
          </Table>
        )}
      </section>

      <FormDialog open={domainOpen} onOpenChange={setDomainOpen} title="添加域名" loading={saving} onSubmit={createDomain}>
        <Input label="域名 *" placeholder="example.com" value={domainName} onChange={(e) => setDomainName(e.target.value)} />
      </FormDialog>
      <ConfirmDialog
        open={deleteDomain !== null}
        onOpenChange={(open) => !open && setDeleteDomain(null)}
        title="删除域名"
        description={`确定要删除域名「${deleteDomain?.name ?? ''}」吗？`}
        confirmText="删除"
        loading={saving}
        onConfirm={removeDomain}
      />
    </div>
  )
}

interface DomainDetail {
  id: number
  name: string
  isOn: boolean
  isUp: boolean
  isDeleted: boolean
  providerId: number
  dataError: string
  dataUpdatedTime: string
  countServerRecords: number
  countNodeRecords: number
  countAllServers: number
  countAllNodes: number
  serversChanged: boolean
  nodesChanged: boolean
  routes: { name: string; code: string }[]
  clusters: { id: number; name: string; dnsName: string }[]
}

export function DNSDomainDetailPage() {
  const { domainId = '' } = useParams()
  const navigate = useNavigate()
  const [domain, setDomain] = useState<DomainDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [name, setName] = useState('')
  const [isOn, setIsOn] = useState(true)
  const [deleteOpen, setDeleteOpen] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await api.get<DomainDetail>(`/dns/domains/${domainId}`)
      setDomain(res)
      setName(res.name)
      setIsOn(res.isOn)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载域名失败')
    } finally {
      setLoading(false)
    }
  }, [domainId])
  useEffect(() => {
    void load()
  }, [load])

  async function save() {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.put(`/dns/domains/${domainId}`, { name, isOn })
      setNotice('域名已保存')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }
  async function sync() {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.post(`/dns/domains/${domainId}/sync`)
      setNotice('域名解析同步完成')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '同步失败')
    } finally {
      setSaving(false)
    }
  }
  async function recover() {
    setSaving(true)
    setError('')
    try {
      await api.post(`/dns/domains/${domainId}/recover`)
      setNotice('域名已恢复')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '恢复失败')
    } finally {
      setSaving(false)
    }
  }
  async function remove() {
    setSaving(true)
    try {
      await api.delete(`/dns/domains/${domainId}`)
      navigate('/dns/providers', { replace: true })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '删除失败')
    } finally {
      setSaving(false)
    }
  }

  if (loading && !domain) return <LoadingState />
  if (!domain) {
    return (
      <div className="mx-auto w-full max-w-3xl">
        <ErrorBanner message={error || '找不到域名'} onRetry={load} />
      </div>
    )
  }

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <PageHeader
        back={
          <Button variant="ghost" size="sm" icon={ArrowLeftIcon} onClick={() => navigate(`/dns/providers/${domain.providerId}`)}>
            返回 DNS 服务商
          </Button>
        }
        title={domain.name}
        description={domain.dataError || '域名解析状态与关联集群'}
        actions={
          <div className="flex flex-wrap gap-2">
            {domain.isDeleted ? (
              <Button variant="secondary" size="sm" loading={saving} onClick={recover}>
                恢复域名
              </Button>
            ) : (
              <Button variant="secondary" size="sm" icon={ArrowClockwiseIcon} loading={saving} onClick={sync}>
                同步解析
              </Button>
            )}
            <Button variant="destructive" size="sm" onClick={() => setDeleteOpen(true)}>
              删除
            </Button>
          </div>
        }
      />
      {error && <ErrorBanner message={error} onRetry={load} />}
      {notice && <SuccessBanner message={notice} />}

      <div className="grid grid-cols-2 gap-4 border-t border-kumo-line pt-5 sm:grid-cols-4">
        <div className="flex flex-col gap-1">
          <Text variant="secondary" size="xs">
            状态
          </Text>
          <div className="flex gap-1">
            <StatusBadge active={domain.isUp} activeText="正常" inactiveText="异常" />
            {domain.isDeleted && <Badge variant="error">已删除</Badge>}
          </div>
        </div>
        <div className="flex flex-col gap-1">
          <Text variant="secondary" size="xs">
            支持线路
          </Text>
          <Text size="sm">{domain.routes.length}</Text>
        </div>
        <div className="flex flex-col gap-1">
          <Text variant="secondary" size="xs">
            节点解析
          </Text>
          <Text size="sm">
            {domain.countNodeRecords}/{domain.countAllNodes}
          </Text>
        </div>
        <div className="flex flex-col gap-1">
          <Text variant="secondary" size="xs">
            网站解析
          </Text>
          <Text size="sm">
            {domain.countServerRecords}/{domain.countAllServers}
          </Text>
        </div>
      </div>

      {(domain.nodesChanged || domain.serversChanged) && (
        <Text variant="secondary" size="sm">
          {domain.nodesChanged ? '节点解析有变更需要同步' : ''}
          {domain.nodesChanged && domain.serversChanged ? '；' : ''}
          {domain.serversChanged ? '网站解析有变更需要同步' : ''}
        </Text>
      )}

      <section className="flex flex-col gap-4 border-t border-kumo-line pt-5">
        <Text variant="heading" as="h3">
          域名设置
        </Text>
        <div className="flex max-w-xl flex-col gap-4">
          <Input label="域名" value={name} onChange={(e) => setName(e.target.value)} />
          <Switch label="启用域名" checked={isOn} onCheckedChange={setIsOn} />
          <div>
            <Button variant="primary" loading={saving} onClick={save}>
              保存域名
            </Button>
          </div>
        </div>
      </section>

      {domain.routes.length > 0 && (
        <section className="flex flex-col gap-3 border-t border-kumo-line pt-5">
          <Text variant="heading" as="h3">
            支持的解析线路
          </Text>
          <div className="flex flex-wrap gap-1.5">
            {domain.routes.map((route) => (
              <Badge key={route.code || route.name} variant="secondary">
                {route.name}
                {route.code && route.code !== route.name ? ` (${route.code})` : ''}
              </Badge>
            ))}
          </div>
        </section>
      )}

      <section className="flex flex-col gap-3 border-t border-kumo-line pt-5">
        <Text variant="heading" as="h3">
          关联集群
        </Text>
        {domain.clusters.length === 0 ? (
          <Text variant="secondary" size="sm">
            暂无集群使用此域名
          </Text>
        ) : (
          <Table>
            <Table.Header>
              <Table.Row>
                <Table.Head>集群名称</Table.Head>
                <Table.Head>DNS 子域名</Table.Head>
                <Table.Head className="w-24">操作</Table.Head>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {domain.clusters.map((cluster) => (
                <Table.Row
                  key={cluster.id}
                  className="cursor-pointer"
                  onClick={() => navigate(`/dns/clusters/${cluster.id}`)}
                >
                  <Table.Cell>{cluster.name}</Table.Cell>
                  <Table.Cell>{cluster.dnsName || '-'}</Table.Cell>
                  <Table.Cell onClick={(e) => e.stopPropagation()}>
                    <Button variant="ghost" size="sm" onClick={() => navigate(`/dns/clusters/${cluster.id}`)}>
                      查看
                    </Button>
                  </Table.Cell>
                </Table.Row>
              ))}
            </Table.Body>
          </Table>
        )}
      </section>
      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="删除域名"
        description={`确定要删除域名「${domain.name}」吗？`}
        confirmText="删除"
        loading={saving}
        onConfirm={remove}
      />
    </div>
  )
}
