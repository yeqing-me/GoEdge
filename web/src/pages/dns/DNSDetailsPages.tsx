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
import { parseObject } from '@/components/ConfigForm'
import { DNSProviderParamsEditor, validateDNSProviderParams } from '@/components/DNSProviderParamsEditor'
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
  const [cnameText, setCnameText] = useState('')
  const [nodeDnsEdit, setNodeDnsEdit] = useState<{
    nodeId: number
    nodeName: string
    ipAddr: string
    nodeIPAddressId: number
    dnsDomainId: number
    routes: string[]
    routesAll: { code: string; name: string }[]
  } | null>(null)
  const [serverDnsEdit, setServerDnsEdit] = useState<{ serverId: number; serverName: string; dnsName: string } | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await api.get<JsonObject>(`/dns/clusters/${clusterId}`)
      setData(res)
      const dns = parseObject(res.dns)
      setForm(dns)
      const records = Array.isArray(dns.cnameRecords) ? (dns.cnameRecords as string[]) : []
      setCnameText(records.join('\n'))
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载 DNS集群失败')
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
        cnameRecords: cnameText
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean),
        ttl: form.ttl,
        cnameAsDomain: form.cnameAsDomain,
        includingLnNodes: form.includingLnNodes,
        generateServerCNAME: form.generateServerCNAME,
      })
      setNotice('保存成功')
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
      setNotice('DNS解析记录同步已触发')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '同步失败')
    } finally {
      setSaving(false)
    }
  }
  async function openNodeDnsEdit(node: JsonObject) {
    setError('')
    try {
      const info = await api.get<{
        ipAddr: string
        nodeIPAddressId?: number
        dnsDomainId?: number
        routes?: string[]
        routesAll?: { code: string; name: string }[]
      }>(`/dns/issues/node-dns/${String(node.id)}`)
      setNodeDnsEdit({
        nodeId: Number(node.id),
        nodeName: String(node.name ?? ''),
        ipAddr: info.ipAddr || String(node.ipAddr || ''),
        nodeIPAddressId: info.nodeIPAddressId || Number(node.ipAddrId) || 0,
        dnsDomainId: info.dnsDomainId || 0,
        routes: info.routes || [],
        routesAll: info.routesAll || [],
      })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载节点 DNS 配置失败')
    }
  }
  async function saveNodeDnsEdit() {
    if (!nodeDnsEdit) return
    setSaving(true)
    setError('')
    try {
      await api.put('/dns/issues/node-dns', {
        nodeId: nodeDnsEdit.nodeId,
        ipAddr: nodeDnsEdit.ipAddr,
        nodeIPAddressId: nodeDnsEdit.nodeIPAddressId,
        dnsDomainId: nodeDnsEdit.dnsDomainId,
        routes: nodeDnsEdit.routes,
      })
      setNodeDnsEdit(null)
      setNotice('节点解析记录已更新')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存节点 DNS 失败')
    } finally {
      setSaving(false)
    }
  }
  async function saveServerDnsEdit() {
    if (!serverDnsEdit) return
    setSaving(true)
    setError('')
    try {
      await api.put(`/servers/${serverDnsEdit.serverId}/settings/dns`, {
        dnsName: serverDnsEdit.dnsName,
        supportCNAME: true,
      })
      setServerDnsEdit(null)
      setNotice('网站解析记录已更新')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存网站 DNS 失败')
    } finally {
      setSaving(false)
    }
  }
  async function deleteTask(taskId: number) {
    setSaving(true)
    setError('')
    try {
      await api.delete(`/dns/tasks/${taskId}`)
      setNotice('任务已删除')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '删除任务失败')
    } finally {
      setSaving(false)
    }
  }
  async function fixIssue(issue: JsonObject) {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const type = String(issue.type ?? '')
      if (type === 'node') {
        await openNodeDnsEdit({ id: issue.targetId, name: issue.target })
        return
      }
      const domainId =
        Number((issue.params as Record<string, unknown> | undefined)?.domainId) || Number(form.domainId) || 0
      if (domainId <= 0) {
        setError('请先配置主域名')
        return
      }
      const res = await api.post<{ ok: boolean; shouldFix?: boolean; error?: string }>('/dns/issues/sync-domain', { domainId })
      if (!res.ok) {
        setError(res.error || (res.shouldFix ? '请先修复 DNS域名问题' : '同步解析失败'))
        return
      }
      setNotice('DNS 问题已修复')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '修复失败')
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
  const selectedDomain = domains.find((d) => String(d.id) === String(form.domainId ?? ''))
  const domainName = selectedDomain?.name || 'example.com'
  const dnsName = String(form.dnsName ?? '')
  const fixedCname = dnsName ? `${dnsName}.${selectedDomain?.name || '主域名'}` : '当前集群的DNS子域名'

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <PageHeader
        back={
          <Button variant="ghost" size="sm" icon={ArrowLeftIcon} onClick={() => navigate('/dns')}>
            返回 DNS集群
          </Button>
        }
        title={String(cluster.name || 'DNS集群')}
        description={data.dnsHasChanges ? '检测到解析记录有变化，需要同步' : '集群节点与网站的 DNS解析配置'}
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
          <div className="flex flex-col gap-1">
            <Select
              label="主域名"
              value={String(form.domainId ?? 0)}
              onValueChange={(v) => setForm({ ...form, domainId: Number(v) || 0 })}
              items={[
                { value: '0', label: '不使用主域名' },
                ...domains.map((d) => ({ value: String(d.id), label: d.providerName ? `${d.name} (${d.providerName})` : d.name })),
              ]}
            />
            <Text variant="secondary" size="xs">
              用于生成集群节点和网站的CNAME和DNS解析记录，修改后将自动删除旧域名中的相关记录。
            </Text>
          </div>
          <div className="flex flex-col gap-1">
            <Input label="DNS子域名" value={String(form.dnsName ?? '')} onChange={(e) => setForm({ ...form, dnsName: e.target.value })} />
            <Text variant="secondary" size="xs">
              当前集群的子域名，和主域名一起组成集群节点的子域名，修改后将自动删除旧域名中的相关记录。
            </Text>
          </div>
          <Switch label="自动同步节点解析" checked={Boolean(form.nodesAutoSync)} onCheckedChange={(v) => setForm({ ...form, nodesAutoSync: v })} />
          <Switch label="自动同步网站解析" checked={Boolean(form.serversAutoSync)} onCheckedChange={(v) => setForm({ ...form, serversAutoSync: v })} />
          <div className="flex flex-col gap-1">
            <Switch label="为每个网站生成 CNAME" checked={Boolean(form.generateServerCNAME)} onCheckedChange={(v) => setForm({ ...form, generateServerCNAME: v })} />
            <Text variant="secondary" size="xs">
              {`选中后，表示自动为每个网站生成一个不同的CNAME(比如015ea810.${domainName});如果不选中，表示每个网站都使用当前集群的DNS子域名作为固定的CNAME(即${fixedCname})。`}
            </Text>
          </div>
          <div className="flex flex-col gap-1">
            <Switch label="允许使用 CNAME 访问网站" checked={Boolean(form.cnameAsDomain)} onCheckedChange={(v) => setForm({ ...form, cnameAsDomain: v })} />
            <Text variant="secondary" size="xs">
              选中后，表示允许使用CNAME直接访问网站；如果取消选中，则表示CNAME只作为DNS解析记录使用。
            </Text>
          </div>
          <div className="flex flex-col gap-1">
            <Switch label="包含 Ln 节点" checked={Boolean(form.includingLnNodes)} onCheckedChange={(v) => setForm({ ...form, includingLnNodes: v })} />
            <Text variant="secondary" size="xs">
              选中后，表示域名解析中包含L2及以上级别节点，也就意味着用户请求可能会被分配到这些节点。
            </Text>
          </div>
          <div className="flex flex-col gap-1">
            <Input label="TTL（秒）" type="number" value={String(form.ttl ?? 0)} onChange={(e) => setForm({ ...form, ttl: Number(e.target.value) || 0 })} />
            <Text variant="secondary" size="xs">
              每个DNS服务商或者账号的TTL限制各有不同，请注意取值范围；修改后，只对新的解析记录生效。0表示使用默认。
            </Text>
          </div>
          <div className="flex flex-col gap-2">
            <Text variant="secondary" size="xs">
              自动生成 CNAME 记录（每行一个）
            </Text>
            <textarea
              aria-label="CNAME 记录"
              className="min-h-24 w-full rounded-md border border-kumo-line bg-kumo-base p-2 text-sm text-kumo-default"
              value={cnameText}
              onChange={(e) => setCnameText(e.target.value)}
            />
            <Text variant="secondary" size="xs">
              除集群已创建的网站之外，自动解析到集群的CNAME记录，比如www。
            </Text>
          </div>
          <div>
            <Button variant="primary" loading={saving} onClick={save}>
              保存
            </Button>
          </div>
        </div>
      )}

      {tab === 'records' && (
        <div className="flex flex-col gap-6">
          <Text variant="secondary" size="sm">
            下面的DNS解析记录也可以手工在DNS服务商提供的管理平台添加。
          </Text>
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
                    <Table.Head className="w-28">操作</Table.Head>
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
                      <Table.Cell>
                        <Button variant="ghost" size="sm" onClick={() => void openNodeDnsEdit(node)}>
                          修改解析
                        </Button>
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
            {!Boolean(form.generateServerCNAME) && (
              <Text variant="secondary" size="sm">
                {`当前集群未开启“为每个网站生成CNAME”，所有网站共用集群的DNS子域名（${selectedDomain?.name ? `${dnsName}.${selectedDomain.name}` : '未设置'}）作为固定CNAME，无需单独设置网站解析记录。`}
              </Text>
            )}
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
                    <Table.Head className="w-28">操作</Table.Head>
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
                      <Table.Cell>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() =>
                            setServerDnsEdit({
                              serverId: Number(server.id),
                              serverName: String(server.name ?? ''),
                              dnsName: String(server.dnsName ?? ''),
                            })
                          }
                        >
                          修改解析
                        </Button>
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
                    <Table.Head className="w-24">操作</Table.Head>
                  </Table.Row>
                </Table.Header>
                <Table.Body>
                  {issues.map((issue, index) => (
                    <Table.Row key={index}>
                      <Table.Cell>{String(issue.target ?? '')}</Table.Cell>
                      <Table.Cell>{String(issue.description ?? '')}</Table.Cell>
                      <Table.Cell>
                        <Button variant="ghost" size="sm" loading={saving} onClick={() => void fixIssue(issue)}>
                          修复
                        </Button>
                      </Table.Cell>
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
                    <Table.Head>对象</Table.Head>
                    <Table.Head>状态</Table.Head>
                    <Table.Head>更新时间</Table.Head>
                    <Table.Head className="w-20">操作</Table.Head>
                  </Table.Row>
                </Table.Header>
                <Table.Body>
                  {tasks.map((task) => (
                    <Table.Row key={String(task.id)}>
                      <Table.Cell>{String(task.type ?? '')}</Table.Cell>
                      <Table.Cell>{[task.nodeName, task.serverName].filter(Boolean).join(' / ') || '-'}</Table.Cell>
                      <Table.Cell>{task.isDone ? (task.isOk ? '完成' : String(task.error || '失败')) : '同步中'}</Table.Cell>
                      <Table.Cell>{String(task.updatedTime ?? '')}</Table.Cell>
                      <Table.Cell>
                        <Button variant="ghost" size="sm" onClick={() => void deleteTask(Number(task.id))}>
                          删除
                        </Button>
                      </Table.Cell>
                    </Table.Row>
                  ))}
                </Table.Body>
              </Table>
            )}
          </section>
        </div>
      )}

      <FormDialog
        open={nodeDnsEdit !== null}
        onOpenChange={(open) => !open && setNodeDnsEdit(null)}
        title={nodeDnsEdit ? `修改节点解析 - ${nodeDnsEdit.nodeName}` : '修改节点解析'}
        loading={saving}
        onSubmit={saveNodeDnsEdit}
      >
        {nodeDnsEdit && (
          <>
            <div className="flex flex-col gap-1">
              <Input
                label="解析 IP"
                value={nodeDnsEdit.ipAddr}
                onChange={(e) => setNodeDnsEdit({ ...nodeDnsEdit, ipAddr: e.target.value })}
              />
              <Text variant="secondary" size="xs">用于域名解析的节点IP地址。</Text>
            </div>
            <div className="flex flex-col gap-1">
              <Input
                label="DNS域名 ID"
                type="number"
                value={String(nodeDnsEdit.dnsDomainId)}
                onChange={(e) => setNodeDnsEdit({ ...nodeDnsEdit, dnsDomainId: Number(e.target.value) || 0 })}
              />
              <Text variant="secondary" size="xs">由当前节点所属集群设置。</Text>
            </div>
            <div className="flex flex-col gap-1">
              <Input
                label="解析线路代码（逗号分隔）"
                value={nodeDnsEdit.routes.join(', ')}
                onChange={(e) =>
                  setNodeDnsEdit({
                    ...nodeDnsEdit,
                    routes: e.target.value
                      .split(/[\s,]+/)
                      .map((s) => s.trim())
                      .filter(Boolean),
                  })
                }
              />
              <Text variant="secondary" size="xs">当前节点IP对应的线路。</Text>
            </div>
            {nodeDnsEdit.routesAll.length > 0 && (
              <Text variant="secondary" size="xs">
                可用线路：{nodeDnsEdit.routesAll.map((r) => `${r.name}(${r.code})`).join('、')}
              </Text>
            )}
          </>
        )}
      </FormDialog>

      <FormDialog
        open={serverDnsEdit !== null}
        onOpenChange={(open) => !open && setServerDnsEdit(null)}
        title={serverDnsEdit ? `修改网站解析 - ${serverDnsEdit.serverName}` : '修改网站解析'}
        loading={saving}
        onSubmit={saveServerDnsEdit}
      >
        {serverDnsEdit && (
          <div className="flex flex-col gap-1">
            <Input
              label="DNS子域名"
              value={serverDnsEdit.dnsName}
              onChange={(e) => setServerDnsEdit({ ...serverDnsEdit, dnsName: e.target.value })}
            />
            <Text variant="secondary" size="xs">英文字母、数字的组合，最长30个字符。</Text>
          </div>
        )}
      </FormDialog>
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
      setError(err instanceof ApiError ? err.message : '加载 DNS服务商失败')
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
      if (!data) return
      const validationError = validateDNSProviderParams(data.provider.type, apiParams)
      if (validationError) {
        setError(validationError)
        setSaving(false)
        return
      }
      await api.put(`/dns/providers/${providerId}`, { name, minTTL: Number(minTTL) || 0, apiParams })
      setNotice('保存成功')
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
            返回 DNS服务商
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
            <div className="flex flex-col gap-1">
              <Input label="账号名称 *" value={name} onChange={(e) => setName(e.target.value)} />
              <Text variant="secondary" size="xs">用来方便区分不同的账号。</Text>
            </div>
            <div className="flex flex-col gap-1">
              <Input label="最小TTL（秒）" type="number" value={minTTL} onChange={(e) => setMinTTL(e.target.value)} />
              <Text variant="secondary" size="xs">生成的DNS时可以使用的最小TTL，请根据你选择的服务商和你在服务商中的账号等级进行填写；不填写或者0表示默认。</Text>
            </div>
          </div>
          <DNSProviderParamsEditor type={data.provider.type} value={apiParams} onChange={setApiParams} />
        </div>
        <div>
          <Button variant="primary" loading={saving} onClick={save}>
            保存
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
  const [domainNodes, setDomainNodes] = useState<{ name: string; clusters: { id: number; name: string; nodes: { id: number; name: string; ipAddr: string; isOk: boolean }[] }[] } | null>(null)
  const [domainServers, setDomainServers] = useState<{ name: string; clusters: { id: number; name: string; dnsName: string; servers: { id: number; name: string; dnsName: string; isOk: boolean }[] }[] } | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)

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
      setNotice('保存成功')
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
  async function loadDomainNodes() {
    setDetailLoading(true)
    setError('')
    try {
      setDomainNodes(await api.get(`/dns/domains/${domainId}/nodes`))
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载节点解析详情失败')
    } finally {
      setDetailLoading(false)
    }
  }
  async function loadDomainServers() {
    setDetailLoading(true)
    setError('')
    try {
      setDomainServers(await api.get(`/dns/domains/${domainId}/servers`))
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载网站解析详情失败')
    } finally {
      setDetailLoading(false)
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
            返回 DNS服务商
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
                    <div className="flex flex-col gap-1">
            <Input label="域名 *" value={name} onChange={(e) => setName(e.target.value)} />
            <Text variant="secondary" size="xs">在DNS服务商中可以管理的域名。</Text>
          </div>
          <Switch label="启用当前域名" checked={isOn} onCheckedChange={setIsOn} />
          <div>
            <Button variant="primary" loading={saving} onClick={save}>
              保存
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
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Text variant="heading" as="h3">
            节点与网站解析详情
          </Text>
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" loading={detailLoading} onClick={() => void loadDomainNodes()}>
              节点解析
            </Button>
            <Button variant="secondary" size="sm" loading={detailLoading} onClick={() => void loadDomainServers()}>
              网站解析
            </Button>
          </div>
        </div>
        {domainNodes && (
          <div className="flex flex-col gap-2">
            <Text size="sm">节点解析记录</Text>
            {domainNodes.clusters.length === 0 ? (
              <Text variant="secondary" size="sm">暂无关联节点</Text>
            ) : (
              <Table>
                <Table.Header>
                  <Table.Row>
                    <Table.Head>集群</Table.Head>
                    <Table.Head>节点</Table.Head>
                    <Table.Head>IP</Table.Head>
                    <Table.Head>状态</Table.Head>
                  </Table.Row>
                </Table.Header>
                <Table.Body>
                  {domainNodes.clusters.flatMap((cluster) =>
                    cluster.nodes.length === 0 ? (
                      <Table.Row key={`${cluster.id}-empty`}>
                        <Table.Cell>{cluster.name}</Table.Cell>
                        <Table.Cell colSpan={3}>
                          <Text variant="secondary" size="xs">暂无节点</Text>
                        </Table.Cell>
                      </Table.Row>
                    ) : (
                      cluster.nodes.map((node) => (
                        <Table.Row key={`${cluster.id}-${node.id}`}>
                          <Table.Cell>{cluster.name}</Table.Cell>
                          <Table.Cell>{node.name}</Table.Cell>
                          <Table.Cell>{node.ipAddr || '-'}</Table.Cell>
                          <Table.Cell>
                            <Badge variant={node.isOk ? 'success' : 'error'}>{node.isOk ? '已解析' : '未解析'}</Badge>
                          </Table.Cell>
                        </Table.Row>
                      ))
                    ),
                  )}
                </Table.Body>
              </Table>
            )}
          </div>
        )}
        {domainServers && (
          <div className="flex flex-col gap-2">
            <Text size="sm">网站解析记录</Text>
            {domainServers.clusters.length === 0 ? (
              <Text variant="secondary" size="sm">暂无关联网站</Text>
            ) : (
              <Table>
                <Table.Header>
                  <Table.Row>
                    <Table.Head>集群</Table.Head>
                    <Table.Head>网站</Table.Head>
                    <Table.Head>CNAME</Table.Head>
                    <Table.Head>状态</Table.Head>
                  </Table.Row>
                </Table.Header>
                <Table.Body>
                  {domainServers.clusters.flatMap((cluster) =>
                    cluster.servers.length === 0 ? (
                      <Table.Row key={`${cluster.id}-empty`}>
                        <Table.Cell>{cluster.name}</Table.Cell>
                        <Table.Cell colSpan={3}>
                          <Text variant="secondary" size="xs">暂无网站</Text>
                        </Table.Cell>
                      </Table.Row>
                    ) : (
                      cluster.servers.map((server) => (
                        <Table.Row key={`${cluster.id}-${server.id}`}>
                          <Table.Cell>{cluster.name}</Table.Cell>
                          <Table.Cell>{server.name}</Table.Cell>
                          <Table.Cell>{server.dnsName || '-'}</Table.Cell>
                          <Table.Cell>
                            <Badge variant={server.isOk ? 'success' : 'error'}>{server.isOk ? '已解析' : '未解析'}</Badge>
                          </Table.Cell>
                        </Table.Row>
                      ))
                    ),
                  )}
                </Table.Body>
              </Table>
            )}
          </div>
        )}
      </section>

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
                <Table.Head>DNS子域名</Table.Head>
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
