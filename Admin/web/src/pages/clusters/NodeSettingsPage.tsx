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
      setError(err instanceof ApiError ? err.message : '加载 SSH 设置失败')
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
      setNotice('SSH 设置已保存')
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
        SSH 设置
      </Text>
      {error && <ErrorBanner message={error} onRetry={load} />}
      {notice && <SuccessBanner message={notice} />}
      <div className="flex max-w-xl flex-col gap-4 border-t border-kumo-line pt-5">
        <Input label="SSH 主机地址" value={host} onChange={(e) => setHost(e.target.value)} />
        <Input label="SSH 端口" type="number" value={port} onChange={(e) => setPort(e.target.value)} />
        <Select
          label="SSH 登录认证"
          value={grantId}
          onValueChange={(v) => setGrantId(String(v ?? '0'))}
          items={[{ value: '0', label: '请选择' }, ...grants.map((g) => ({ value: String(g.id), label: g.name }))]}
        />
        <div>
          <Button variant="primary" loading={saving} onClick={save}>
            保存 SSH 设置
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
      setNotice('缓存设置已保存')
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
            { path: 'maxCacheDiskCapacity.count', label: '最大磁盘缓存容量', type: 'number' },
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
            { path: 'maxCacheMemoryCapacity.count', label: '最大内存缓存容量', type: 'number' },
            {
              path: 'maxCacheMemoryCapacity.unit',
              label: '内存容量单位',
              type: 'select',
              options: [
                { value: 'gb', label: 'GB' },
                { value: 'mb', label: 'MB' },
              ],
            },
            { path: 'cacheDiskDir', label: '缓存目录' },
          ]}
          jsonRows={8}
        />
      </div>
      <div>
        <Button variant="primary" loading={saving} onClick={save}>
          保存设置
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
      setError(err instanceof ApiError ? err.message : '加载节点 DNS 设置失败')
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
      setNotice('DNS 设置已保存')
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
      setError('请先填写 DNS 域名 ID')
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
        setError(res.error || (res.shouldFix ? '需要先修复 DNS 域名问题' : '同步线路失败'))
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
        DNS 设置
      </Text>
      {error && <ErrorBanner message={error} onRetry={load} />}
      {notice && <SuccessBanner message={notice} />}
      <div className="max-w-xl border-t border-kumo-line pt-5">
        <ConfigForm
          value={config}
          onChange={setConfig}
          fields={[
            { path: 'ipAddr', label: 'DNS 解析 IP' },
            { path: 'dnsDomainId', label: 'DNS 域名 ID', type: 'number' },
            { path: 'routes', label: '解析线路代码（每行一个）', type: 'stringList' },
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
          保存设置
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
          保存设置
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
        { label: 'SSH 设置', to: `${base}/ssh` },
        { label: '缓存设置', to: `${base}/cache` },
        { label: 'DNS 设置', to: `${base}/dns` },
        { label: 'DDoS 防护', to: `${base}/ddosProtection` },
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
          title="DDoS 防护"
          fields={[]}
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
            { path: 'maxCPU', label: '最大 CPU 线程数（0 为不限制）', type: 'number' },
            { path: 'bypassMobile', label: 'Bypass Mobile', type: 'number' },
          ]}
        />
      )}
      {!['ssh', 'cache', 'dns', 'ddosProtection', 'system'].includes(section) && (
        <div className="flex flex-col gap-3">
          <Text variant="heading" size="lg" as="h2">
            未找到页面
          </Text>
          <Button variant="secondary" onClick={() => navigate(`${base}/ssh`)}>
            返回 SSH 设置
          </Button>
        </div>
      )}
    </DetailPageFrame>
  )
}
