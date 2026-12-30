import { Badge } from '@cloudflare/kumo/components/badge'
import { Button } from '@cloudflare/kumo/components/button'
import { Input, Textarea } from '@cloudflare/kumo/components/input'
import { Select } from '@cloudflare/kumo/components/select'
import { Switch } from '@cloudflare/kumo/components/switch'
import { TagInput } from '@cloudflare/kumo/components/tag-input'
import { Table } from '@/components/common/Table'
import { Tabs } from '@cloudflare/kumo/components/tabs'
import { Text } from '@cloudflare/kumo/components/text'
import { ArrowLeft as ArrowLeftIcon, RotateCw as ArrowClockwiseIcon } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ApiError, api, type PagedResult } from '@/api/client'
import { parseObject } from '@/components/ConfigForm'
import { FileDropTextarea } from '@/components/FileDropTextarea'
import { ListenAddressEditor, type ListenAddress } from '@/components/ListenAddressEditor'
import {
  EmptyState,
  ErrorBanner,
  LevelBadge,
  LoadingState,
  PageHeader,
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
  sslPolicyId?: number
  certIds?: number[]
}

interface APINodeLog {
  id: number
  tag: string
  description: string
  level: string
  createdTime: string
}

interface CertOption {
  id: number
  name: string
  dnsNames?: string[]
}

export function APINodeDetailPage() {
  const { section = 'config' } = useParams()
  const navigate = useNavigate()
  const [nodeId, setNodeId] = useState<string>('')
  const [node, setNode] = useState<APINodeDetail | null>(null)
  const [editConfig, setEditConfig] = useState<JsonObject>({})
  const [accessAddrsText, setAccessAddrsText] = useState('')
  const [certIds, setCertIds] = useState<number[]>([])
  const [certOptions, setCertOptions] = useState<CertOption[]>([])
  const [logs, setLogs] = useState<PagedResult<APINodeLog> | null>(null)
  const [logPage, setLogPage] = useState(1)
  const [logPageSize, setLogPageSize] = useState(20)
  const [logLevel, setLogLevel] = useState('')
  const [logKeyword, setLogKeyword] = useState('')
  const [logKeywordInput, setLogKeywordInput] = useState('')
  const [logDayFrom, setLogDayFrom] = useState('')
  const [logDayTo, setLogDayTo] = useState('')
  const [loading, setLoading] = useState(true)
  const [configTab, setConfigTab] = useState('web')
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
  const [webConfigChanged, setWebConfigChanged] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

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
      if (section === 'logs') {
        setLogs(
          await api.get<PagedResult<APINodeLog>>(`/settings/api-nodes/${id}/logs`, {
            page: logPage,
            size: logPageSize,
            level: logLevel || undefined,
            keyword: logKeyword || undefined,
            dayFrom: logDayFrom || undefined,
            dayTo: logDayTo || undefined,
          }),
        )
      } else {
        const [detail, certsRes, webRes] = await Promise.all([
          api.get<APINodeDetail>(`/settings/api-nodes/${id}`),
          api.get<{ items: CertOption[] }>('/settings/api-nodes/cert-options'),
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
        setAccessAddrsText((detail.accessAddrs ?? []).join('\n'))
        setCertIds(detail.certIds ?? [])
        setCertOptions(certsRes.items ?? [])
        if (webRes) {
          setWebHttpOn(Boolean(webRes.http?.isOn ?? true))
          setWebHttpListens(webRes.http?.listens ?? [':8001'])
          setWebHttpsOn(Boolean(webRes.https?.isOn))
          setWebHttpsListens(webRes.https?.listens ?? [])
          setWebHasCert(Boolean(webRes.https?.hasCert))
          setWebCertDomains(webRes.https?.certDomains ?? [])
          setWebCertExpiresAt(webRes.https?.certExpiresAt ?? '')
          setWebConfigChanged(Boolean(webRes.changed))
        }
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载主控配置失败')
    } finally {
      setLoading(false)
    }
  }, [resolveMasterNodeId, section, logPage, logPageSize, logLevel, logKeyword, logDayFrom, logDayTo])

  useEffect(() => {
    void load()
  }, [load])

  async function save() {
    if (!nodeId) return
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const accessAddrsConfig = accessAddrsText
        .split(/\n+/)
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
          // IPv6 with brackets: [::1]:7788 or [::1]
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
        certIds,
        sslPolicyId: node?.sslPolicyId || 0,
      }
      const https = parseObject(payload.https)
      if (Boolean(https.isOn) && !https.sslPolicyRef && certIds.length === 0) {
        setError('启用 HTTPS 时请至少选择一个证书')
        setSaving(false)
        return
      }
      await api.put(`/settings/api-nodes/${nodeId}`, payload)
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
      setNotice('Web 服务配置已保存，重启主控（edge-api restart）后生效')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存 Web 服务配置失败')
    } finally {
      setSavingWeb(false)
    }
  }

  const status = node ? parseObject(node.status) : {}
  const httpConfig = parseObject(editConfig.http)
  const httpsConfig = parseObject(editConfig.https)
  const setConfigSection = (key: string, value: JsonObject) => setEditConfig({ ...editConfig, [key]: value })

  if (section === 'logs') {
    return (
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
        <PageHeader
          back={
            <Button variant="ghost" size="sm" icon={ArrowLeftIcon} onClick={() => navigate('/settings/master')}>
              返回主控
            </Button>
          }
          title="主控运行日志"
          description={node?.name || undefined}
        />
        {error && <ErrorBanner message={error} onRetry={load} />}
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            setLogPage(1)
            setLogKeyword(logKeywordInput.trim())
          }}
        >
          <Input type="date" aria-label="开始日期" value={logDayFrom} onChange={(e) => { setLogDayFrom(e.target.value); setLogPage(1) }} className="w-40" />
          <Input type="date" aria-label="结束日期" value={logDayTo} onChange={(e) => { setLogDayTo(e.target.value); setLogPage(1) }} className="w-40" />
          <Select
            aria-label="日志级别"
            value={logLevel}
            onValueChange={(v) => { setLogLevel(String(v ?? '')); setLogPage(1) }}
            items={[
              { value: '', label: '全部级别' },
              { value: 'error', label: '错误' },
              { value: 'warning', label: '警告' },
              { value: 'info', label: '信息' },
            ]}
          />
          <Input placeholder="搜索日志关键词..." aria-label="搜索日志关键词" value={logKeywordInput} onChange={(e) => setLogKeywordInput(e.target.value)} className="w-56" />
          <Button type="submit" variant="secondary">搜索</Button>
        </form>
        {loading ? (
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
    )
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      {node && (
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button variant="secondary" size="sm" icon={ArrowClockwiseIcon} onClick={load}>
            刷新
          </Button>
          <Button variant="secondary" size="sm" onClick={() => navigate('/settings/master/logs')}>
            运行日志
          </Button>
          <Button variant="secondary" size="sm" onClick={() => navigate('/settings/master/method-stats')}>
            方法耗时统计
          </Button>
          <Button variant="secondary" size="sm" onClick={() => navigate('/settings/updates')}>
            检查更新
          </Button>
        </div>
      )}

      {error && <ErrorBanner message={error} onRetry={load} />}
      {notice && <SuccessBanner message={notice} />}

      {loading && !node ? (
        <LoadingState />
      ) : !node ? (
        <EmptyState title="未找到主控配置" />
      ) : (
        <div className="flex flex-col gap-6">
          <div className="grid grid-cols-2 gap-4 rounded-xl border border-kumo-line bg-kumo-base p-4 sm:grid-cols-4">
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
              <Text size="sm">{status.buildVersion ? `v${String(status.buildVersion)}` : '-'}</Text>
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
            <div className="flex flex-col gap-1">
              <Text variant="secondary" size="xs">
                监听端口
              </Text>
              <Text size="sm">{(node.listens ?? []).map((l) => l.address).join(', ') || '-'}</Text>
            </div>
            <div className="flex flex-col gap-1 sm:col-span-2">
              <Text variant="secondary" size="xs">
                GRPC 访问地址
              </Text>
              <div className="flex flex-wrap gap-1.5">
                {(node.accessAddrs ?? []).length === 0 ? (
                  <Text variant="secondary" size="sm">-</Text>
                ) : (
                  (node.accessAddrs ?? []).map((addr) => (
                    <Badge key={addr} variant="secondary">
                      {addr}
                    </Badge>
                  ))
                )}
              </div>
            </div>
            <div className="flex flex-col gap-1 sm:col-span-2">
              <Text variant="secondary" size="xs">
                主程序位置
              </Text>
              <Text size="sm">{String(status.exePath ?? '') || '-'}</Text>
            </div>
          </div>

          <div className="flex flex-col gap-4">
            <Tabs
              className="w-fit max-w-full"
              variant="segmented"
              value={configTab}
              onValueChange={setConfigTab}
              tabs={[
                { value: 'web', label: 'Web 服务' },
                { value: 'grpc', label: 'gRPC 服务' },
              ]}
            />

            {configTab === 'web' && (
              <div className="flex max-w-2xl flex-col gap-4">
                {webConfigChanged && (
                  <Text variant="secondary" size="xs">
                    配置已修改，重启主控（edge-api restart）后生效。
                  </Text>
                )}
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
                    <Textarea
                      label="访问地址（每行一个 host:port）"
                      rows={3}
                      value={accessAddrsText}
                      onChange={(e) => setAccessAddrsText(e.target.value)}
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
                      <ListenAddressEditor
                        label="监听端口"
                        protocol="http"
                        defaultPort="7788"
                        value={(Array.isArray(httpConfig.listen) ? httpConfig.listen : []) as ListenAddress[]}
                        onChange={(next) => setConfigSection('http', { ...httpConfig, listen: next })}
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
                        <ListenAddressEditor
                          label="监听端口"
                          protocol="https"
                          defaultPort="443"
                          value={(Array.isArray(httpsConfig.listen) ? httpsConfig.listen : []) as ListenAddress[]}
                          onChange={(next) => setConfigSection('https', { ...httpsConfig, listen: next })}
                        />
                        <div className="flex flex-col gap-2">
                          <Text size="sm">SSL 证书</Text>
                          {certOptions.length === 0 ? (
                            <Text variant="secondary" size="xs">暂无可选证书</Text>
                          ) : (
                            <div className="flex max-h-48 flex-col gap-2 overflow-y-auto rounded-md border border-kumo-line p-2">
                              {certOptions.map((cert) => (
                                <label key={cert.id} className="flex items-center gap-2 text-sm">
                                  <input
                                    type="checkbox"
                                    checked={certIds.includes(cert.id)}
                                    onChange={(e) =>
                                      setCertIds((prev) =>
                                        e.target.checked ? [...new Set([...prev, cert.id])] : prev.filter((id) => id !== cert.id),
                                      )
                                    }
                                  />
                                  <span>
                                    {cert.name}
                                    {cert.dnsNames && cert.dnsNames.length > 0 ? ` (${cert.dnsNames.join(', ')})` : ''}
                                  </span>
                                </label>
                              ))}
                            </div>
                          )}
                        </div>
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
          </div>
        </div>
      )}
    </div>
  )
}

export function APIMethodStatsPage() {
  const navigate = useNavigate()
  const [items, setItems] = useState<{ id: number; method: string; tag: string; costMs: number; peekMs: number; countCalls: number }[]>([])
  const [method, setMethod] = useState('')
  const [tag, setTag] = useState('')
  const [order, setOrder] = useState('costMs_desc')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [day, setDay] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await api.get<{ items: typeof items; day: string }>('/settings/api/method-stats', {
        method: method || undefined,
        tag: tag || undefined,
        order,
      })
      setItems(res.items)
      setDay(res.day)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载方法耗时统计失败')
    } finally {
      setLoading(false)
    }
  }, [method, tag, order])
  useEffect(() => {
    void load()
  }, [load])

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <PageHeader
        back={
          <Button variant="ghost" size="sm" icon={ArrowLeftIcon} onClick={() => navigate('/settings/master')}>
            返回主控
          </Button>
        }
        title="主控方法耗时统计"
        description={day ? `统计日期：${day}` : '今日方法调用耗时'}
      />
      {error && <ErrorBanner message={error} onRetry={load} />}
      <div className="flex flex-wrap items-center gap-2">
        <Input placeholder="筛选方法..." aria-label="筛选方法" value={method} onChange={(e) => setMethod(e.target.value)} className="w-52" />
        <Input placeholder="筛选标签..." aria-label="筛选标签" value={tag} onChange={(e) => setTag(e.target.value)} className="w-40" />
        <Select
          aria-label="排序方式"
          value={order}
          onValueChange={(v) => setOrder(String(v ?? 'costMs_desc'))}
          items={[
            { value: 'costMs_desc', label: '平均耗时从高到低' },
            { value: 'costMs_asc', label: '平均耗时从低到高' },
            { value: 'peekMs_desc', label: '峰值耗时从高到低' },
            { value: 'peekMs_asc', label: '峰值耗时从低到高' },
            { value: 'countCalls_desc', label: '调用次数从高到低' },
            { value: 'countCalls_asc', label: '调用次数从低到高' },
          ]}
        />
        <Button variant="secondary" onClick={load}>
          刷新
        </Button>
      </div>
      {loading ? (
        <LoadingState />
      ) : items.length === 0 ? (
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
            {items.map((item) => (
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
  )
}
