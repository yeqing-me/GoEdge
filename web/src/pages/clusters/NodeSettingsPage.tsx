import { Button } from '@cloudflare/kumo/components/button'
import { Input } from '@cloudflare/kumo/components/input'
import { Select } from '@cloudflare/kumo/components/select'
import { Text } from '@cloudflare/kumo/components/text'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ApiError, api, type PagedResult } from '@/api/client'
import { ConfigForm, parseObject } from '@/components/ConfigForm'
import { DetailPageFrame, DetailSidebar, type SideNavGroup } from '@/components/DetailSidebar'
import { ErrorBanner, LoadingState, SuccessBanner } from '@/components/common'

type JsonObject = Record<string, unknown>

interface NodeDetail {
  id: number
  name: string
  clusterId: number
  ssh: { loginId: number; host: string; port: number; grantId: number }
}

function SshSection({ clusterId, nodeId }: { clusterId: string; nodeId: string }) {
  const [node, setNode] = useState<NodeDetail | null>(null)
  const [grants, setGrants] = useState<{ id: number; name: string }[]>([])
  const [host, setHost] = useState('')
  const [port, setPort] = useState('22')
  const [grantId, setGrantId] = useState('0')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [detail, grantRes] = await Promise.all([
        api.get<NodeDetail>(`/clusters/${clusterId}/nodes/${nodeId}`),
        api.get<PagedResult<{ id: number; name: string }>>('/clusters/grants', { page: 1, size: 200 }),
      ])
      setNode(detail)
      setGrants(grantRes.items)
      setHost(detail.ssh.host || '')
      setPort(String(detail.ssh.port || 22))
      setGrantId(String(detail.ssh.grantId || 0))
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载 SSH设置失败')
    } finally {
      setLoading(false)
    }
  }, [clusterId, nodeId])
  useEffect(() => {
    void load()
  }, [load])

  async function save() {
    if (!node) return
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.put(`/clusters/${clusterId}/nodes/${nodeId}/ssh`, {
        loginId: node.ssh.loginId,
        host,
        port: Number(port) || 22,
        grantId: Number(grantId) || 0,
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
      <Text variant="heading" size="lg" as="h2">
        SSH设置
      </Text>
      {error && <ErrorBanner message={error} onRetry={load} />}
      {notice && <SuccessBanner message={notice} />}
      <div className="flex max-w-xl flex-col gap-4 border-t border-kumo-line pt-5">
        <div className="flex flex-col gap-1">
          <Input label="SSH主机地址" value={host} onChange={(e) => setHost(e.target.value)} />
          <Text variant="secondary" size="xs">比如192.168.1.100。</Text>
        </div>
        <div className="flex flex-col gap-1">
          <Input label="SSH端口" type="number" value={port} onChange={(e) => setPort(e.target.value)} />
          <Text variant="secondary" size="xs">比如22。</Text>
        </div>
        <Select
          label="SSH登录认证"
          value={grantId}
          onValueChange={(v) => setGrantId(String(v ?? '0'))}
          items={[{ value: '0', label: '请选择' }, ...grants.map((g) => ({ value: String(g.id), label: g.name }))]}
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

function CacheSection({ clusterId, nodeId }: { clusterId: string; nodeId: string }) {
  const [config, setConfig] = useState<JsonObject>({})
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const data = await api.get<JsonObject>(`/clusters/${clusterId}/nodes/${nodeId}/settings/cache`)
      setConfig({
        maxCacheDiskCapacity: parseObject(data.maxCacheDiskCapacity),
        maxCacheMemoryCapacity: parseObject(data.maxCacheMemoryCapacity),
        cacheDiskDir: data.cacheDiskDir ?? '',
        cacheDiskSubDirs: data.cacheDiskSubDirs ?? [],
      })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载缓存设置失败')
    } finally {
      setLoading(false)
    }
  }, [clusterId, nodeId])
  useEffect(() => {
    void load()
  }, [load])
  async function save() {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.put(`/clusters/${clusterId}/nodes/${nodeId}/settings/cache`, config)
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
      <Text variant="heading" size="lg" as="h2">
        缓存设置
      </Text>
      {error && <ErrorBanner message={error} onRetry={load} />}
      {notice && <SuccessBanner message={notice} />}
      <div className="max-w-xl border-t border-kumo-line pt-5">
        <ConfigForm
          value={config}
          onChange={setConfig}
          fields={[
            { path: 'maxCacheDiskCapacity.count', label: '缓存硬盘容量', type: 'number', description: '缓存所在硬盘的最大用量，超出此用量或硬盘接近用尽时，将会自动尝试清理旧数据，0表示不限制。' },
            {
              path: 'maxCacheDiskCapacity.unit',
              label: '磁盘容量单位',
              type: 'select',
              options: [
                { value: 'gb', label: 'GB' },
                { value: 'mb', label: 'MB' },
                { value: 'tb', label: 'TB' },
              ],
            },
            { path: 'maxCacheMemoryCapacity.count', label: '缓存内存容量', type: 'number', description: '缓存能使用的内存的最大容量，0表示不限制。' },
            {
              path: 'maxCacheMemoryCapacity.unit',
              label: '内存容量单位',
              type: 'select',
              options: [
                { value: 'gb', label: 'GB' },
                { value: 'mb', label: 'MB' },
              ],
            },
            { path: 'cacheDiskDir', label: '硬盘缓存主目录', description: '存放文件缓存的主目录，通常填写绝对路径。不填则表示使用集群缓存策略中定义的目录。' },
          ]}
          jsonRows={8}
        />
        <div className="mt-4 flex max-w-xl flex-col gap-2">
          <div className="flex flex-col gap-1"><Text size="sm">其他硬盘缓存目录</Text><Text variant="secondary" size="xs">除了主目录外，可以在这里添加别的可用于缓存的目录；缓存目录有变更时（添加、删除或修改）需要手动将这些缓存目录清空。</Text></div>
          {(Array.isArray(config.cacheDiskSubDirs) ? (config.cacheDiskSubDirs as JsonObject[]) : []).map((item, index) => (
            <div key={index} className="flex items-center gap-2">
              <Input
                aria-label="附加缓存目录"
                value={String(item.path ?? '')}
                onChange={(e) => {
                  const list = [...(Array.isArray(config.cacheDiskSubDirs) ? (config.cacheDiskSubDirs as JsonObject[]) : [])]
                  list[index] = { ...list[index], path: e.target.value }
                  setConfig({ ...config, cacheDiskSubDirs: list })
                }}
                className="flex-1"
              />
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  const list = (Array.isArray(config.cacheDiskSubDirs) ? (config.cacheDiskSubDirs as JsonObject[]) : []).filter(
                    (_, i) => i !== index,
                  )
                  setConfig({ ...config, cacheDiskSubDirs: list })
                }}
              >
                删除
              </Button>
            </div>
          ))}
          <div>
            <Button
              variant="secondary"
              size="sm"
              onClick={() =>
                setConfig({
                  ...config,
                  cacheDiskSubDirs: [
                    ...(Array.isArray(config.cacheDiskSubDirs) ? (config.cacheDiskSubDirs as JsonObject[]) : []),
                    { path: '' },
                  ],
                })
              }
            >
              添加目录
            </Button>
          </div>
        </div>
      </div>
      <div>
        <Button variant="primary" loading={saving} onClick={save}>
          保存
        </Button>
      </div>
    </div>
  )
}

function DnsSection({ clusterId, nodeId }: { clusterId: string; nodeId: string }) {
  const [config, setConfig] = useState<JsonObject>({})
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const data = await api.get<JsonObject>(`/clusters/${clusterId}/nodes/${nodeId}/settings/dns`)
      setConfig({
        ipAddr: data.ipAddr ?? '',
        nodeIPAddressId: data.nodeIPAddressId ?? 0,
        dnsDomainId: data.dnsDomainId ?? 0,
        routes: Array.isArray(data.routes) ? (data.routes as JsonObject[]).map((r) => r.code) : [],
        routesAll: data.routesAll ?? [],
      })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载节点 DNS设置失败')
    } finally {
      setLoading(false)
    }
  }, [clusterId, nodeId])
  useEffect(() => {
    void load()
  }, [load])
  async function save() {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.put(`/clusters/${clusterId}/nodes/${nodeId}/settings/dns`, {
        ipAddr: config.ipAddr,
        nodeIPAddressId: config.nodeIPAddressId,
        dnsDomainId: config.dnsDomainId,
        routes: config.routes,
      })
      setNotice('保存成功')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }
  async function syncDomain() {
    const domainId = Number(config.dnsDomainId) || 0
    if (domainId <= 0) {
      setError('请先填写 DNS域名 ID')
      return
    }
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const res = await api.post<{ ok: boolean; shouldFix?: boolean; error?: string }>(
        `/clusters/${clusterId}/nodes/${nodeId}/sync-domain`,
        { domainId },
      )
      if (res.ok) {
        setNotice('从服务商获取线路成功')
        void load()
      } else {
        setError(res.error || (res.shouldFix ? '需要先修复 DNS域名问题' : '同步线路失败'))
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '同步线路失败')
    } finally {
      setSaving(false)
    }
  }
  if (loading) return <LoadingState />
  const routes = config.routes as string[]
  const routesAll = (config.routesAll as { code?: string; name?: string }[]) ?? []
  return (
    <div className="flex flex-col gap-5">
      <Text variant="heading" size="lg" as="h2">
        DNS设置
      </Text>
      {error && <ErrorBanner message={error} onRetry={load} />}
      {notice && <SuccessBanner message={notice} />}
      <div className="max-w-xl border-t border-kumo-line pt-5">
        <ConfigForm
          value={config}
          onChange={setConfig}
          fields={[
            { path: 'ipAddr', label: 'IP地址', description: '用于域名解析的节点IP地址。' },
            { path: 'dnsDomainId', label: 'DNS域名 ID', type: 'number', description: '由当前节点所属集群设置。' },
            { path: 'routes', label: 'DNS线路', type: 'stringList', description: '当前节点对应的DNS线路，可用线路是根据集群设置的域名获取的，注意DNS服务商可能对这些线路有其他限制。' },
          ]}
          jsonRows={8}
        />
        {routesAll.length > 0 && (
          <Text variant="secondary" size="xs">
            可用线路：{routesAll.map((r) => `${r.name || r.code}`).join('、')}
          </Text>
        )}
        {routes.length === 0 && routesAll.length > 0 && (
          <Text variant="secondary" size="xs">
            当前未指定线路，使用默认线路
          </Text>
        )}
      </div>
      <div className="flex gap-2">
        <Button variant="primary" loading={saving} onClick={save}>
          保存
        </Button>
        <Button variant="secondary" loading={saving} onClick={() => void syncDomain()}>
          同步线路
        </Button>
      </div>
    </div>
  )
}

function GenericNodeSection({
  clusterId,
  nodeId,
  section,
  title,
  fields,
  configKey = 'config',
}: {
  clusterId: string
  nodeId: string
  section: string
  title: string
  fields: import('@/components/ConfigForm').ConfigField[]
  configKey?: string
}) {
  const [config, setConfig] = useState<JsonObject>({})
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const data = await api.get<JsonObject>(`/clusters/${clusterId}/nodes/${nodeId}/settings/${section}`)
      setConfig(configKey === '__root' ? data : parseObject(data[configKey]))
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载设置失败')
    } finally {
      setLoading(false)
    }
  }, [clusterId, nodeId, section, configKey])
  useEffect(() => {
    void load()
  }, [load])
  async function save() {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.put(
        `/clusters/${clusterId}/nodes/${nodeId}/settings/${section}`,
        configKey === '__root' ? config : { [configKey]: config },
      )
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
      <Text variant="heading" size="lg" as="h2">
        {title}
      </Text>
      {error && <ErrorBanner message={error} onRetry={load} />}
      {notice && <SuccessBanner message={notice} />}
      <div className="max-w-xl border-t border-kumo-line pt-5">
        <ConfigForm value={config} onChange={setConfig} fields={fields} jsonRows={10} />
      </div>
      <div>
        <Button variant="primary" loading={saving} onClick={save}>
          保存
        </Button>
      </div>
    </div>
  )
}

export function NodeSettingsPage() {
  const { clusterId = '', nodeId = '', section = 'ssh' } = useParams()
  const navigate = useNavigate()
  const [nodeName, setNodeName] = useState(`节点 #${nodeId}`)
  useEffect(() => {
    api
      .get<{ name?: string }>(`/clusters/${clusterId}/nodes/${nodeId}`)
      .then((data) => {
        if (data.name) setNodeName(data.name)
      })
      .catch(() => {})
  }, [clusterId, nodeId])

  const base = `/clusters/${clusterId}/nodes/${nodeId}/settings`
  const groups: SideNavGroup[] = [
    {
      title: '节点设置',
      items: [
        { label: 'SSH设置', to: `${base}/ssh` },
        { label: '缓存设置', to: `${base}/cache` },
        { label: 'DNS设置', to: `${base}/dns` },
        { label: 'DDoS防护', to: `${base}/ddosProtection` },
        { label: '系统设置', to: `${base}/system` },
      ],
    },
    {
      title: '其他',
      items: [
        { label: '节点详情', to: `/clusters/${clusterId}/nodes/${nodeId}` },
        { label: '节点列表', to: `/clusters/${clusterId}` },
      ],
    },
  ]

  return (
    <DetailPageFrame
      sidebar={
        <DetailSidebar
          backTo={`/clusters/${clusterId}/nodes/${nodeId}`}
          backLabel="返回节点"
          title={nodeName}
          subtitle="节点设置"
          groups={groups}
        />
      }
    >
      {section === 'ssh' && <SshSection clusterId={clusterId} nodeId={nodeId} />}
      {section === 'cache' && <CacheSection clusterId={clusterId} nodeId={nodeId} />}
      {section === 'dns' && <DnsSection clusterId={clusterId} nodeId={nodeId} />}
      {section === 'ddosProtection' && (
        <GenericNodeSection
          clusterId={clusterId}
          nodeId={nodeId}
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
      {section === 'system' && (
        <GenericNodeSection
          clusterId={clusterId}
          nodeId={nodeId}
          section="system"
          title="系统设置"
          configKey="__root"
          fields={[
            { path: 'maxCPU', label: 'CPU线程数', type: 'number', description: '当前节点可以使用的最多的CPU线程数，如果为0则默认为总的CPU线程数。' },
            { path: 'bypassMobile', label: 'BYPASS 移动', type: 'number', description: '选中后，可优化移动网络访问成功率，对于正常站点，会增加访问延迟，节点需安装nftables。TCP接收窗口大小，默认值17。' },
            {
              path: 'dnsResolver.type',
              label: 'DNS解析器类型',
              type: 'select',
              description: '边缘节点使用的DNS解析库。修改此项配置后，需要重启节点进程才会生效。',
              options: [
                { value: 'default', label: '默认' },
                { value: 'cgo', label: 'CGO' },
                { value: 'goNative', label: 'Go 原生' },
              ],
            },
            { path: 'dnsResolver.timeoutSeconds', label: 'DNS解析超时（秒）', type: 'number' },
            { path: 'apiNodeAddrs', label: '主控地址', type: 'json', rows: 5, description: '当前节点单独使用的API节点设置。' },
          ]}
        />
      )}
      {!['ssh', 'cache', 'dns', 'ddosProtection', 'system'].includes(section) && (
        <div className="flex flex-col gap-3">
          <Text variant="heading" size="lg" as="h2">
            未找到页面
          </Text>
          <Button variant="secondary" onClick={() => navigate(`${base}/ssh`)}>
            返回 SSH设置
          </Button>
        </div>
      )}
    </DetailPageFrame>
  )
}
