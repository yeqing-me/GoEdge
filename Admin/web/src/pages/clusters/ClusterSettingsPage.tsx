import { Badge } from '@cloudflare/kumo/components/badge'
import { Button } from '@cloudflare/kumo/components/button'
import { Input, Textarea } from '@cloudflare/kumo/components/input'
import { Select } from '@cloudflare/kumo/components/select'
import { Switch } from '@cloudflare/kumo/components/switch'
import { Table } from '@cloudflare/kumo/components/table'
import { Text } from '@cloudflare/kumo/components/text'
import { Pencil as PencilSimpleIcon, Plus as PlusIcon, Trash2 as TrashIcon } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ApiError, api, type PagedResult } from '@/api/client'
import { ConfigForm, parseObject } from '@/components/ConfigForm'
import { DetailPageFrame, DetailSidebar, type SideNavGroup } from '@/components/DetailSidebar'
import { GenericConfigSection } from '@/components/GenericConfigSection'
import {
  ConfirmDialog,
  EmptyState,
  ErrorBanner,
  FormDialog,
  IconActionButton,
  LoadingState,
  SuccessBanner,
} from '@/components/common'

type JsonObject = Record<string, unknown>

interface ClusterDetail {
  id: number
  name: string
  installDir: string
  grantId: number
  timeZone: string
  autoOpenPorts: boolean
  autoRemoteStart: boolean
  autoInstallNftables: boolean
  autoEnableBBR: boolean
  autoSystemTuning: boolean
  autoTrimDisks: boolean
  clock: { autoSync: boolean; server: string }
  sshParams: { port: number }
}

const CLUSTER_SECTIONS: SideNavGroup[] = [
  {
    title: '集群设置',
    items: [
      { label: '基础设置', to: 'basic' },
      { label: 'DNS', to: 'dns' },
      { label: '解析记录', to: 'dnsRecords' },
      { label: '健康检查', to: 'health' },
      { label: '全局服务配置', to: 'globalServerConfig' },
      { label: '缓存策略', to: 'cache' },
      { label: 'WAF 策略', to: 'waf' },
      { label: '防火墙动作', to: 'firewallAction' },
      { label: 'WebP', to: 'webp' },
      { label: '统计指标', to: 'metrics' },
      { label: 'DDoS 防护', to: 'ddosProtection' },
      { label: 'DDoS 防护状态', to: 'ddosProtectionStatus' },
      { label: 'Systemd 服务', to: 'service' },
      { label: 'Systemd 服务状态', to: 'serviceStatus' },
    ],
  },
]

function HealthSection({ clusterId }: { clusterId: string }) {
  const [config, setConfig] = useState<JsonObject>({})
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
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
      setNotice('健康检查设置已保存')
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
      const res = await api.post<{ count: number }>(`/clusters/${clusterId}/settings/health/run`)
      setNotice(`已执行健康检查，检查节点数：${res.count}`)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '执行检查失败')
    } finally {
      setSaving(false)
    }
  }
  if (loading) return <LoadingState />
  return (
    <div className="flex flex-col gap-5">
      <SectionTitle title="健康检查" />
      {error && <ErrorBanner message={error} onRetry={load} />}
      {notice && <SuccessBanner message={notice} />}
      <div className="border-t border-kumo-line pt-5">
        <ConfigForm
          value={config}
          onChange={setConfig}
          fields={[
            { path: 'isOn', label: '启用健康检查', type: 'switch' },
            { path: 'url', label: '检查 URL' },
            { path: 'interval', label: '检查间隔（秒）', type: 'number' },
            { path: 'count', label: '失败次数阈值', type: 'number' },
          ]}
        />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" loading={saving} onClick={save}>
          保存设置
        </Button>
        <Button variant="secondary" loading={saving} onClick={run}>
          立即检查
        </Button>
      </div>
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
      <div className="flex items-center justify-between">
        <SectionTitle title="统计指标" />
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
      <div className="flex items-center justify-between">
        <SectionTitle title="防火墙动作" />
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
        <Input label="事件级别" placeholder="例如：critical" value={eventLevel} onChange={(e) => setEventLevel(e.target.value)} />
        <Input label="动作类型" placeholder="例如：block" value={type} onChange={(e) => setType(e.target.value)} />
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
  const [info, setInfo] = useState<{ dnsName?: string; domainName?: string; providerName?: string }>({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const data = await api.get<JsonObject>(`/clusters/${clusterId}/settings/dnsRecords`)
      setInfo({
        dnsName: String(data.dnsName ?? ''),
        domainName: String(data.domainName ?? ''),
        providerName: String(data.providerName ?? ''),
      })
      setRecords(Array.isArray(data.records) ? (data.records as DNSRecordItem[]) : [])
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载解析记录失败')
    } finally {
      setLoading(false)
    }
  }, [clusterId])
  useEffect(() => {
    void load()
  }, [load])

  if (loading) return <LoadingState />
  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-between">
        <SectionTitle title="节点 DNS 解析记录" />
        <Button variant="secondary" size="sm" onClick={() => void load()}>
          刷新
        </Button>
      </div>
      {error && <ErrorBanner message={error} onRetry={load} />}
      <div className="flex flex-wrap gap-x-6 gap-y-2 border-t border-kumo-line pt-5">
        <Text variant="secondary" size="sm">
          DNS 子域名：{info.dnsName || '-'}
        </Text>
        <Text variant="secondary" size="sm">
          主域名：{info.domainName || '-'}
        </Text>
        <Text variant="secondary" size="sm">
          服务商：{info.providerName || '-'}
        </Text>
      </div>
      {records.length === 0 ? (
        <EmptyState title="暂无节点解析记录" />
      ) : (
        <Table>
          <Table.Header>
            <Table.Row>
              <Table.Head>节点</Table.Head>
              <Table.Head>IP 地址</Table.Head>
              <Table.Head>线路</Table.Head>
              <Table.Head>安装状态</Table.Head>
              <Table.Head>解析状态</Table.Head>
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
              </Table.Row>
            ))}
          </Table.Body>
        </Table>
      )}
    </div>
  )
}

function ClusterCheckStatusSection({
  clusterId,
  kind,
  title,
}: {
  clusterId: string
  kind: 'ddosProtectionStatus' | 'serviceStatus'
  title: string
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
      <SectionTitle title={title} />
      {error && <ErrorBanner message={error} />}
      <div className="border-t border-kumo-line pt-5">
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
      <SectionTitle title="删除集群" />
      {error && <ErrorBanner message={error} />}
      <Text variant="secondary" size="sm">
        删除后集群内节点配置也将失效，此操作不可恢复
      </Text>
      <div className="border-t border-kumo-line pt-5">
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
  const navigate = useNavigate()
  const [cluster, setCluster] = useState<ClusterDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [name, setName] = useState('')
  const [installDir, setInstallDir] = useState('')
  const [sshPort, setSshPort] = useState('22')
  const [timeZone, setTimeZone] = useState('Asia/Shanghai')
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
        autoOpenPorts: cluster.autoOpenPorts,
        autoRemoteStart: cluster.autoRemoteStart,
        autoInstallNftables: cluster.autoInstallNftables,
        autoEnableBBR: cluster.autoEnableBBR,
        autoSystemTuning: cluster.autoSystemTuning,
        autoTrimDisks: cluster.autoTrimDisks,
        clockAutoSync,
        clockServer,
      })
      setNotice('集群基础设置已保存')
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
      <div className="flex items-center justify-between">
        <SectionTitle title="集群基础设置" />
        <div className="flex gap-2">
          <Button variant="secondary" size="sm" onClick={() => navigate(`/clusters/${clusterId}`)}>
            返回节点列表
          </Button>
          <Button variant="secondary" size="sm" onClick={() => navigate(`/clusters/${clusterId}/settings/delete`)}>
            删除集群
          </Button>
        </div>
      </div>
      {error && <ErrorBanner message={error} onRetry={load} />}
      {notice && <SuccessBanner message={notice} />}
      {cluster && (
        <div className="flex max-w-xl flex-col gap-4 border-t border-kumo-line pt-5">
          <Input label="集群名称" value={name} onChange={(e) => setName(e.target.value)} />
          <Input label="安装目录" value={installDir} onChange={(e) => setInstallDir(e.target.value)} />
          <Input label="SSH 端口" type="number" value={sshPort} onChange={(e) => setSshPort(e.target.value)} />
          <Input label="时区" value={timeZone} onChange={(e) => setTimeZone(e.target.value)} />
          <Switch label="自动同步节点时钟" checked={clockAutoSync} onCheckedChange={setClockAutoSync} />
          {clockAutoSync && <Input label="NTP 服务器" placeholder="pool.ntp.org" value={clockServer} onChange={(e) => setClockServer(e.target.value)} />}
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
      setNotice('DNS 设置已保存')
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
      <SectionTitle title="DNS" />
      {error && <ErrorBanner message={error} onRetry={load} />}
      {notice && <SuccessBanner message={notice} />}
      <div className="flex max-w-xl flex-col gap-4 border-t border-kumo-line pt-5">
        <Select
          label="主域名"
          value={String(payload.domainId ?? 0)}
          onValueChange={(v) => setPayload({ ...payload, domainId: Number(v) || 0 })}
          items={[{ value: '0', label: '不使用主域名' }, ...domains.map((d) => ({ value: String(d.id), label: d.providerName ? `${d.name} (${d.providerName})` : d.name }))]}
        />
        <div className="flex items-end gap-2">
          <Input
            label="DNS 子域名"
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
        <Textarea
          label="自动设置 CNAME 记录（每行一个）"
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
        <Switch label="为每个网站生成 CNAME" checked={Boolean(payload.generateServerCNAME)} onCheckedChange={(v) => setPayload({ ...payload, generateServerCNAME: v })} />
        <Switch label="允许通过 CNAME 访问网站" checked={Boolean(payload.cnameAsDomain)} onCheckedChange={(v) => setPayload({ ...payload, cnameAsDomain: v })} />
        <Switch label="包含 Ln 节点" checked={Boolean(payload.includingLnNodes)} onCheckedChange={(v) => setPayload({ ...payload, includingLnNodes: v })} />
        <Switch label="同步节点 DNS 状态" checked={Boolean(payload.nodesAutoSync)} onCheckedChange={(v) => setPayload({ ...payload, nodesAutoSync: v })} />
        <Switch label="同步网站 DNS 状态" checked={Boolean(payload.serversAutoSync)} onCheckedChange={(v) => setPayload({ ...payload, serversAutoSync: v })} />
        <Input label="TTL（秒）" type="number" value={String(payload.ttl ?? 0)} onChange={(e) => setPayload({ ...payload, ttl: Number(e.target.value) || 0 })} />
        <div>
          <Button variant="primary" loading={saving} onClick={save}>
            保存 DNS 设置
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
  field,
  listUrl,
  listItemsKey,
}: {
  clusterId: string
  section: 'cache' | 'waf'
  title: string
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
      setNotice('设置已保存')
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
      <SectionTitle title={title} />
      {error && <ErrorBanner message={error} onRetry={load} />}
      {notice && <SuccessBanner message={notice} />}
      <div className="flex max-w-xl flex-col gap-4 border-t border-kumo-line pt-5">
        <Select
          label={title}
          value={current}
          onValueChange={(v) => setCurrent(String(v ?? '0'))}
          items={[{ value: '0', label: '请选择' }, ...items.map((item) => ({ value: String(item.id), label: item.name }))]}
        />
        <div>
          <Button variant="primary" loading={saving} onClick={save}>
            保存设置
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
  const groups: SideNavGroup[] = [
    {
      title: '集群设置',
      items: [
        ...CLUSTER_SECTIONS[0].items.map((item) => ({ ...item, to: `${base}/${item.to}` })),
        { label: '删除集群', to: `${base}/delete` },
      ],
    },
    { title: '其他', items: [{ label: '节点列表', to: `/clusters/${clusterId}` }] },
  ]

  return (
    <DetailPageFrame
      sidebar={
        <DetailSidebar
          backTo={`/clusters/${clusterId}`}
          backLabel="返回集群"
          title={clusterName}
          subtitle="集群设置"
          groups={groups}
        />
      }
    >
      {section === 'basic' && <ClusterBasicSection clusterId={clusterId} />}
      {section === 'dns' && <ClusterDNSSection clusterId={clusterId} />}
      {section === 'dnsRecords' && <ClusterDNSRecordsSection clusterId={clusterId} />}
      {section === 'health' && <HealthSection clusterId={clusterId} />}
      {section === 'globalServerConfig' && (
        <WrappedConfigSection
          clusterId={clusterId}
          section="globalServerConfig"
          title="全局服务配置"
          fields={[
            { path: 'httpAll.matchDomainStrictly', label: '禁止未绑定域名访问', type: 'switch' },
            { path: 'httpAll.allowNodeIP', label: '允许使用节点 IP 访问', type: 'switch' },
            { path: 'httpAll.defaultDomain', label: '默认域名' },
            { path: 'httpAccessLog.isOn', label: '允许记录访问日志', type: 'switch' },
            { path: 'httpAccessLog.enableRequestHeaders', label: '记录请求报头', type: 'switch' },
            { path: 'httpAccessLog.enableResponseHeaders', label: '记录响应报头', type: 'switch' },
            { path: 'httpAccessLog.enableCookies', label: '记录 Cookie', type: 'switch' },
            { path: 'log.recordServerError', label: '记录网站错误日志', type: 'switch' },
            { path: 'performance.debug', label: '调试模式', type: 'switch' },
          ]}
        />
      )}
      {section === 'cache' && (
        <ClusterPolicySelectSection
          clusterId={clusterId}
          section="cache"
          title="缓存策略"
          field="cachePolicyId"
          listUrl="/servers/cache-policies"
          listItemsKey="items"
        />
      )}
      {section === 'waf' && (
        <ClusterPolicySelectSection
          clusterId={clusterId}
          section="waf"
          title="WAF 策略"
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
          title="WebP"
          fields={[
            { path: 'isOn', label: '启用 WebP 功能', type: 'switch' },
            { path: 'quality', label: '图片质量 (0-100)', type: 'number' },
            { path: 'requireCache', label: '需要满足缓存条件', type: 'switch' },
            { path: 'minLength.count', label: '最小尺寸数值', type: 'number' },
            { path: 'minLength.unit', label: '最小尺寸单位', type: 'select', options: [
              { value: 'kb', label: 'KB' },
              { value: 'mb', label: 'MB' },
            ] },
            { path: 'maxLength.count', label: '最大尺寸数值', type: 'number' },
            { path: 'maxLength.unit', label: '最大尺寸单位', type: 'select', options: [
              { value: 'kb', label: 'KB' },
              { value: 'mb', label: 'MB' },
            ] },
          ]}
        />
      )}
      {section === 'metrics' && <ClusterMetricsSection clusterId={clusterId} />}
      {section === 'ddosProtection' && (
        <WrappedConfigSection clusterId={clusterId} section="ddosProtection" title="DDoS 防护" fields={[]} />
      )}
      {section === 'ddosProtectionStatus' && (
        <ClusterCheckStatusSection clusterId={clusterId} kind="ddosProtectionStatus" title="DDoS 防护状态" />
      )}
      {section === 'service' && (
        <WrappedConfigSection
          clusterId={clusterId}
          section="service"
          title="Systemd 服务"
          fields={[{ path: 'isOn', label: '自动加入 Systemd 服务', type: 'switch' }]}
        />
      )}
      {section === 'serviceStatus' && (
        <ClusterCheckStatusSection clusterId={clusterId} kind="serviceStatus" title="Systemd 服务状态" />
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
    </DetailPageFrame>
  )
}
