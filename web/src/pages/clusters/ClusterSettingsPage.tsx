import { Badge } from '@cloudflare/kumo/components/badge'
import { Button } from '@cloudflare/kumo/components/button'
import { Input, Textarea } from '@cloudflare/kumo/components/input'
import { Select } from '@cloudflare/kumo/components/select'
import { Switch } from '@cloudflare/kumo/components/switch'
import { Tabs } from '@cloudflare/kumo/components/tabs'
import { Table } from '@/components/common/Table'
import { Text } from '@cloudflare/kumo/components/text'
import { ArrowLeft as ArrowLeftIcon, Pencil as PencilSimpleIcon, Plus as PlusIcon, Trash2 as TrashIcon } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ApiError, api, type PagedResult } from '@/api/client'
import { ConfigForm, parseObject } from '@/components/ConfigForm'
import { GenericConfigSection } from '@/components/GenericConfigSection'
import {
  ConfirmDialog,
  EmptyState,
  ErrorBanner,
  FormDialog,
  IconActionButton,
  LoadingState,
  PageHeader,
  SuccessBanner,
} from '@/components/common'

type JsonObject = Record<string, unknown>

interface ClusterDetail {
  id: number
  name: string
  installDir: string
  grantId: number
  timeZone: string
  nodeMaxThreads: number
  maxConcurrentReads: number
  maxConcurrentWrites: number
  autoOpenPorts: boolean
  autoRemoteStart: boolean
  autoInstallNftables: boolean
  autoEnableBBR: boolean
  autoSystemTuning: boolean
  autoTrimDisks: boolean
  clock: { autoSync: boolean; server: string }
  sshParams: { port: number }
}

const CLUSTER_TABS = [
  { value: 'basic', label: '基础设置' },
  { value: 'dns', label: 'DNS设置' },
  { value: 'dnsRecords', label: '解析记录' },
  { value: 'health', label: '健康检查' },
  { value: 'globalServerConfig', label: '网站设置' },
  { value: 'cache', label: '缓存策略' },
  { value: 'waf', label: 'WAF策略' },
  { value: 'firewallAction', label: 'WAF动作' },
  { value: 'webp', label: 'WebP策略' },
  { value: 'metrics', label: '统计指标' },
  { value: 'ddosProtection', label: 'DDoS防护' },
  { value: 'ddosProtectionStatus', label: 'DDoS防护状态' },
  { value: 'service', label: '系统服务' },
  { value: 'serviceStatus', label: '系统服务状态' },
  { value: 'delete', label: '删除集群' },
]

function HealthSection({ clusterId }: { clusterId: string }) {
  const [config, setConfig] = useState<JsonObject>({})
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [results, setResults] = useState<{ nodeId: number; nodeName: string; nodeAddr?: string; isOk: boolean; error?: string; costMs?: number }[]>([])
  const [domainError, setDomainError] = useState('')
  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const data = await api.get<JsonObject>(`/clusters/${clusterId}/settings/health`)
      setConfig(parseObject(data.healthCheck))
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载健康检查配置失败')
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
      await api.put(`/clusters/${clusterId}/settings/health`, { healthCheck: config })
      setNotice('保存成功')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }
  async function run() {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const res = await api.post<{
        count: number
        results?: { nodeId: number; nodeName: string; nodeAddr?: string; isOk: boolean; error?: string; costMs?: number }[]
      }>(`/clusters/${clusterId}/settings/health/run`)
      setResults(res.results ?? [])
      setNotice(`已执行健康检查，检查节点数：${res.count}`)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '执行检查失败')
    } finally {
      setSaving(false)
    }
  }
  async function checkDomain() {
    const url = String(config.url ?? '')
    let host = url
    try {
      host = new URL(url).hostname
    } catch {
      const match = url.match(/^[a-z]+:\/\/([^/:]+)/i)
      host = match ? match[1] : url
    }
    if (!host) {
      setDomainError('请先填写检查 URL')
      return
    }
    try {
      const res = await api.post<{ isOk: boolean }>(`/clusters/${clusterId}/settings/health/checkDomain`, { host })
      setDomainError(res.isOk ? '' : '在当前集群中找不到此域名，可能会影响健康检查结果')
    } catch (err) {
      setDomainError(err instanceof ApiError ? err.message : '检查域名失败')
    }
  }
  if (loading) return <LoadingState />
  return (
    <div className="flex flex-col gap-5">
      {error && <ErrorBanner message={error} onRetry={load} />}
      {notice && <SuccessBanner message={notice} />}
      <div>
        <ConfigForm
          value={config}
          onChange={setConfig}
          fields={[
            { path: 'isOn', label: '启用健康检查', type: 'switch', description: '通过访问节点上的网站URL来确定节点是否健康。' },
            { path: 'url', label: '检查URL', description: '健康检查请求的URL。' },
            { path: 'interval.count', label: '检查间隔数值', type: 'number', description: '两次检查之间的间隔。' },
            {
              path: 'interval.unit',
              label: '检查间隔单位',
              type: 'select',
              options: [
                { value: 'ms', label: '毫秒' },
                { value: 'second', label: '秒' },
                { value: 'minute', label: '分钟' },
              ],
            },
            { path: 'timeout.count', label: '超时时间数值', type: 'number', description: '读取检测URL超时时间。' },
            {
              path: 'timeout.unit',
              label: '超时时间单位',
              type: 'select',
              options: [
                { value: 'ms', label: '毫秒' },
                { value: 'second', label: '秒' },
              ],
            },
            { path: 'statusCodes', label: '允许的状态码', type: 'numberList', description: '允许检测URL返回的状态码列表。' },
            { path: 'countTries', label: '尝试次数', type: 'number', description: '如果读取检测URL失败后需要再次尝试的次数。' },
            { path: 'tryDelay.count', label: '重试间隔数值', type: 'number', description: '如果读取检测URL失败后再次尝试时的间隔时间。' },
            {
              path: 'tryDelay.unit',
              label: '重试间隔单位',
              type: 'select',
              options: [
                { value: 'ms', label: '毫秒' },
                { value: 'second', label: '秒' },
              ],
            },
            { path: 'countUp', label: '连续在线认定次数', type: 'number', description: '连续N次检查成功后自动恢复上线。' },
            { path: 'countDown', label: '连续离线认定次数', type: 'number', description: '连续N次检查失败后自动下线。' },
            { path: 'autoDown', label: '失败后自动下线', type: 'switch', description: '选中后系统会根据健康检查的结果自动标记节点IP的上线/下线状态，并可能自动同步DNS设置。' },
            { path: 'userAgent', label: 'User-Agent', description: '发送到服务器的User-Agent值，不填写表示使用默认值。' },
            { path: 'onlyBasicRequest', label: '只做基础请求', type: 'switch', description: '只做基础的请求，不处理反向代理（不检查源站）、WAF等。' },
            { path: 'accessLogIsOn', label: '记录访问日志', type: 'switch', description: '记录健康检查的访问日志。' },
          ]}
        />
      </div>
      {domainError && <ErrorBanner message={domainError} />}
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" loading={saving} onClick={save}>
          保存
        </Button>
        <Button variant="secondary" loading={saving} onClick={() => void checkDomain()}>
          检查域名
        </Button>
        <Button variant="secondary" loading={saving} onClick={run}>
          立即检查
        </Button>
      </div>
      {results.length > 0 && (
        <Table>
          <Table.Header>
            <Table.Row>
              <Table.Head>节点</Table.Head>
              <Table.Head>地址</Table.Head>
              <Table.Head>结果</Table.Head>
              <Table.Head>错误信息</Table.Head>
              <Table.Head>耗时</Table.Head>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {results.map((result) => (
              <Table.Row key={`${result.nodeId}-${result.nodeAddr ?? ''}`}>
                <Table.Cell>{result.nodeName || `#${result.nodeId}`}</Table.Cell>
                <Table.Cell>{result.nodeAddr || '-'}</Table.Cell>
                <Table.Cell>
                  <Badge variant={result.isOk ? 'success' : 'error'}>{result.isOk ? '正常' : '异常'}</Badge>
                </Table.Cell>
                <Table.Cell>{result.error || '-'}</Table.Cell>
                <Table.Cell>{result.costMs !== undefined ? `${result.costMs.toFixed(1)} ms` : '-'}</Table.Cell>
              </Table.Row>
            ))}
          </Table.Body>
        </Table>
      )}
    </div>
  )
}

function WrappedConfigSection({
  clusterId,
  section,
  title,
  fields,
  configKey = 'config',
}: {
  clusterId: string
  section: string
  title: string
  fields: import('@/components/ConfigForm').ConfigField[]
  configKey?: string
}) {
  return (
    <GenericConfigSection
      title={title}
      hideTitle
      getUrl={`/clusters/${clusterId}/settings/${section}`}
      putUrl={`/clusters/${clusterId}/settings/${section}`}
      fields={fields}
      loadConfig={(data) => parseObject(data[configKey])}
      buildBody={(config) => ({ [configKey]: config })}
    />
  )
}

function SectionTitle({ title }: { title: string }) {
  return (
    <Text variant="heading" size="lg" as="h2">
      {title}
    </Text>
  )
}

function ClusterMetricsSection({ clusterId }: { clusterId: string }) {
  const [items, setItems] = useState<{ id: number; name: string; code: string; isPublic?: boolean }[]>([])
  const [allItems, setAllItems] = useState<{ id: number; name: string }[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [open, setOpen] = useState(false)
  const [metricId, setMetricId] = useState('0')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [current, all] = await Promise.all([
        api.get<JsonObject>(`/clusters/${clusterId}/settings/metrics`),
        api.get<PagedResult<{ id: number; name: string }>>('/servers/metrics', { page: 1, size: 200 }),
      ])
      setItems(Array.isArray(current.items) ? (current.items as { id: number; name: string; code: string }[]) : [])
      setAllItems(all.items)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载指标失败')
    } finally {
      setLoading(false)
    }
  }, [clusterId])
  useEffect(() => {
    void load()
  }, [load])

  async function enable() {
    setSaving(true)
    setError('')
    try {
      await api.post(`/clusters/${clusterId}/settings/metrics/${metricId}`)
      setOpen(false)
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '添加指标失败')
    } finally {
      setSaving(false)
    }
  }
  async function disable(id: number) {
    try {
      await api.delete(`/clusters/${clusterId}/settings/metrics/${id}`)
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '移除指标失败')
    }
  }

  if (loading) return <LoadingState />
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Text variant="secondary" size="xs">
          在这里设置的指标，会自动应用到部署在当前集群上的所有网站上。指标收集和运算通常需要消耗一定量的边缘节点系统资源，所以请谨慎选择。
        </Text>
        <Button variant="primary" size="sm" icon={PlusIcon} onClick={() => setOpen(true)}>
          添加指标
        </Button>
      </div>
      {error && <ErrorBanner message={error} onRetry={load} />}
      {items.length === 0 ? (
        <EmptyState title="暂无统计指标" />
      ) : (
        <Table>
          <Table.Header>
            <Table.Row>
              <Table.Head>名称</Table.Head>
              <Table.Head>代号</Table.Head>
              <Table.Head className="w-20">操作</Table.Head>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {items.map((m) => (
              <Table.Row key={m.id}>
                <Table.Cell>{m.name}</Table.Cell>
                <Table.Cell>{m.code || '-'}</Table.Cell>
                <Table.Cell>
                  <IconActionButton label="移除指标" icon={TrashIcon} onClick={() => void disable(m.id)} />
                </Table.Cell>
              </Table.Row>
            ))}
          </Table.Body>
        </Table>
      )}
      <FormDialog open={open} onOpenChange={setOpen} title="添加统计指标" loading={saving} onSubmit={enable}>
        <Select
          label="选择指标"
          value={metricId}
          onValueChange={(v) => setMetricId(String(v ?? '0'))}
          items={[
            { value: '0', label: '请选择' },
            ...allItems.map((m) => ({ value: String(m.id), label: m.name })),
          ]}
        />
      </FormDialog>
    </div>
  )
}

function ClusterFirewallActions({ clusterId }: { clusterId: string }) {
  const [items, setItems] = useState<JsonObject[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [name, setName] = useState('')
  const [eventLevel, setEventLevel] = useState('')
  const [type, setType] = useState('')
  const [paramsText, setParamsText] = useState('{}')
  const [deleteId, setDeleteId] = useState<number | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const data = await api.get<{ items?: JsonObject[] }>(`/clusters/${clusterId}/settings/firewallAction`)
      setItems(data.items ?? [])
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载防火墙动作失败')
    } finally {
      setLoading(false)
    }
  }, [clusterId])
  useEffect(() => {
    void load()
  }, [load])

  function openCreate() {
    setEditingId(null)
    setName('')
    setEventLevel('')
    setType('')
    setParamsText('{}')
    setDialogOpen(true)
  }
  function openEdit(item: JsonObject) {
    setEditingId(Number(item.id))
    setName(String(item.name ?? ''))
    setEventLevel(String(item.eventLevel ?? ''))
    setType(String(item.type ?? ''))
    setParamsText(JSON.stringify(item.params ?? {}, null, 2))
    setDialogOpen(true)
  }
  async function save() {
    setSaving(true)
    setError('')
    try {
      const params = JSON.parse(paramsText || '{}') as unknown
      const payload = { id: editingId, name, eventLevel, type, params }
      if (editingId) await api.put(`/clusters/${clusterId}/settings/firewall-actions/${editingId}`, payload)
      else await api.post(`/clusters/${clusterId}/settings/firewall-actions`, payload)
      setDialogOpen(false)
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存失败，请检查 JSON 参数')
    } finally {
      setSaving(false)
    }
  }
  async function remove() {
    if (deleteId === null) return
    setSaving(true)
    try {
      await api.delete(`/clusters/${clusterId}/settings/firewall-actions/${deleteId}`)
      setDeleteId(null)
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '删除失败')
    } finally {
      setSaving(false)
    }
  }
  if (loading) return <LoadingState />
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Text variant="secondary" size="xs">可以设置WAF中的规则集和IP名单中的IP级别，从而在匹配时触发对应的动作。</Text>
        <Button variant="primary" size="sm" icon={PlusIcon} onClick={openCreate}>
          添加动作
        </Button>
      </div>
      {error && <ErrorBanner message={error} onRetry={load} />}
      {items.length === 0 ? (
        <EmptyState title="暂无自定义防火墙动作" />
      ) : (
        <Table>
          <Table.Header>
            <Table.Row>
              <Table.Head>名称</Table.Head>
              <Table.Head>事件级别</Table.Head>
              <Table.Head>类型</Table.Head>
              <Table.Head className="w-24">操作</Table.Head>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {items.map((item) => (
              <Table.Row key={String(item.id)}>
                <Table.Cell>{String(item.name ?? '')}</Table.Cell>
                <Table.Cell>
                  <Badge variant="secondary">{String(item.eventLevel || '-')}</Badge>
                </Table.Cell>
                <Table.Cell>{String(item.type || '-')}</Table.Cell>
                <Table.Cell>
                  <div className="flex gap-1">
                    <IconActionButton label="修改动作" icon={PencilSimpleIcon} onClick={() => openEdit(item)} />
                    <IconActionButton label="删除动作" icon={TrashIcon} onClick={() => setDeleteId(Number(item.id))} />
                  </div>
                </Table.Cell>
              </Table.Row>
            ))}
          </Table.Body>
        </Table>
      )}
      <FormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        title={editingId ? '修改防火墙动作' : '添加防火墙动作'}
        loading={saving}
        onSubmit={save}
      >
        <Input label="动作名称 *" value={name} onChange={(e) => setName(e.target.value)} />
        <div className="flex flex-col gap-1">
          <Input label="事件级别" placeholder="例如：critical" value={eventLevel} onChange={(e) => setEventLevel(e.target.value)} />
          <Text variant="secondary" size="xs">可选级别：debug（仅作为调试用途）、notice（需要通知的事件）、warning（需要警告的事件）、error（发生系统错误的事件）、critical（性质较为严重的事件）、fatal（对系统有重大影响的事件）。</Text>
        </div>
        <div className="flex flex-col gap-1">
          <Input label="动作类型" placeholder="例如：block" value={type} onChange={(e) => setType(e.target.value)} />
          <Text variant="secondary" size="xs">
            {type === 'ipset'
              ? '使用特定的ipset管理IP，可以结合iptables和firewalld等工具一起工作。参数中可配置是否尝试自动创建包含有此IPSet的IPTables规则、是否尝试自动创建包含有此IPSet的Firewalld规则。'
              : type === 'firewalld'
                ? '使用Firewalld管理IP，非持久保存，reload之后重置规则。'
                : type === 'iptables'
                  ? '使用IPTables管理IP，不支持超时时间设定，非持久保存，reload之后重置规则。'
                  : type === 'script'
                    ? '使用自定义的脚本执行IP操作。脚本路径为可执行脚本文件的完整路径。'
                    : type === 'httpAPI'
                      ? '使用自定义的HTTP API执行IP操作。API URL为完整的API地址。'
                      : type === 'html'
                        ? '显示一段自定义的HTML网页内容。'
                        : '使用对应的动作类型处理命中规则的请求。'}
          </Text>
        </div>
        <Textarea label="参数 JSON" rows={5} value={paramsText} onChange={(e) => setParamsText(e.target.value)} />
      </FormDialog>
      <ConfirmDialog
        open={deleteId !== null}
        onOpenChange={(open) => !open && setDeleteId(null)}
        title="删除防火墙动作"
        description="确定要删除该动作吗？"
        confirmText="删除"
        loading={saving}
        onConfirm={remove}
      />
    </div>
  )
}

interface DNSRecordItem {
  nodeId: number
  nodeName: string
  ipAddr: string
  routeCode: string
  routeName: string
  isResolved: boolean
  isInstalled: boolean
  isBackup: boolean
  isOffline: boolean
}

function ClusterDNSRecordsSection({ clusterId }: { clusterId: string }) {
  const [records, setRecords] = useState<DNSRecordItem[]>([])
  const [servers, setServers] = useState<{ id: number; name: string; dnsName: string; isResolved: boolean }[]>([])
  const [issues, setIssues] = useState<{ target: string; targetId: number; type: string; description: string }[]>([])
  const [tasks, setTasks] = useState<{ id: number; type: string; isDone: boolean; isOk: boolean; error: string; nodeName?: string; serverName?: string }[]>([])
  const [info, setInfo] = useState<{ dnsName?: string; domainName?: string; providerName?: string; domainId?: number; dnsHasChanges?: boolean }>({})
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [nodeEdit, setNodeEdit] = useState<{
    nodeId: number
    nodeName: string
    ipAddr: string
    nodeIPAddressId: number
    dnsDomainId: number
    routes: string[]
    routesAll: { code: string; name: string }[]
  } | null>(null)
  const [serverEdit, setServerEdit] = useState<{ id: number; name: string; dnsName: string } | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const data = await api.get<JsonObject>(`/clusters/${clusterId}/settings/dnsRecords`)
      setInfo({
        dnsName: String(data.dnsName ?? ''),
        domainName: String(data.domainName ?? ''),
        providerName: String(data.providerName ?? ''),
        domainId: Number(data.domainId) || 0,
        dnsHasChanges: Boolean(data.dnsHasChanges),
      })
      setRecords(Array.isArray(data.records) ? (data.records as DNSRecordItem[]) : [])
      setServers(Array.isArray(data.servers) ? (data.servers as { id: number; name: string; dnsName: string; isResolved: boolean }[]) : [])
      setIssues(Array.isArray(data.issues) ? (data.issues as { target: string; targetId: number; type: string; description: string }[]) : [])
      setTasks(
        Array.isArray(data.tasks)
          ? (data.tasks as { id: number; type: string; isDone: boolean; isOk: boolean; error: string; nodeName?: string; serverName?: string }[])
          : [],
      )
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载解析记录失败')
    } finally {
      setLoading(false)
    }
  }, [clusterId])
  useEffect(() => {
    void load()
  }, [load])

  async function syncDNS() {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.post(`/dns/clusters/${clusterId}/sync`)
      setNotice('DNS解析同步已触发')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '同步失败')
    } finally {
      setSaving(false)
    }
  }
  async function openNodeEdit(nodeId: number, nodeName: string) {
    setError('')
    try {
      const data = await api.get<{
        ipAddr: string
        nodeIPAddressId?: number
        dnsDomainId?: number
        routes?: string[]
        routesAll?: { code: string; name: string }[]
      }>(`/dns/issues/node-dns/${nodeId}`)
      setNodeEdit({
        nodeId,
        nodeName,
        ipAddr: data.ipAddr || '',
        nodeIPAddressId: data.nodeIPAddressId || 0,
        dnsDomainId: data.dnsDomainId || 0,
        routes: data.routes || [],
        routesAll: data.routesAll || [],
      })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载节点解析失败')
    }
  }
  async function saveNodeEdit() {
    if (!nodeEdit) return
    setSaving(true)
    setError('')
    try {
      await api.put('/dns/issues/node-dns', {
        nodeId: nodeEdit.nodeId,
        ipAddr: nodeEdit.ipAddr,
        nodeIPAddressId: nodeEdit.nodeIPAddressId,
        dnsDomainId: nodeEdit.dnsDomainId,
        routes: nodeEdit.routes,
      })
      setNodeEdit(null)
      setNotice('节点解析记录已更新')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }
  async function saveServerEdit() {
    if (!serverEdit) return
    setSaving(true)
    setError('')
    try {
      await api.put(`/servers/${serverEdit.id}/settings/dns`, { dnsName: serverEdit.dnsName, supportCNAME: true })
      setServerEdit(null)
      setNotice('网站解析记录已更新')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }
  async function fixIssue(issue: { targetId: number; target: string; type: string }) {
    if (issue.type === 'node') {
      await openNodeEdit(issue.targetId, issue.target)
      return
    }
    if (!info.domainId) {
      setError('请先配置主域名')
      return
    }
    setSaving(true)
    setError('')
    try {
      const res = await api.post<{ ok: boolean; shouldFix?: boolean; error?: string }>('/dns/issues/sync-domain', {
        domainId: info.domainId,
      })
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
  async function deleteTask(taskId: number) {
    setSaving(true)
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

  if (loading) return <LoadingState />
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-x-6 gap-y-2">
          <Text variant="secondary" size="sm">
            DNS子域名：{info.dnsName || '-'}
          </Text>
          <Text variant="secondary" size="sm">
            主域名：{info.domainName || '-'}
          </Text>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" size="sm" loading={saving} onClick={() => void syncDNS()}>
            同步解析
          </Button>
          <Button variant="secondary" size="sm" onClick={() => void load()}>
            刷新
          </Button>
        </div>
      </div>
      {error && <ErrorBanner message={error} onRetry={load} />}
      {notice && <SuccessBanner message={notice} />}
      <div className="flex flex-wrap gap-x-6 gap-y-2">
        <Text variant="secondary" size="sm">
          服务商：{info.providerName || '-'}
        </Text>
        {info.dnsHasChanges && <Badge variant="beta">解析记录有变化，需要同步</Badge>}
      </div>
      <section className="flex flex-col gap-3">
        <Text variant="heading" as="h3">
          节点解析记录
        </Text>
        {records.length === 0 ? (
          <EmptyState title="暂无节点解析记录" />
        ) : (
          <Table>
            <Table.Header>
              <Table.Row>
                <Table.Head>节点</Table.Head>
                <Table.Head>IP地址</Table.Head>
                <Table.Head>线路</Table.Head>
                <Table.Head>安装状态</Table.Head>
                <Table.Head>解析状态</Table.Head>
                <Table.Head className="w-28">操作</Table.Head>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {records.map((record, index) => (
                <Table.Row key={`${record.nodeId}-${record.routeCode}-${index}`}>
                  <Table.Cell>
                    {record.nodeName}
                    {record.isBackup && <Badge variant="secondary" className="ml-1">备用</Badge>}
                    {record.isOffline && <Badge variant="secondary" className="ml-1">下线</Badge>}
                  </Table.Cell>
                  <Table.Cell>{record.ipAddr || '-'}</Table.Cell>
                  <Table.Cell>{record.routeName || record.routeCode || '默认'}</Table.Cell>
                  <Table.Cell>
                    <Badge variant={record.isInstalled ? 'success' : 'secondary'}>
                      {record.isInstalled ? '已安装' : '未安装'}
                    </Badge>
                  </Table.Cell>
                  <Table.Cell>
                    <Badge variant={record.isResolved ? 'success' : 'secondary'}>
                      {record.isResolved ? '已解析' : '未解析'}
                    </Badge>
                  </Table.Cell>
                  <Table.Cell>
                    <Button variant="ghost" size="sm" onClick={() => void openNodeEdit(record.nodeId, record.nodeName)}>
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
        {servers.length === 0 ? (
          <EmptyState title="暂无网站解析记录" />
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
                <Table.Row key={server.id}>
                  <Table.Cell>{server.name}</Table.Cell>
                  <Table.Cell>{server.dnsName || '-'}</Table.Cell>
                  <Table.Cell>
                    <Badge variant={server.isResolved ? 'success' : 'secondary'}>
                      {server.isResolved ? '已解析' : '未解析'}
                    </Badge>
                  </Table.Cell>
                  <Table.Cell>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setServerEdit({ id: server.id, name: server.name, dnsName: server.dnsName })}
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
      <section className="flex flex-col gap-3 border-t border-kumo-line pt-5">
        <Text variant="heading" as="h3">
          需要修复的问题
        </Text>
        {issues.length === 0 ? (
          <Text variant="secondary" size="sm">暂无问题</Text>
        ) : (
          <Table>
            <Table.Header>
              <Table.Row>
                <Table.Head>对象</Table.Head>
                <Table.Head>描述</Table.Head>
                <Table.Head className="w-24">操作</Table.Head>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {issues.map((issue, index) => (
                <Table.Row key={index}>
                  <Table.Cell>{issue.target}</Table.Cell>
                  <Table.Cell>{issue.description}</Table.Cell>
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
          <Text variant="secondary" size="sm">暂无任务</Text>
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
                <Table.Row key={task.id}>
                  <Table.Cell>{task.type}</Table.Cell>
                  <Table.Cell>{[task.nodeName, task.serverName].filter(Boolean).join(' / ') || '-'}</Table.Cell>
                  <Table.Cell>{task.isDone ? (task.isOk ? '完成' : task.error || '失败') : '同步中'}</Table.Cell>
                  <Table.Cell>{task.id}</Table.Cell>
                  <Table.Cell>
                    <Button variant="ghost" size="sm" onClick={() => void deleteTask(task.id)}>
                      删除
                    </Button>
                  </Table.Cell>
                </Table.Row>
              ))}
            </Table.Body>
          </Table>
        )}
      </section>

      <FormDialog
        open={nodeEdit !== null}
        onOpenChange={(open) => !open && setNodeEdit(null)}
        title={nodeEdit ? `修改节点解析 - ${nodeEdit.nodeName}` : '修改节点解析'}
        loading={saving}
        onSubmit={saveNodeEdit}
      >
        {nodeEdit && (
          <>
            <div className="flex flex-col gap-1">
              <Input label="解析 IP" value={nodeEdit.ipAddr} onChange={(e) => setNodeEdit({ ...nodeEdit, ipAddr: e.target.value })} />
              <Text variant="secondary" size="xs">用于域名解析的节点IP地址。</Text>
            </div>
            <div className="flex flex-col gap-1">
              <Input
                label="DNS域名 ID"
                type="number"
                value={String(nodeEdit.dnsDomainId)}
                onChange={(e) => setNodeEdit({ ...nodeEdit, dnsDomainId: Number(e.target.value) || 0 })}
              />
              <Text variant="secondary" size="xs">由当前节点所属集群设置。</Text>
            </div>
            <div className="flex flex-col gap-1">
              <Input
                label="解析线路（逗号分隔）"
                value={nodeEdit.routes.join(', ')}
                onChange={(e) =>
                  setNodeEdit({
                    ...nodeEdit,
                    routes: e.target.value
                      .split(/[\s,]+/)
                      .map((s) => s.trim())
                      .filter(Boolean),
                  })
                }
              />
              <Text variant="secondary" size="xs">当前节点IP对应的线路。</Text>
            </div>
            {nodeEdit.routesAll.length > 0 && (
              <Text variant="secondary" size="xs">
                可用线路：{nodeEdit.routesAll.map((r) => `${r.name}(${r.code})`).join('、')}
              </Text>
            )}
          </>
        )}
      </FormDialog>
      <FormDialog
        open={serverEdit !== null}
        onOpenChange={(open) => !open && setServerEdit(null)}
        title={serverEdit ? `修改网站解析 - ${serverEdit.name}` : '修改网站解析'}
        loading={saving}
        onSubmit={saveServerEdit}
      >
        {serverEdit && (
          <Input label="DNS子域名" value={serverEdit.dnsName} onChange={(e) => setServerEdit({ ...serverEdit, dnsName: e.target.value })} />
        )}
      </FormDialog>
    </div>
  )
}

function ClusterCheckStatusSection({
  clusterId,
  kind,
}: {
  clusterId: string
  kind: 'ddosProtectionStatus' | 'serviceStatus'
}) {
  const [results, setResults] = useState<{ nodeId: number; nodeName: string; isOk: boolean; message: string; isPrior?: boolean }[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function run() {
    setLoading(true)
    setError('')
    try {
      const data = await api.post<{ results?: { nodeId: number; nodeName: string; isOk: boolean; message: string; isPrior?: boolean }[] }>(
        `/clusters/${clusterId}/settings/${kind}`,
      )
      setResults(data.results ?? [])
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '检查失败')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex flex-col gap-5">
      {error && <ErrorBanner message={error} />}
      <div>
        <Button variant="primary" loading={loading} onClick={() => void run()}>
          开始检查
        </Button>
      </div>
      {results.length > 0 && (
        <Table>
          <Table.Header>
            <Table.Row>
              <Table.Head>节点</Table.Head>
              <Table.Head>状态</Table.Head>
              {kind === 'ddosProtectionStatus' && <Table.Head>优先</Table.Head>}
              <Table.Head>结果</Table.Head>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {results.map((result) => (
              <Table.Row key={result.nodeId}>
                <Table.Cell>{result.nodeName}</Table.Cell>
                <Table.Cell>
                  <Badge variant={result.isOk ? 'success' : 'error'}>{result.isOk ? '正常' : '异常'}</Badge>
                </Table.Cell>
                {kind === 'ddosProtectionStatus' && (
                  <Table.Cell>
                    <Badge variant={result.isPrior ? 'primary' : 'secondary'}>{result.isPrior ? '是' : '否'}</Badge>
                  </Table.Cell>
                )}
                <Table.Cell>{result.message || '-'}</Table.Cell>
              </Table.Row>
            ))}
          </Table.Body>
        </Table>
      )}
    </div>
  )
}

function ClusterDeleteSection({ clusterId, name }: { clusterId: string; name: string }) {
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  async function remove() {
    setSaving(true)
    setError('')
    try {
      await api.delete(`/clusters/${clusterId}`)
      navigate('/clusters', { replace: true })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '删除集群失败')
    } finally {
      setSaving(false)
    }
  }
  return (
    <div className="flex flex-col gap-5">
      {error && <ErrorBanner message={error} />}
      <Text variant="secondary" size="sm">
        删除后集群内节点配置也将失效，此操作不可恢复
      </Text>
      <div>
        <Button variant="destructive" onClick={() => setOpen(true)}>
          删除集群「{name}」
        </Button>
      </div>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title="删除集群"
        description={`确定要删除集群「${name}」吗？`}
        confirmText="删除"
        loading={saving}
        onConfirm={remove}
      />
    </div>
  )
}

function ClusterBasicSection({ clusterId }: { clusterId: string }) {
  const [cluster, setCluster] = useState<ClusterDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [name, setName] = useState('')
  const [installDir, setInstallDir] = useState('')
  const [sshPort, setSshPort] = useState('22')
  const [timeZone, setTimeZone] = useState('Asia/Shanghai')
  const [nodeMaxThreads, setNodeMaxThreads] = useState('0')
  const [maxConcurrentReads, setMaxConcurrentReads] = useState('0')
  const [maxConcurrentWrites, setMaxConcurrentWrites] = useState('0')
  const [clockAutoSync, setClockAutoSync] = useState(false)
  const [clockServer, setClockServer] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const data = await api.get<ClusterDetail>(`/clusters/${clusterId}`)
      setCluster(data)
      setName(data.name)
      setInstallDir(data.installDir || '')
      setSshPort(String(data.sshParams?.port || 22))
      setTimeZone(data.timeZone || 'Asia/Shanghai')
      setNodeMaxThreads(String(data.nodeMaxThreads ?? 0))
      setMaxConcurrentReads(String(data.maxConcurrentReads ?? 0))
      setMaxConcurrentWrites(String(data.maxConcurrentWrites ?? 0))
      setClockAutoSync(Boolean(data.clock?.autoSync))
      setClockServer(data.clock?.server || '')
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载集群信息失败')
    } finally {
      setLoading(false)
    }
  }, [clusterId])
  useEffect(() => {
    void load()
  }, [load])

  async function save() {
    if (!cluster) return
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.put(`/clusters/${clusterId}`, {
        name,
        installDir,
        grantId: cluster.grantId,
        sshPort: Number(sshPort) || 22,
        timeZone,
        nodeMaxThreads: Number(nodeMaxThreads) || 0,
        maxConcurrentReads: Number(maxConcurrentReads) || 0,
        maxConcurrentWrites: Number(maxConcurrentWrites) || 0,
        autoOpenPorts: cluster.autoOpenPorts,
        autoRemoteStart: cluster.autoRemoteStart,
        autoInstallNftables: cluster.autoInstallNftables,
        autoEnableBBR: cluster.autoEnableBBR,
        autoSystemTuning: cluster.autoSystemTuning,
        autoTrimDisks: cluster.autoTrimDisks,
        clockAutoSync,
        clockServer,
      })
      setNotice('保存成功')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }

  if (loading && !cluster) return <LoadingState />
  return (
    <div className="flex flex-col gap-5">
      {error && <ErrorBanner message={error} onRetry={load} />}
      {notice && <SuccessBanner message={notice} />}
      {cluster && (
        <div className="flex max-w-xl flex-col gap-4">
          <Input label="集群名称 *" value={name} onChange={(e) => setName(e.target.value)} />
          <div className="flex flex-col gap-1">
            <Input label="节点安装目录" value={installDir} onChange={(e) => setInstallDir(e.target.value)} />
            <Text variant="secondary" size="xs">当节点没有单独设置安装目录时，默认使用此设置。如果集群和节点都没有设置安装目录，则使用 $登录用户HOME路径/edge-node 目录。</Text>
          </div>
          <div className="flex flex-col gap-1">
            <Input label="默认SSH端口" type="number" value={sshPort} onChange={(e) => setSshPort(e.target.value)} />
            <Text variant="secondary" size="xs">节点默认SSH登录端口。</Text>
          </div>
          <div className="flex flex-col gap-1">
            <Input label="时区" value={timeZone} onChange={(e) => setTimeZone(e.target.value)} />
            <Text variant="secondary" size="xs">节点记录日志使用的时区。</Text>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="flex flex-col gap-1">
              <Input label="单节点最大线程数" type="number" value={nodeMaxThreads} onChange={(e) => setNodeMaxThreads(e.target.value)} />
              <Text variant="secondary" size="xs">取值在1000和100000之间；如果为0，则默认为20000。</Text>
            </div>
            <div className="flex flex-col gap-1">
              <Input label="节点I/O最大读并发数" type="number" value={maxConcurrentReads} onChange={(e) => setMaxConcurrentReads(e.target.value)} />
              <Text variant="secondary" size="xs">0表示根据系统资源自动计算；通常不需要修改，请在专业人士指导下操作。</Text>
            </div>
            <div className="flex flex-col gap-1">
              <Input label="节点I/O最大写并发数" type="number" value={maxConcurrentWrites} onChange={(e) => setMaxConcurrentWrites(e.target.value)} />
              <Text variant="secondary" size="xs">0表示根据系统资源自动计算；通常不需要修改，请在专业人士指导下操作。</Text>
            </div>
          </div>
          <div className="flex flex-col gap-1">
            <Switch label="自动同步节点时钟" checked={clockAutoSync} onCheckedChange={setClockAutoSync} />
            <Text variant="secondary" size="xs">选中后，表示在Linux系统中自动安装 chrony 并配置定期自动同步，时区使用当前集群的时区。</Text>
          </div>
          {clockAutoSync && (
            <div className="flex flex-col gap-1">
              <Input label="NTP时钟服务器" placeholder="pool.ntp.org" value={clockServer} onChange={(e) => setClockServer(e.target.value)} />
              <Text variant="secondary" size="xs">可选项。默认使用 pool.ntp.org。</Text>
            </div>
          )}
          <div>
            <Button variant="primary" loading={saving} onClick={save}>
              保存基础设置
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}

function ClusterDNSSection({ clusterId }: { clusterId: string }) {
  const [payload, setPayload] = useState<JsonObject>({})
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      setPayload(await api.get<JsonObject>(`/clusters/${clusterId}/settings/dns`))
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载 DNS 配置失败')
    } finally {
      setLoading(false)
    }
  }, [clusterId])
  useEffect(() => {
    void load()
  }, [load])
  const domains = Array.isArray(payload.domains) ? (payload.domains as { id: number; name: string; providerName?: string }[]) : []
  async function save() {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.put(`/clusters/${clusterId}/settings/dns`, {
        dnsName: payload.dnsName,
        domainId: payload.domainId,
        nodesAutoSync: payload.nodesAutoSync,
        serversAutoSync: payload.serversAutoSync,
        cnameRecords: payload.cnameRecords ?? [],
        ttl: payload.ttl,
        generateServerCNAME: payload.generateServerCNAME,
        cnameAsDomain: payload.cnameAsDomain,
        includingLnNodes: payload.includingLnNodes,
      })
      setNotice('保存成功')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }
  if (loading) return <LoadingState />
  return (
    <div className="flex flex-col gap-5">
      {error && <ErrorBanner message={error} onRetry={load} />}
      {notice && <SuccessBanner message={notice} />}
      <div className="flex max-w-xl flex-col gap-4">
        <div className="flex flex-col gap-1">
          <Select
            label="选择主域名"
            value={String(payload.domainId ?? 0)}
            onValueChange={(v) => setPayload({ ...payload, domainId: Number(v) || 0 })}
            items={[{ value: '0', label: '不使用主域名' }, ...domains.map((d) => ({ value: String(d.id), label: d.providerName ? `${d.name} (${d.providerName})` : d.name }))]}
          />
          <Text variant="secondary" size="xs">用于生成集群节点和网站的CNAME和DNS解析记录，修改后将自动删除旧域名中的相关记录。不使用主域名时，表示确认当前集群不使用主域名；否则必须选择一个主域名。</Text>
        </div>
        <div className="flex flex-col gap-1">
          <div className="flex items-end gap-2">
            <Input
              label="DNS子域名 *"
              className="flex-1"
              value={String(payload.dnsName ?? '')}
              onChange={(e) => setPayload({ ...payload, dnsName: e.target.value })}
            />
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                const bytes = new Uint8Array(4)
                window.crypto.getRandomValues(bytes)
                const suffix = Array.from(bytes)
                  .map((b) => b.toString(16).padStart(2, '0'))
                  .join('')
                setPayload({ ...payload, dnsName: `cluster${suffix}` })
              }}
            >
              随机生成
            </Button>
          </div>
          <Text variant="secondary" size="xs">当前集群的子域名，和主域名一起组成集群节点的子域名，修改后将自动删除旧域名中的相关记录。</Text>
        </div>
        <div className="flex flex-col gap-1">
          <Textarea
            label="自动设置CNAME记录（每行一个）"
            rows={3}
            value={Array.isArray(payload.cnameRecords) ? (payload.cnameRecords as string[]).join('\n') : ''}
            onChange={(e) =>
              setPayload({
                ...payload,
                cnameRecords: e.target.value
                  .split('\n')
                  .map((s) => s.trim())
                  .filter(Boolean),
              })
            }
          />
          <Text variant="secondary" size="xs">除集群已创建的网站之外，自动解析到集群的CNAME记录，比如 www。</Text>
        </div>
        <div className="flex flex-col gap-1">
          <Switch label="为每个网站生成CNAME" checked={Boolean(payload.generateServerCNAME)} onCheckedChange={(v) => setPayload({ ...payload, generateServerCNAME: v })} />
          <Text variant="secondary" size="xs">
            {(() => {
              const domain = domains.find((d) => String(d.id) === String(payload.domainId ?? ''))?.name || '主域名'
              const dnsName = String(payload.dnsName ?? '')
              const fixed = dnsName ? `${dnsName}.${domain === '主域名' ? '主域名' : domain}` : '当前集群的DNS子域名'
              return `选中后，表示自动为每个网站生成一个不同的CNAME(比如015ea810.${domain === '主域名' ? 'example.com' : domain});如果不选中，表示每个网站都使用当前集群的DNS子域名作为固定的CNAME(即${fixed})。`
            })()}
          </Text>
        </div>
        <div className="flex flex-col gap-1">
          <Switch label="允许通过CNAME访问网站" checked={Boolean(payload.cnameAsDomain)} onCheckedChange={(v) => setPayload({ ...payload, cnameAsDomain: v })} />
          <Text variant="secondary" size="xs">选中后，表示允许使用CNAME直接访问网站；如果取消选中，则表示CNAME只作为DNS解析记录使用。</Text>
        </div>
        <div className="flex flex-col gap-1">
          <Switch label="包含Ln节点" checked={Boolean(payload.includingLnNodes)} onCheckedChange={(v) => setPayload({ ...payload, includingLnNodes: v })} />
          <Text variant="secondary" size="xs">选中后，表示域名解析中包含L2及以上级别节点，也就意味着用户请求可能会被分配到这些节点。</Text>
        </div>
        <Switch label="同步节点DNS状态" checked={Boolean(payload.nodesAutoSync)} onCheckedChange={(v) => setPayload({ ...payload, nodesAutoSync: v })} />
        <Switch label="同步网站DNS状态" checked={Boolean(payload.serversAutoSync)} onCheckedChange={(v) => setPayload({ ...payload, serversAutoSync: v })} />
        <div className="flex flex-col gap-1">
          <Input label="解析记录TTL（秒）" type="number" value={String(payload.ttl ?? 0)} onChange={(e) => setPayload({ ...payload, ttl: Number(e.target.value) || 0 })} />
          <Text variant="secondary" size="xs">每个DNS服务商或者账号的TTL限制各有不同，请注意取值范围；修改后，只对新的解析记录生效。0表示使用默认。</Text>
        </div>
        <div>
          <Button variant="primary" loading={saving} onClick={save}>
            保存
          </Button>
        </div>
      </div>
    </div>
  )
}

function ClusterPolicySelectSection({
  clusterId,
  section,
  title,
  description,
  field,
  listUrl,
  listItemsKey,
}: {
  clusterId: string
  section: 'cache' | 'waf'
  title: string
  description?: string
  field: string
  listUrl: string
  listItemsKey: string
}) {
  const [current, setCurrent] = useState('0')
  const [items, setItems] = useState<{ id: number; name: string }[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [cfg, list] = await Promise.all([
        api.get<JsonObject>(`/clusters/${clusterId}/settings/${section}`),
        api.get<PagedResult<{ id: number; name: string }>>(listUrl, { page: 1, size: 200 }),
      ])
      setCurrent(String(cfg[field] ?? 0))
      const raw = (list as unknown as JsonObject)[listItemsKey]
      setItems(Array.isArray(raw) ? (raw as { id: number; name: string }[]) : list.items)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载配置失败')
    } finally {
      setLoading(false)
    }
  }, [clusterId, section, listUrl, field, listItemsKey])
  useEffect(() => {
    void load()
  }, [load])
  async function save() {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.put(`/clusters/${clusterId}/settings/${section}`, { [field]: Number(current) || 0 })
      setNotice('保存成功')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }
  if (loading) return <LoadingState />
  return (
    <div className="flex flex-col gap-5">
      {description && <Text variant="secondary" size="sm">{description}</Text>}
      {error && <ErrorBanner message={error} onRetry={load} />}
      {notice && <SuccessBanner message={notice} />}
      <div className="flex max-w-xl flex-col gap-4">
        <Select
          label={title}
          value={current}
          onValueChange={(v) => setCurrent(String(v ?? '0'))}
          items={[{ value: '0', label: '请选择' }, ...items.map((item) => ({ value: String(item.id), label: item.name }))]}
        />
        <div>
          <Button variant="primary" loading={saving} onClick={save}>
            保存
          </Button>
        </div>
      </div>
    </div>
  )
}

export function ClusterSettingsPage() {
  const { clusterId = '', section = 'basic' } = useParams()
  const navigate = useNavigate()
  const [clusterName, setClusterName] = useState(`集群 #${clusterId}`)

  useEffect(() => {
    api
      .get<{ name?: string }>(`/clusters/${clusterId}`)
      .then((data) => {
        if (data.name) setClusterName(data.name)
      })
      .catch(() => {})
  }, [clusterId])

  const base = `/clusters/${clusterId}/settings`

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <PageHeader
        back={
          <Button variant="ghost" size="sm" icon={ArrowLeftIcon} onClick={() => navigate(`/clusters/${clusterId}`)}>
            返回集群
          </Button>
        }
        title={clusterName}
        description="集群设置"
      />
      <div className="overflow-x-auto">
        <Tabs
          className="w-fit max-w-none"
          variant="underline"
          value={section}
          onValueChange={(value) => navigate(`${base}/${value}`)}
          tabs={CLUSTER_TABS}
        />
      </div>
      {section === 'basic' && <ClusterBasicSection clusterId={clusterId} />}
      {section === 'dns' && <ClusterDNSSection clusterId={clusterId} />}
      {section === 'dnsRecords' && <ClusterDNSRecordsSection clusterId={clusterId} />}
      {section === 'health' && <HealthSection clusterId={clusterId} />}
      {section === 'globalServerConfig' && (
        <WrappedConfigSection
          clusterId={clusterId}
          section="globalServerConfig"
          title="网站设置"
          fields={[
            { path: 'httpAll.matchDomainStrictly', label: '禁止未绑定域名访问', type: 'switch', description: '选中后，表示禁止未在网站绑定的域名和IP访问。' },
            { path: 'httpAll.allowNodeIP', label: '允许使用节点IP访问', type: 'switch', description: '选中后，表示允许直接使用节点IP访问网站。' },
            { path: 'httpAll.defaultDomain', label: '默认域名', description: '例外域名或使用节点IP访问时使用的默认域名；如果指定的域名在集群里已经绑定到某个网站，则相当于直接访问该网站。' },
            { path: 'httpAll.domainAudit', label: '域名变更时需要审核', type: 'number', description: '选中后，用户在创建和修改域名时需要管理员审核通过才能生效。' },
            { path: 'httpAccessLog.isOn', label: '允许记录访问日志', type: 'switch', description: '选中后，表示允许当前集群下的网站记录访问日志，否则当前集群下的所有网站都不会记录访问日志。' },
            { path: 'httpAccessLog.enableRequestHeaders', label: '记录请求报头', type: 'switch', description: '选中后，表示在访问日志中记录请求报头。' },
            { path: 'httpAccessLog.enableResponseHeaders', label: '记录响应报头', type: 'switch', description: '选中后，表示在访问日志中记录响应报头。' },
            { path: 'httpAccessLog.enableCookies', label: '记录Cookie', type: 'switch', description: '选中后，表示访问日志中记录Cookie内容。' },
            { path: 'httpAccessLog.enableClientIP', label: '记录客户端IP', type: 'switch' },
            { path: 'log.recordServerError', label: '记录网站错误日志', type: 'switch', description: '在节点运行日志中记录网站相关错误详细信息，比如无法连接源站等，建议仅用于调试。' },
            { path: 'log.maxDays', label: '日志保留天数', type: 'number' },
            { path: 'performance.debug', label: '调试模式', type: 'switch', description: '开启调试模式后，将在某些信息中包含调试信息。' },
            { path: 'performance.maxConnections', label: '最大并发连接数', type: 'number' },
            { path: 'performance.maxConcurrentReads', label: '最大并发读', type: 'number' },
            { path: 'performance.maxConcurrentWrites', label: '最大并发写', type: 'number' },
            { path: 'performance.maxIdleConnections', label: '最大空闲连接数', type: 'number' },
            { path: 'performance.readTimeout', label: '读取超时', type: 'number' },
            { path: 'performance.idleTimeout', label: '空闲超时', type: 'number' },
            { path: 'lnNodes.enable', label: '启用 Ln 节点', type: 'switch' },
            { path: 'lnNodes.allowIPs', label: 'Ln 节点允许 IP', type: 'stringList' },
          ]}
        />
      )}
      {section === 'cache' && (
        <ClusterPolicySelectSection
          clusterId={clusterId}
          section="cache"
          title="选择缓存策略"
          description="部署在当前集群上的所有网站都会自动使用此策略，只是网站可以自定义是否开启。"
          field="cachePolicyId"
          listUrl="/servers/cache-policies"
          listItemsKey="items"
        />
      )}
      {section === 'waf' && (
        <ClusterPolicySelectSection
          clusterId={clusterId}
          section="waf"
          title="选择WAF策略"
          description="部署在当前集群上的所有网站都会自动使用此策略，只是网站可以自定义是否开启。"
          field="firewallPolicyId"
          listUrl="/servers/waf-policies"
          listItemsKey="items"
        />
      )}
      {section === 'firewallAction' && <ClusterFirewallActions clusterId={clusterId} />}
      {section === 'webp' && (
        <WrappedConfigSection
          clusterId={clusterId}
          section="webp"
          title="WebP策略"
          fields={[
            { path: 'isOn', label: '启用WebP功能', type: 'switch', description: '选中后，表示当前集群下的网站可以使用WebP转换功能。' },
            { path: 'quality', label: '图片质量', type: 'number', description: '取值在0到100之间，0表示自动调节；数值越大生成的图像越清晰，文件尺寸也会越大，同时消耗的系统资源越多（在低配置的边缘节点上建议不超过50%）。' },
            { path: 'requireCache', label: '需要满足缓存条件', type: 'switch', description: '选中后，表示图片URL需要满足缓存条件后才会转换，防止实时转换消耗巨大的系统资源。' },
            { path: 'minLength.count', label: '最小尺寸', type: 'number', description: '不低于此尺寸的图像文件的才会转换。' },
            { path: 'minLength.unit', label: '最小尺寸单位', type: 'select', options: [
              { value: 'kb', label: 'KB' },
              { value: 'mb', label: 'MB' },
            ] },
            { path: 'maxLength.count', label: '最大尺寸', type: 'number', description: '不高于此尺寸的图像文件的才会转换。' },
            { path: 'maxLength.unit', label: '最大尺寸单位', type: 'select', options: [
              { value: 'kb', label: 'KB' },
              { value: 'mb', label: 'MB' },
            ] },
          ]}
        />
      )}
      {section === 'metrics' && <ClusterMetricsSection clusterId={clusterId} />}
      {section === 'ddosProtection' && (
        <WrappedConfigSection
          clusterId={clusterId}
          section="ddosProtection"
          title="DDoS防护"
          fields={[
            { path: 'tcp.isPrior', label: '打开独立配置', type: 'switch', description: '打开后可以覆盖父级或子级配置。' },
            { path: 'tcp.isOn', label: '启用DDoS防护', type: 'switch', description: '功能说明：此功能为试验性质，目前仅能防御简单的DDoS攻击，试验期间建议仅在被攻击时启用，仅支持已安装 nftables v0.9 以上的Linux系统。' },
            { path: 'tcp.maxConnectionsPerIP', label: '单IP最大连接数', type: 'number', description: '单个IP可以连接到节点的TCP最大连接数。如果为0，则默认为1000；最小值为5。' },
            { path: 'tcp.maxConnectionsPerIPPerMinute', label: '单IP每分钟新建连接数', type: 'number', description: '单个IP每分钟可以创建TCP新连接的数量。如果为0，则默认为500；最小值为3。如果没有填写屏蔽时间，则只丢弃数据包。' },
            { path: 'tcp.maxConnections', label: '单节点TCP最大连接数', type: 'number', description: '单个节点可以接受的TCP最大连接数。如果为0，则默认为100000。' },
            { path: 'tcp.maxConnectionsPerMinute', label: '单节点每分钟新建连接数', type: 'number' },
            { path: 'tcp.maxConnectionsPerIPPerSecond', label: '单IP每秒新建连接数', type: 'number', description: '单个IP每秒钟可以创建TCP新连接的数量。如果为0，则默认为300；最小值为3。如果没有填写屏蔽时间，则只丢弃数据包。' },
          ]}
        />
      )}
      {section === 'ddosProtectionStatus' && (
        <ClusterCheckStatusSection clusterId={clusterId} kind="ddosProtectionStatus" />
      )}
      {section === 'service' && (
        <WrappedConfigSection
          clusterId={clusterId}
          section="service"
          title="Systemd服务"
          fields={[{ path: 'isOn', label: '自动加入Systemd服务', type: 'switch', description: '加入后可以利用systemd对节点进程进行管理，并可自动随开机启动。' }]}
        />
      )}
      {section === 'serviceStatus' && (
        <ClusterCheckStatusSection clusterId={clusterId} kind="serviceStatus" />
      )}
      {section === 'delete' && <ClusterDeleteSection clusterId={clusterId} name={clusterName} />}
      {!['basic', 'dns', 'dnsRecords', 'health', 'globalServerConfig', 'cache', 'waf', 'firewallAction', 'webp', 'metrics', 'ddosProtection', 'ddosProtectionStatus', 'service', 'serviceStatus', 'delete'].includes(section) && (
        <div className="flex flex-col gap-3">
          <SectionTitle title="未找到页面" />
          <Button variant="secondary" onClick={() => navigate(base)}>
            返回基础设置
          </Button>
        </div>
      )}
    </div>
  )
}
