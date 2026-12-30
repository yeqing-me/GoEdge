import { Badge } from '@cloudflare/kumo/components/badge'
import { Button } from '@cloudflare/kumo/components/button'
import { ClipboardText } from '@cloudflare/kumo/components/clipboard-text'
import { Input, Textarea } from '@cloudflare/kumo/components/input'
import { Select } from '@cloudflare/kumo/components/select'
import { Table } from '@/components/common/Table'
import { Tabs } from '@cloudflare/kumo/components/tabs'
import { Text } from '@cloudflare/kumo/components/text'
import { ArrowLeft as ArrowLeftIcon, RotateCw as ArrowClockwiseIcon } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ApiError, api, type PagedResult } from '@/api/client'
import { ConfigForm, parseObject } from '@/components/ConfigForm'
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

function downloadText(filename: string, content: string) {
  const blob = new Blob([content], { type: 'text/yaml' })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = filename
  link.click()
  URL.revokeObjectURL(link.href)
}

export function APINodeDetailPage() {
  const { nodeId = '', section = 'overview' } = useParams()
  const navigate = useNavigate()
  const base = `/settings/api/nodes/${nodeId}`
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
  const [install, setInstall] = useState<{ uniqueId: string; secret: string; dbConfig: string; apiConfig?: string } | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const load = useCallback(async () => {
    if (!nodeId) return
    setLoading(true)
    setError('')
    try {
      if (section === 'overview' || section === 'update') {
        const detail = await api.get<APINodeDetail>(`/settings/api-nodes/${nodeId}`)
        setNode(detail)
        setEditConfig({
          name: detail.name,
          description: detail.description || '',
          isOn: detail.isOn,
          isPrimary: detail.isPrimary,
          restIsOn: detail.restIsOn,
          http: detail.http ?? {},
          https: detail.https ?? {},
          restHttp: detail.restHttp ?? {},
          restHttps: detail.restHttps ?? {},
          accessAddrsConfig: detail.accessAddrsConfig ?? [],
        })
        setAccessAddrsText((detail.accessAddrs ?? []).join('\n'))
        setCertIds(detail.certIds ?? [])
      }
      if (section === 'update') {
        const res = await api.get<{ items: CertOption[] }>('/settings/api-nodes/cert-options')
        setCertOptions(res.items ?? [])
      }
      if (section === 'logs') {
        setLogs(
          await api.get<PagedResult<APINodeLog>>(`/settings/api-nodes/${nodeId}/logs`, {
            page: logPage,
            size: logPageSize,
            level: logLevel || undefined,
            keyword: logKeyword || undefined,
            dayFrom: logDayFrom || undefined,
            dayTo: logDayTo || undefined,
          }),
        )
      }
      if (section === 'install') {
        setInstall(
          await api.get<{ uniqueId: string; secret: string; dbConfig: string; apiConfig?: string }>(
            `/settings/api-nodes/${nodeId}/install`,
          ),
        )
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载 API节点失败')
    } finally {
      setLoading(false)
    }
  }, [nodeId, section, logPage, logPageSize, logLevel, logKeyword, logDayFrom, logDayTo])
  useEffect(() => {
    void load()
  }, [load])

  async function save() {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const accessAddrsConfig = accessAddrsText
        .split(/\n+/)
        .map((s) => s.trim())
        .filter(Boolean)
        .map((addr) => {
          const idx = addr.lastIndexOf(':')
          if (idx > 0) {
            return { protocol: 'http', host: addr.slice(0, idx), portRange: addr.slice(idx + 1) }
          }
          return { protocol: 'http', host: addr, portRange: '8001' }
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
      setNotice('保存成功')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }
  async function upgrade() {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.post(`/settings/api-nodes/${nodeId}/upgrade`)
      setNotice('正在检查升级结果...')
      let ok = false
      for (let i = 0; i < 30; i++) {
        await new Promise((resolve) => window.setTimeout(resolve, 2000))
        const res = await api.post<{ isOk: boolean }>(`/settings/api-nodes/${nodeId}/upgrade-check`)
        if (res.isOk) {
          ok = true
          break
        }
      }
      setNotice(ok ? 'API节点升级成功' : '升级已提交，但节点版本尚未更新，请稍后刷新确认')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '升级失败')
    } finally {
      setSaving(false)
    }
  }

  const status = node ? parseObject(node.status) : {}
  const httpConfig = parseObject(editConfig.http)
  const httpsConfig = parseObject(editConfig.https)
  const restHttpConfig = parseObject(editConfig.restHttp)
  const restHttpsConfig = parseObject(editConfig.restHttps)
  const setConfigSection = (key: string, value: JsonObject) => setEditConfig({ ...editConfig, [key]: value })

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <PageHeader
        back={
          <Button variant="ghost" size="sm" icon={ArrowLeftIcon} onClick={() => navigate('/settings/api')}>
            返回 API节点
          </Button>
        }
        title={node?.name || `API节点 #${nodeId}`}
        description={status.buildVersion ? `v${String(status.buildVersion)}` : undefined}
      />
      <Tabs className="w-fit max-w-full"
        variant="underline"
        value={section}
        onValueChange={(value) => navigate(value === 'overview' ? base : `${base}/${value}`)}
        tabs={[
          { value: 'overview', label: '概述' },
          { value: 'update', label: '修改配置' },
          { value: 'logs', label: '运行日志' },
          { value: 'install', label: '安装节点' },
        ]}
      />
      {error && <ErrorBanner message={error} onRetry={load} />}
      {notice && <SuccessBanner message={notice} />}

      {section === 'overview' && (
        <div className="flex flex-col gap-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Text variant="heading" size="lg" as="h2">
              API节点概述
            </Text>
            {node && (
              <div className="flex gap-2">
                <Button variant="secondary" size="sm" icon={ArrowClockwiseIcon} onClick={load}>
                  刷新
                </Button>
                <Button variant="secondary" size="sm" loading={saving} onClick={upgrade}>
                  远程升级
                </Button>
              </div>
            )}
          </div>
          {loading && !node ? (
            <LoadingState />
          ) : node ? (
            <>
              <div className="grid grid-cols-2 gap-4 border-t border-kumo-line pt-5 sm:grid-cols-4">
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
                    主节点
                  </Text>
                  <Badge variant={node.isPrimary ? 'primary' : 'secondary'}>{node.isPrimary ? '是' : '否'}</Badge>
                </div>
                <div className="flex flex-col gap-1">
                  <Text variant="secondary" size="xs">
                    启用状态
                  </Text>
                  <Badge variant={node.isOn ? 'success' : 'secondary'}>{node.isOn ? '启用' : '停用'}</Badge>
                </div>
                <div className="flex flex-col gap-1 sm:col-span-2">
                  <Text variant="secondary" size="xs">
                    监听端口
                  </Text>
                  <Text size="sm">{(node.listens ?? []).map((l) => l.address).join(', ') || '-'}</Text>
                </div>
                <div className="flex flex-col gap-1">
                  <Text variant="secondary" size="xs">
                    REST API
                  </Text>
                  <Badge variant={node.restIsOn ? 'success' : 'secondary'}>{node.restIsOn ? '已启用' : '未启用'}</Badge>
                </div>
                <div className="flex flex-col gap-1 sm:col-span-2">
                  <Text variant="secondary" size="xs">
                    GRPC 访问地址
                  </Text>
                  <div className="flex flex-wrap gap-1.5">
                    {(node.accessAddrs ?? []).map((addr) => (
                      <Badge key={addr} variant="secondary">
                        {addr}
                      </Badge>
                    ))}
                  </div>
                </div>
                <div className="flex flex-col gap-1 sm:col-span-2">
                  <Text variant="secondary" size="xs">
                    HTTP 访问地址
                  </Text>
                  <div className="flex flex-wrap gap-1.5">
                    {(node.restAccessAddrs ?? []).length === 0 ? (
                      <Text variant="secondary" size="sm">-</Text>
                    ) : (
                      (node.restAccessAddrs ?? []).map((addr) => (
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
              {node.description && (
                <Text variant="secondary" size="sm">
                  {node.description}
                </Text>
              )}
            </>
          ) : null}
        </div>
      )}

      {section === 'update' && (
        <div className="flex flex-col gap-5">
          <Text variant="heading" size="lg" as="h2">
            修改 API节点
          </Text>
          {loading && !node ? (
            <LoadingState />
          ) : (
            <>
              <div className="max-w-2xl border-t border-kumo-line pt-5">
                <ConfigForm
                  value={editConfig}
                  onChange={setEditConfig}
                  fields={[
                    { path: 'name', label: '节点名称', description: 'API节点名称。' },
                    { path: 'description', label: '描述' },
                    { path: 'isOn', label: '启用当前节点', type: 'switch' },
                    { path: 'isPrimary', label: '主节点', type: 'switch', description: '设置为主节点后，主要的后台任务会在此节点上运行。' },
                    { path: 'restIsOn', label: '开启HTTP API端口', type: 'switch', description: '启用后用户可以通过HTTP API调用服务接口。' },
                    { path: 'http.isOn', label: '启用HTTP监听', type: 'switch', description: '通过GRPC访问API节点进程监听的网络端口。' },
                    { path: 'https.isOn', label: '启用HTTPS监听', type: 'switch' },
                    { path: 'restHttp.isOn', label: '启用HTTP API监听端口', type: 'switch', description: 'HTTP API节点进程监听的网络端口，需要和当前节点的GRPC端口不同。' },
                    { path: 'restHttps.isOn', label: '启用HTTPS API监听端口', type: 'switch' },
                  ]}
                  jsonRows={0}
                />
              </div>
              <div className="flex max-w-2xl flex-col gap-4">
                <Textarea
                  label="GRPC访问地址（每行一个，格式 host:port）"
                  rows={3}
                  value={accessAddrsText}
                  onChange={(e) => setAccessAddrsText(e.target.value)}
                />
                <ListenAddressEditor
                  label="GRPC监听端口"
                  protocol="http"
                  defaultPort="8001"
                  value={(Array.isArray(httpConfig.listen) ? httpConfig.listen : []) as ListenAddress[]}
                  onChange={(next) => setConfigSection('http', { ...httpConfig, listen: next })}
                />
                <ListenAddressEditor
                  label="GRPC HTTPS监听端口"
                  protocol="https"
                  defaultPort="443"
                  value={(Array.isArray(httpsConfig.listen) ? httpsConfig.listen : []) as ListenAddress[]}
                  onChange={(next) => setConfigSection('https', { ...httpsConfig, listen: next })}
                />
                {Boolean(editConfig.restIsOn) && (
                  <>
                    <ListenAddressEditor
                      label="HTTP API监听端口"
                      protocol="http"
                      defaultPort="8002"
                      value={(Array.isArray(restHttpConfig.listen) ? restHttpConfig.listen : []) as ListenAddress[]}
                      onChange={(next) => setConfigSection('restHttp', { ...restHttpConfig, listen: next })}
                    />
                    <ListenAddressEditor
                      label="HTTPS API监听端口"
                      protocol="https"
                      defaultPort="443"
                      value={(Array.isArray(restHttpsConfig.listen) ? restHttpsConfig.listen : []) as ListenAddress[]}
                      onChange={(next) => setConfigSection('restHttps', { ...restHttpsConfig, listen: next })}
                    />
                  </>
                )}
                <div className="flex flex-col gap-2">
                  <Text size="sm">HTTPS证书</Text>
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
              <div>
                <Button variant="primary" loading={saving} onClick={save}>
                  保存
                </Button>
              </div>
            </>
          )}
        </div>
      )}

      {section === 'logs' && (
        <div className="flex flex-col gap-5">
          <Text variant="heading" size="lg" as="h2">
            运行日志
          </Text>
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
      )}

      {section === 'install' && (
        <div className="flex flex-col gap-5">
          <Text variant="heading" size="lg" as="h2">
            安装 API节点
          </Text>
          {loading ? (
            <LoadingState />
          ) : install ? (
            <>
              <ol className="flex list-decimal flex-col gap-1 border-t border-kumo-line pt-5 text-sm text-kumo-default">
                <li>按照下面的配置信息替换 configs/api.yaml 内容；如果文件不存在，请先创建</li>
                <li>按照下面的配置信息替换 configs/db.yaml 内容；如果文件不存在，请先创建</li>
                <li>使用 bin/edge-api start 启动节点</li>
                <li>可以在 logs/run.log 中查看启动是否有异常</li>
                <li>配置修改后，使用 bin/edge-api restart 重启节点</li>
              </ol>
              <div className="flex flex-col gap-2">
                <Text variant="secondary" size="xs">
                  Unique ID
                </Text>
                <ClipboardText text={install.uniqueId} />
              </div>
              <div className="flex flex-col gap-2">
                <Text variant="secondary" size="xs">
                  Secret
                </Text>
                <ClipboardText text={install.secret} />
              </div>
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <Text variant="secondary" size="xs">
                    API节点配置 (api.yaml)
                  </Text>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => downloadText('api.yaml', install.apiConfig || `nodeId: "${install.uniqueId}"\nsecret: "${install.secret}"\n`)}
                  >
                    下载 api.yaml
                  </Button>
                </div>
                <Textarea
                  aria-label="API节点配置"
                  rows={4}
                  value={install.apiConfig || `nodeId: "${install.uniqueId}"\nsecret: "${install.secret}"\n`}
                  readOnly
                />
              </div>
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <Text variant="secondary" size="xs">
                    本地数据库配置 (db.yaml)
                  </Text>
                  <Button variant="secondary" size="sm" onClick={() => downloadText('db.yaml', install.dbConfig)}>
                    下载 db.yaml
                  </Button>
                </div>
                <Textarea aria-label="数据库配置" rows={8} value={install.dbConfig} readOnly />
              </div>
              <div>
                <Button variant="secondary" loading={saving} onClick={upgrade}>
                  远程升级此节点
                </Button>
              </div>
            </>
          ) : null}
        </div>
      )}

      {!['overview', 'update', 'logs', 'install'].includes(section) && (
        <div className="flex flex-col gap-3">
          <Text variant="heading" size="lg" as="h2">
            未找到页面
          </Text>
          <Button variant="secondary" onClick={() => navigate(base)}>
            返回概述
          </Button>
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
          <Button variant="ghost" size="sm" icon={ArrowLeftIcon} onClick={() => navigate('/settings/api')}>
            返回 API节点
          </Button>
        }
        title="API 方法耗时统计"
        description={day ? `统计日期：${day}` : '今日 API 方法调用耗时'}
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
