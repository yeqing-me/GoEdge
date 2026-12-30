import { Badge } from '@cloudflare/kumo/components/badge'
import { Button } from '@cloudflare/kumo/components/button'
import { Input } from '@cloudflare/kumo/components/input'
import { Select } from '@cloudflare/kumo/components/select'
import { Switch } from '@cloudflare/kumo/components/switch'
import { TagInput } from '@cloudflare/kumo/components/tag-input'
import { Table } from '@/components/common/Table'
import { Tabs } from '@cloudflare/kumo/components/tabs'
import { Text } from '@cloudflare/kumo/components/text'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ApiError, api, type PagedResult } from '@/api/client'
import { parseObject } from '@/components/ConfigForm'
import { FileDropTextarea } from '@/components/FileDropTextarea'
import {
  EmptyState,
  ErrorBanner,
  LevelBadge,
  LoadingState,
  PaginationBar,
  SuccessBanner,
} from '@/components/common'

type JsonObject = Record<string, unknown>

interface APINodeSummary {
  id: number
  isPrimary?: boolean
}

interface APINodeDetail {
  id: number
  name: string
  description: string
  isOn: boolean
  isPrimary: boolean
  uniqueId: string
  secret: string
  accessAddrs: string[]
  restAccessAddrs?: string[]
  listens?: { protocol: string; host: string; portRange: string; address: string }[]
  restListens?: { protocol: string; host: string; portRange: string; address: string }[]
  accessAddrsConfig: unknown[]
  http: JsonObject
  https: JsonObject
  restIsOn: boolean
  restHttp: JsonObject
  restHttps: JsonObject
  status: JsonObject
  grpcHasCert?: boolean
  grpcCertDomains?: string[]
  grpcCertExpiresAt?: string
  hasMethodStats?: boolean
}

interface APINodeLog {
  id: number
  tag: string
  description: string
  level: string
  createdTime: string
}

interface MethodStatItem {
  id: number
  method: string
  tag: string
  costMs: number
  peekMs: number
  countCalls: number
}

interface ListenItem {
  protocol?: string
  host?: string
  portRange?: string
}

function listenToStrings(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  return raw
    .map((item) => {
      const l = item as ListenItem
      const host = String(l.host ?? '').trim()
      const port = String(l.portRange ?? '').trim()
      if (!host && !port) return ''
      if (!host) return `:${port}`
      if (!port) return host
      return host.includes(':') && !host.startsWith('[') ? `[${host}]:${port}` : `${host}:${port}`
    })
    .filter(Boolean)
}

function stringsToListen(items: string[], protocol: 'http' | 'https', defaultPort: string): ListenItem[] {
  return items
    .map((raw) => raw.trim())
    .filter(Boolean)
    .map((raw) => {
      const rest = raw.replace(/^https?:\/\//i, '').replace(/\/+$/, '')
      if (rest.startsWith('[')) {
        const closeIdx = rest.indexOf(']')
        if (closeIdx > 0) {
          const host = rest.slice(1, closeIdx)
          const after = rest.slice(closeIdx + 1)
          const portRange = after.startsWith(':') && after.length > 1 ? after.slice(1) : defaultPort
          return { protocol, host, portRange }
        }
      }
      if (rest.startsWith(':')) {
        return { protocol, host: '', portRange: rest.slice(1) || defaultPort }
      }
      const lastColon = rest.lastIndexOf(':')
      if (lastColon > 0 && /^\d+(-\d+)?$/.test(rest.slice(lastColon + 1))) {
        return { protocol, host: rest.slice(0, lastColon), portRange: rest.slice(lastColon + 1) }
      }
      if (/^\d+(-\d+)?$/.test(rest)) {
        return { protocol, host: '', portRange: rest }
      }
      return { protocol, host: rest, portRange: defaultPort }
    })
}

type MasterTab = 'web' | 'grpc' | 'logs' | 'method-stats'

function resolveTab(initialTab?: MasterTab, section?: string): MasterTab {
  if (initialTab) return initialTab
  if (section === 'logs' || section === 'method-stats' || section === 'grpc') return section
  return 'web'
}

export function APINodeDetailPage({ initialTab }: { initialTab?: MasterTab } = {}) {
  const { section } = useParams()
  const navigate = useNavigate()
  const [nodeId, setNodeId] = useState<string>('')
  const [node, setNode] = useState<APINodeDetail | null>(null)
  const [liveStatus, setLiveStatus] = useState<JsonObject | null>(null)
  const [editConfig, setEditConfig] = useState<JsonObject>({})
  const [accessAddrs, setAccessAddrs] = useState<string[]>([])
  const [grpcHasCert, setGrpcHasCert] = useState(false)
  const [grpcCertDomains, setGrpcCertDomains] = useState<string[]>([])
  const [grpcCertExpiresAt, setGrpcCertExpiresAt] = useState('')
  const [grpcCertData, setGrpcCertData] = useState('')
  const [grpcKeyData, setGrpcKeyData] = useState('')
  const [loading, setLoading] = useState(true)
  const [configTab, setConfigTab] = useState<MasterTab>(() => resolveTab(initialTab, section))
  const [saving, setSaving] = useState(false)
  const [savingWeb, setSavingWeb] = useState(false)
  const [webHttpOn, setWebHttpOn] = useState(true)
  const [webHttpListens, setWebHttpListens] = useState<string[]>([':8001'])
  const [webHttpsOn, setWebHttpsOn] = useState(false)
  const [webHttpsListens, setWebHttpsListens] = useState<string[]>([])
  const [webHasCert, setWebHasCert] = useState(false)
  const [webCertDomains, setWebCertDomains] = useState<string[]>([])
  const [webCertExpiresAt, setWebCertExpiresAt] = useState('')
  const [webCertData, setWebCertData] = useState('')
  const [webKeyData, setWebKeyData] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  // 运行日志 (SSE 1s)
  const [logs, setLogs] = useState<PagedResult<APINodeLog> | null>(null)
  const [logsLoading, setLogsLoading] = useState(false)
  const [logPage, setLogPage] = useState(1)
  const [logPageSize, setLogPageSize] = useState(20)
  const [logLevel, setLogLevel] = useState('')
  const [logKeyword, setLogKeyword] = useState('')
  const [logKeywordInput, setLogKeywordInput] = useState('')
  const [logDayFrom, setLogDayFrom] = useState('')
  const [logDayTo, setLogDayTo] = useState('')

  // 方法耗时统计
  const [methodStats, setMethodStats] = useState<MethodStatItem[]>([])
  const [methodStatsLoading, setMethodStatsLoading] = useState(false)
  const [statMethod, setStatMethod] = useState('')
  const [statTag, setStatTag] = useState('')
  const [statOrder, setStatOrder] = useState('costMs_desc')
  const [statDay, setStatDay] = useState('')

  useEffect(() => {
    if (initialTab || section) {
      setConfigTab(resolveTab(initialTab, section))
    }
  }, [initialTab, section])

  const resolveMasterNodeId = useCallback(async () => {
    if (nodeId) return nodeId
    const res = await api.get<PagedResult<APINodeSummary>>('/settings/api-nodes', { page: 1, size: 50 })
    const primary = res.items.find((item) => item.isPrimary) ?? res.items[0]
    if (!primary) return ''
    const resolved = String(primary.id)
    setNodeId(resolved)
    return resolved
  }, [nodeId])

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const id = await resolveMasterNodeId()
      if (!id) {
        setNode(null)
        return
      }
      const [detail, webRes] = await Promise.all([
        api.get<APINodeDetail>(`/settings/api-nodes/${id}`),
        api
          .get<{
            http?: { isOn?: boolean; listens?: string[] }
            https?: {
              isOn?: boolean
              listens?: string[]
              hasCert?: boolean
              certDomains?: string[]
              certExpiresAt?: string
            }
            changed?: boolean
          }>('/settings/server')
          .catch(() => null),
      ])
      setNode(detail)
      setEditConfig({
        restIsOn: detail.restIsOn,
        http: detail.http ?? {},
        https: detail.https ?? {},
        restHttp: detail.restHttp ?? {},
        restHttps: detail.restHttps ?? {},
        accessAddrsConfig: detail.accessAddrsConfig ?? [],
      })
      setAccessAddrs(detail.accessAddrs ?? [])
      setGrpcHasCert(Boolean(detail.grpcHasCert))
      setGrpcCertDomains(detail.grpcCertDomains ?? [])
      setGrpcCertExpiresAt(detail.grpcCertExpiresAt ?? '')
      if (webRes) {
        setWebHttpOn(Boolean(webRes.http?.isOn ?? true))
        setWebHttpListens(webRes.http?.listens ?? [':8001'])
        setWebHttpsOn(Boolean(webRes.https?.isOn))
        setWebHttpsListens(webRes.https?.listens ?? [])
        setWebHasCert(Boolean(webRes.https?.hasCert))
        setWebCertDomains(webRes.https?.certDomains ?? [])
        setWebCertExpiresAt(webRes.https?.certExpiresAt ?? '')
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载主控配置失败')
    } finally {
      setLoading(false)
    }
  }, [resolveMasterNodeId])

  useEffect(() => {
    void load()
  }, [load])

  // SSE: 主控状态 (CPU / 内存) 每秒推送
  useEffect(() => {
    if (!nodeId) return
    const es = new EventSource(`/api/v1/settings/api-nodes/${nodeId}/status/stream`)
    es.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data) as JsonObject
        setLiveStatus(data)
      } catch {
        // ignore malformed chunk
      }
    }
    return () => {
      es.close()
    }
  }, [nodeId])

  // SSE: 运行日志 每秒推送（仅在运行日志 Tab 激活时连接）
  useEffect(() => {
    if (configTab !== 'logs' || !nodeId) return
    setLogsLoading(true)
    const params = new URLSearchParams()
    params.set('page', String(logPage))
    params.set('size', String(logPageSize))
    if (logLevel) params.set('level', logLevel)
    if (logKeyword) params.set('keyword', logKeyword)
    if (logDayFrom) params.set('dayFrom', logDayFrom)
    if (logDayTo) params.set('dayTo', logDayTo)

    const es = new EventSource(`/api/v1/settings/api-nodes/${nodeId}/logs/stream?${params.toString()}`)
    es.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data) as PagedResult<APINodeLog>
        setLogs(data)
        setLogsLoading(false)
      } catch {
        // ignore malformed chunk
      }
    }
    es.onerror = () => {
      setLogsLoading(false)
    }
    return () => {
      es.close()
    }
  }, [configTab, nodeId, logPage, logPageSize, logLevel, logKeyword, logDayFrom, logDayTo])

  // 方法耗时统计加载
  useEffect(() => {
    if (configTab !== 'method-stats') return
    let cancelled = false
    setMethodStatsLoading(true)
    void api
      .get<{ items: MethodStatItem[]; day: string }>('/settings/api/method-stats', {
        method: statMethod || undefined,
        tag: statTag || undefined,
        order: statOrder,
      })
      .then((res) => {
        if (cancelled) return
        setMethodStats(res.items)
        setStatDay(res.day)
      })
      .catch((err) => {
        if (cancelled) return
        setError(err instanceof ApiError ? err.message : '加载方法耗时统计失败')
      })
      .finally(() => {
        if (!cancelled) setMethodStatsLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [configTab, statMethod, statTag, statOrder])

  async function save() {
    if (!nodeId) return
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const accessAddrsConfig = accessAddrs
        .map((s) => s.trim())
        .filter(Boolean)
        .map((raw) => {
          let protocol: 'http' | 'https' = 'http'
          let rest = raw.replace(/\/+$/, '')
          const schemeMatch = rest.match(/^(https?):\/\//i)
          if (schemeMatch) {
            protocol = schemeMatch[1].toLowerCase() === 'https' ? 'https' : 'http'
            rest = rest.slice(schemeMatch[0].length)
          }
          const defaultPort = protocol === 'https' ? '443' : '7788'
          if (rest.startsWith('[')) {
            const closeIdx = rest.indexOf(']')
            if (closeIdx > 0) {
              const host = rest.slice(1, closeIdx)
              const after = rest.slice(closeIdx + 1)
              const portRange = after.startsWith(':') && after.length > 1 ? after.slice(1) : defaultPort
              return { protocol, host, portRange }
            }
          }
          const lastColon = rest.lastIndexOf(':')
          if (lastColon > 0 && /^\d+(-\d+)?$/.test(rest.slice(lastColon + 1))) {
            return { protocol, host: rest.slice(0, lastColon), portRange: rest.slice(lastColon + 1) }
          }
          return { protocol, host: rest, portRange: defaultPort }
        })
      const payload: JsonObject = {
        ...editConfig,
        accessAddrsConfig,
        grpcCertData: grpcCertData.trim(),
        grpcKeyData: grpcKeyData.trim(),
      }
      const https = parseObject(payload.https)
      if (Boolean(https.isOn) && !grpcHasCert && (!grpcCertData.trim() || !grpcKeyData.trim())) {
        setError('启用 HTTPS gRPC 监听时请上传证书和私钥')
        setSaving(false)
        return
      }
      await api.put(`/settings/api-nodes/${nodeId}`, payload)
      setGrpcCertData('')
      setGrpcKeyData('')
      setNotice('gRPC 配置已保存')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }

  async function saveWebService() {
    if (!webHttpOn && !webHttpsOn) {
      setError('HTTP 和 HTTPS 不能同时关闭，请至少保留一个访问方式')
      return
    }
    setSavingWeb(true)
    setError('')
    setNotice('')
    try {
      const saveHttp = () =>
        api.put('/settings/server/http', {
          isOn: webHttpOn,
          listens: webHttpListens,
        })
      const saveHttps = () =>
        api.put('/settings/server/https', {
          isOn: webHttpsOn,
          listens: webHttpsListens,
          certData: webCertData.trim(),
          keyData: webKeyData.trim(),
        })
      if (!webHttpOn && webHttpsOn) {
        await saveHttps()
        await saveHttp()
      } else {
        await saveHttp()
        await saveHttps()
      }
      setWebCertData('')
      setWebKeyData('')
      setNotice('Web 服务配置已保存并热重载生效')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存 Web 服务配置失败')
    } finally {
      setSavingWeb(false)
    }
  }

  const status = liveStatus ?? (node ? parseObject(node.status) : {})
  const httpConfig = parseObject(editConfig.http)
  const httpsConfig = parseObject(editConfig.https)
  const setConfigSection = (key: string, value: JsonObject) => setEditConfig({ ...editConfig, [key]: value })

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      {error && <ErrorBanner message={error} />}
      {notice && <SuccessBanner message={notice} />}

      {loading && !node ? (
        <LoadingState />
      ) : !node ? (
        <EmptyState title="未找到主控配置" />
      ) : (
        <div className="flex flex-col gap-6">
          <div className="grid grid-cols-1 gap-4 rounded-xl border border-kumo-line bg-kumo-base p-4 sm:grid-cols-3">
            <div className="flex flex-col gap-1">
              <Text variant="secondary" size="xs">
                运行状态
              </Text>
              <div>
                <Badge variant={status.isActive ? 'success' : 'secondary'}>
                  {status.isActive ? '在线' : '离线'}
                </Badge>
              </div>
            </div>
            <div className="flex flex-col gap-1">
              <Text variant="secondary" size="xs">
                版本
              </Text>
              <div className="flex items-center gap-2">
                <Text size="sm">{status.buildVersion ? `v${String(status.buildVersion)}` : '-'}</Text>
                <Button variant="secondary" size="sm" onClick={() => navigate('/settings/updates')}>
                  检查更新
                </Button>
              </div>
              {Boolean(status.shouldUpgrade) && (
                <Text variant="secondary" size="xs">
                  可升级至 v{String(status.latestVersion)}
                </Text>
              )}
            </div>
            <div className="flex flex-col gap-1">
              <Text variant="secondary" size="xs">
                CPU / 内存
              </Text>
              <Text size="sm">
                {status.isActive ? `${String(status.cpuUsageText ?? '-')} / ${String(status.memUsageText ?? '-')}` : '-'}
              </Text>
            </div>
          </div>

          <div className="flex flex-col gap-4">
            <Tabs
              className="w-fit max-w-full"
              variant="segmented"
              value={configTab}
              onValueChange={(v) => setConfigTab(v as MasterTab)}
              tabs={[
                { value: 'web', label: 'Web 服务' },
                { value: 'grpc', label: 'gRPC 服务' },
                { value: 'logs', label: '运行日志' },
                ...(node.hasMethodStats || configTab === 'method-stats'
                  ? [{ value: 'method-stats', label: '方法耗时统计' }]
                  : []),
              ]}
            />

            {configTab === 'web' && (
              <div className="flex max-w-2xl flex-col gap-4">
                <div className="divide-y divide-kumo-line rounded-xl border border-kumo-line bg-kumo-base">
                  <div className="flex flex-col gap-3 px-4 py-4">
                    <div className="flex items-center justify-between gap-4">
                      <div className="text-sm font-medium text-kumo-default">HTTP 访问</div>
                      <Switch checked={webHttpOn} onCheckedChange={setWebHttpOn} />
                    </div>
                    {webHttpOn && (
                      <TagInput
                        label="绑定地址"
                        placeholder="0.0.0.0:8001"
                        value={webHttpListens}
                        onValueChange={setWebHttpListens}
                      />
                    )}
                  </div>

                  <div className="flex flex-col gap-3 px-4 py-4">
                    <div className="flex items-center justify-between gap-4">
                      <div className="text-sm font-medium text-kumo-default">HTTPS 访问</div>
                      <Switch checked={webHttpsOn} onCheckedChange={setWebHttpsOn} />
                    </div>
                    {webHttpsOn && (
                      <div className="flex flex-col gap-3">
                        <TagInput
                          label="绑定地址"
                          placeholder="0.0.0.0:8443"
                          value={webHttpsListens}
                          onValueChange={setWebHttpsListens}
                        />
                        {webHasCert && (
                          <div className="flex flex-wrap items-center gap-2 text-xs text-kumo-subtle">
                            <Badge variant="success">已配置本地证书</Badge>
                            {webCertDomains.length > 0 && <span>{webCertDomains.join(', ')}</span>}
                            {webCertExpiresAt && <span>有效期至 {webCertExpiresAt}</span>}
                          </div>
                        )}
                        <FileDropTextarea
                          label={webHasCert ? '更换证书 (PEM，留空则保持当前)' : '上传证书 (PEM)'}
                          accept=".pem,.crt,.cer"
                          rows={4}
                          placeholder="-----BEGIN CERTIFICATE-----"
                          value={webCertData}
                          onChange={setWebCertData}
                        />
                        <FileDropTextarea
                          label={webHasCert ? '更换私钥 (KEY，留空则保持当前)' : '上传私钥 (KEY)'}
                          accept=".pem,.key"
                          rows={4}
                          placeholder="-----BEGIN PRIVATE KEY-----"
                          value={webKeyData}
                          onChange={setWebKeyData}
                        />
                      </div>
                    )}
                  </div>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <Button variant="primary" loading={savingWeb} onClick={() => void saveWebService()}>
                    保存
                  </Button>
                  <Text variant="secondary" size="xs">
                    保存于 configs/server.yaml
                  </Text>
                </div>
              </div>
            )}

            {configTab === 'grpc' && (
              <div className="flex max-w-2xl flex-col gap-4">
                <div className="divide-y divide-kumo-line rounded-xl border border-kumo-line bg-kumo-base">
                  <div className="px-4 py-4">
                    <TagInput
                      label="公网访问地址"
                      placeholder="http://192.168.5.13:7788"
                      value={accessAddrs}
                      onValueChange={setAccessAddrs}
                    />
                  </div>

                  <div className="flex flex-col gap-3 px-4 py-4">
                    <div className="flex items-center justify-between gap-4">
                      <div className="text-sm font-medium text-kumo-default">HTTP gRPC 监听</div>
                      <Switch
                        checked={Boolean(httpConfig.isOn)}
                        onCheckedChange={(v) => setConfigSection('http', { ...httpConfig, isOn: v })}
                      />
                    </div>
                    {Boolean(httpConfig.isOn) && (
                      <TagInput
                        label="绑定地址"
                        placeholder="0.0.0.0:7788"
                        value={listenToStrings(httpConfig.listen)}
                        onValueChange={(next) =>
                          setConfigSection('http', { ...httpConfig, listen: stringsToListen(next, 'http', '7788') })
                        }
                      />
                    )}
                  </div>

                  <div className="flex flex-col gap-3 px-4 py-4">
                    <div className="flex items-center justify-between gap-4">
                      <div className="text-sm font-medium text-kumo-default">HTTPS gRPC 监听</div>
                      <Switch
                        checked={Boolean(httpsConfig.isOn)}
                        onCheckedChange={(v) => setConfigSection('https', { ...httpsConfig, isOn: v })}
                      />
                    </div>
                    {Boolean(httpsConfig.isOn) && (
                      <div className="flex flex-col gap-3">
                        <TagInput
                          label="绑定地址"
                          placeholder="0.0.0.0:7789"
                          value={listenToStrings(httpsConfig.listen)}
                          onValueChange={(next) =>
                            setConfigSection('https', { ...httpsConfig, listen: stringsToListen(next, 'https', '443') })
                          }
                        />
                        {grpcHasCert && (
                          <div className="flex flex-wrap items-center gap-2 text-xs text-kumo-subtle">
                            <Badge variant="success">已配置本地证书</Badge>
                            {grpcCertDomains.length > 0 && <span>{grpcCertDomains.join(', ')}</span>}
                            {grpcCertExpiresAt && <span>有效期至 {grpcCertExpiresAt}</span>}
                          </div>
                        )}
                        <FileDropTextarea
                          label={grpcHasCert ? '更换证书 (PEM，留空则保持当前)' : '上传证书 (PEM)'}
                          accept=".pem,.crt,.cer"
                          rows={4}
                          placeholder="-----BEGIN CERTIFICATE-----"
                          value={grpcCertData}
                          onChange={setGrpcCertData}
                        />
                        <FileDropTextarea
                          label={grpcHasCert ? '更换私钥 (KEY，留空则保持当前)' : '上传私钥 (KEY)'}
                          accept=".pem,.key"
                          rows={4}
                          placeholder="-----BEGIN PRIVATE KEY-----"
                          value={grpcKeyData}
                          onChange={setGrpcKeyData}
                        />
                      </div>
                    )}
                  </div>
                </div>
                <div>
                  <Button variant="primary" loading={saving} onClick={save}>
                    保存
                  </Button>
                </div>
              </div>
            )}

            {configTab === 'logs' && (
              <div className="flex flex-col gap-4">
                <form
                  className="flex flex-wrap items-center gap-2"
                  onSubmit={(e) => {
                    e.preventDefault()
                    setLogPage(1)
                    setLogKeyword(logKeywordInput.trim())
                  }}
                >
                  <Input
                    type="date"
                    aria-label="开始日期"
                    value={logDayFrom}
                    onChange={(e) => {
                      setLogDayFrom(e.target.value)
                      setLogPage(1)
                    }}
                    className="w-40"
                  />
                  <Input
                    type="date"
                    aria-label="结束日期"
                    value={logDayTo}
                    onChange={(e) => {
                      setLogDayTo(e.target.value)
                      setLogPage(1)
                    }}
                    className="w-40"
                  />
                  <Select
                    aria-label="日志级别"
                    value={logLevel}
                    onValueChange={(v) => {
                      setLogLevel(String(v ?? ''))
                      setLogPage(1)
                    }}
                    items={[
                      { value: '', label: '全部级别' },
                      { value: 'error', label: '错误' },
                      { value: 'warning', label: '警告' },
                      { value: 'info', label: '信息' },
                    ]}
                  />
                  <Input
                    placeholder="搜索日志关键词..."
                    aria-label="搜索日志关键词"
                    value={logKeywordInput}
                    onChange={(e) => setLogKeywordInput(e.target.value)}
                    className="w-56"
                  />
                  <Button type="submit" variant="secondary">
                    搜索
                  </Button>
                </form>
                {logsLoading && !logs ? (
                  <LoadingState />
                ) : !logs || logs.items.length === 0 ? (
                  <EmptyState title="暂无运行日志" />
                ) : (
                  <Table
                    footer={
                      <PaginationBar
                        page={logs.page}
                        perPage={logs.size}
                        total={logs.total}
                        onPageChange={setLogPage}
                        onPerPageChange={(size) => {
                          setLogPageSize(size)
                          setLogPage(1)
                        }}
                      />
                    }
                  >
                    <Table.Header>
                      <Table.Row>
                        <Table.Head className="w-24">级别</Table.Head>
                        <Table.Head>标签</Table.Head>
                        <Table.Head>日志描述</Table.Head>
                        <Table.Head className="w-44">时间</Table.Head>
                      </Table.Row>
                    </Table.Header>
                    <Table.Body>
                      {logs.items.map((log) => (
                        <Table.Row key={log.id}>
                          <Table.Cell>
                            <LevelBadge level={log.level} />
                          </Table.Cell>
                          <Table.Cell>{log.tag || '-'}</Table.Cell>
                          <Table.Cell>{log.description}</Table.Cell>
                          <Table.Cell>
                            <Text variant="secondary" size="xs">
                              {log.createdTime}
                            </Text>
                          </Table.Cell>
                        </Table.Row>
                      ))}
                    </Table.Body>
                  </Table>
                )}
              </div>
            )}

            {configTab === 'method-stats' && (
              <div className="flex flex-col gap-4">
                <div className="flex flex-wrap items-center gap-2">
                  <Input
                    placeholder="筛选方法..."
                    aria-label="筛选方法"
                    value={statMethod}
                    onChange={(e) => setStatMethod(e.target.value)}
                    className="w-52"
                  />
                  <Input
                    placeholder="筛选标签..."
                    aria-label="筛选标签"
                    value={statTag}
                    onChange={(e) => setStatTag(e.target.value)}
                    className="w-40"
                  />
                  <Select
                    aria-label="排序方式"
                    value={statOrder}
                    onValueChange={(v) => setStatOrder(String(v ?? 'costMs_desc'))}
                    items={[
                      { value: 'costMs_desc', label: '平均耗时从高到低' },
                      { value: 'costMs_asc', label: '平均耗时从低到高' },
                      { value: 'peekMs_desc', label: '峰值耗时从高到低' },
                      { value: 'peekMs_asc', label: '峰值耗时从低到高' },
                      { value: 'countCalls_desc', label: '调用次数从高到低' },
                      { value: 'countCalls_asc', label: '调用次数从低到高' },
                    ]}
                  />
                  {statDay && (
                    <Text variant="secondary" size="xs">
                      统计日期：{statDay}
                    </Text>
                  )}
                </div>
                {methodStatsLoading && methodStats.length === 0 ? (
                  <LoadingState />
                ) : methodStats.length === 0 ? (
                  <EmptyState title="暂无方法统计" />
                ) : (
                  <Table>
                    <Table.Header>
                      <Table.Row>
                        <Table.Head>方法</Table.Head>
                        <Table.Head>标签</Table.Head>
                        <Table.Head>调用次数</Table.Head>
                        <Table.Head>平均耗时 (ms)</Table.Head>
                        <Table.Head>峰值耗时 (ms)</Table.Head>
                      </Table.Row>
                    </Table.Header>
                    <Table.Body>
                      {methodStats.map((item) => (
                        <Table.Row key={item.id}>
                          <Table.Cell>{item.method}</Table.Cell>
                          <Table.Cell>{item.tag || '-'}</Table.Cell>
                          <Table.Cell>{item.countCalls}</Table.Cell>
                          <Table.Cell>{item.costMs.toFixed(2)}</Table.Cell>
                          <Table.Cell>{item.peekMs.toFixed(2)}</Table.Cell>
                        </Table.Row>
                      ))}
                    </Table.Body>
                  </Table>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

export function APIMethodStatsPage() {
  return <APINodeDetailPage initialTab="method-stats" />
}
