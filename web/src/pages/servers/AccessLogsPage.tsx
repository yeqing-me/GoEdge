import { Badge } from '@cloudflare/kumo/components/badge'
import { Button } from '@cloudflare/kumo/components/button'
import { Input, Textarea } from '@cloudflare/kumo/components/input'
import { Select } from '@cloudflare/kumo/components/select'
import { Switch } from '@cloudflare/kumo/components/switch'
import { Tabs } from '@cloudflare/kumo/components/tabs'
import { Table } from '@/components/common/Table'
import { Text } from '@cloudflare/kumo/components/text'
import { useCallback, useEffect, useState } from 'react'
import { IPBoxDialog } from '@/components/IPBoxDialog'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ApiError, api, type PagedResult } from '@/api/client'
import { EmptyState, ErrorBanner, FormDialog, LoadingState, PageHeader } from '@/components/common'
import { formatBytes } from '@/lib/format'

interface AccessLogItem {
  requestId: string
  serverId: number
  serverName?: string
  nodeId: number
  nodeName?: string
  clusterId?: number
  clusterName?: string
  remoteAddr: string
  host: string
  requestMethod: string
  requestURI: string
  requestPath?: string
  status: number
  statusMessage?: string
  bytesSent: number
  requestTime: number
  timeLocal: string
  userAgent: string
  originAddress?: string
  originStatus?: number
  errors?: string[]
  firewallPolicyId?: number
  firewallRuleGroupId?: number
  firewallRuleSetId?: number
  firewallRuleId?: number
  firewallActions?: string[]
  tags?: string[]
}

interface AccessLogResp {
  items: AccessLogItem[]
  hasMore: boolean
  lastRequestId: string
  day: string
}

type JsonObject = Record<string, unknown>

function todayInput() {
  const date = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function HeadersBlock({ headers }: { headers?: Record<string, string[]> }) {
  const entries = Object.entries(headers ?? {})
  if (entries.length === 0) {
    return (
      <Text variant="secondary" size="sm">
        无
      </Text>
    )
  }
  return (
    <div className="flex flex-col gap-1 font-mono text-xs">
      {entries.map(([name, values]) => (
        <div key={name} className="break-all">
          <span className="text-kumo-subtle">{name}:</span> {Array.isArray(values) ? values.join(', ') : String(values)}
        </div>
      ))}
    </div>
  )
}

function DetailField({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <Text variant="secondary" size="xs">
        {label}
      </Text>
      <div className="text-sm text-kumo-default break-all">{children}</div>
    </div>
  )
}

export function AccessLogsPage() {
  const navigate = useNavigate()
  const { serverId } = useParams()
  const [searchParams] = useSearchParams()
  const [items, setItems] = useState<AccessLogItem[]>([])
  const [hasMore, setHasMore] = useState(false)
  const [lastRequestId, setLastRequestId] = useState('')
  const [cursorStack, setCursorStack] = useState<string[]>([''])
  const [mode, setMode] = useState<'live' | 'today' | 'history'>('today')
  const [dayInput, setDayInput] = useState('')
  const [hourFrom, setHourFrom] = useState('')
  const [hourTo, setHourTo] = useState('')
  const [clusterId, setClusterId] = useState('0')
  const [nodeId, setNodeId] = useState('0')
  const [partition, setPartition] = useState('')
  const [partitions, setPartitions] = useState<number[]>([])
  const [domain, setDomain] = useState('')
  const [ip, setIp] = useState('')
  const [keyword, setKeyword] = useState('')
  const [hasError, setHasError] = useState(false)
  const [hasWAF, setHasWAF] = useState(searchParams.get('hasWAF') === '1')
  const [autoRefresh, setAutoRefresh] = useState(false)
  const [size, setSize] = useState('30')
  const [hasLogs, setHasLogs] = useState<boolean | null>(null)
  const [clusters, setClusters] = useState<{ id: number; name: string }[]>([])
  const [nodes, setNodes] = useState<{ id: number; name: string }[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [detail, setDetail] = useState<JsonObject | null>(null)
  const [ipBoxIP, setIpBoxIP] = useState<string | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)

  const effectiveDay = mode === 'history' && dayInput ? dayInput : todayInput()

  useEffect(() => {
    if (!serverId) {
      api
        .get<PagedResult<{ id: number; name: string }>>('/clusters', { page: 1, size: 100 })
        .then((res) => setClusters(res.items))
        .catch(() => {})
    }
  }, [serverId])

  useEffect(() => {
    if (Number(clusterId) > 0) {
      api
        .get<PagedResult<{ id: number; name: string }>>(`/clusters/${clusterId}/nodes`, { page: 1, size: 200 })
        .then((res) => setNodes(res.items))
        .catch(() => setNodes([]))
    } else {
      setNodes([])
    }
  }, [clusterId])

  const load = useCallback(
    (cursor = '') => {
      setLoading(true)
      setError('')
      api
        .get<AccessLogResp>('/servers/logs', {
          day: effectiveDay,
          hourFrom,
          hourTo,
          clusterId: Number(clusterId) || undefined,
          nodeId: Number(nodeId) || undefined,
          partition: partition || undefined,
          domain,
          ip,
          keyword,
          serverId: serverId || undefined,
          hasError: hasError ? '1' : undefined,
          hasWAF: hasWAF ? '1' : undefined,
          requestId: cursor || undefined,
          size: Number(size) || 30,
        })
        .then((res) => {
          setItems(res.items)
          setHasMore(res.hasMore)
          setLastRequestId(res.lastRequestId)
        })
        .catch((err) => setError(err instanceof ApiError ? err.message : '加载访问日志失败'))
        .finally(() => setLoading(false))
    },
    [effectiveDay, hourFrom, hourTo, clusterId, nodeId, partition, domain, ip, keyword, hasError, hasWAF, serverId, size],
  )

  useEffect(() => {
    setCursorStack([''])
    load('')
  }, [load])

  useEffect(() => {
    if (mode !== 'live' || !autoRefresh) return
    const timer = window.setInterval(() => {
      setCursorStack([''])
      load('')
    }, 5000)
    return () => window.clearInterval(timer)
  }, [mode, autoRefresh, load])

  useEffect(() => {
    api
      .get<{ partitions?: number[] }>('/servers/logs/partitions', { day: effectiveDay })
      .then((res) => setPartitions(res.partitions ?? []))
      .catch(() => setPartitions([]))
    api
      .get<{ hasLogs?: boolean }>('/servers/logs/has-logs', {
        day: effectiveDay,
        hour: hourFrom,
        clusterId: Number(clusterId) || undefined,
        nodeId: Number(nodeId) || undefined,
        serverId: serverId || undefined,
      })
      .then((res) => setHasLogs(Boolean(res.hasLogs)))
      .catch(() => setHasLogs(null))
  }, [effectiveDay, hourFrom, clusterId, nodeId, serverId])

  async function openDetail(requestId: string) {
    setDetailLoading(true)
    try {
      const res = await api.get<JsonObject>('/servers/logs/detail', { requestId })
      setDetail(res)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载日志详情失败')
    } finally {
      setDetailLoading(false)
    }
  }

  function nextPage() {
    const next = [...cursorStack, lastRequestId]
    setCursorStack(next)
    load(lastRequestId)
  }
  function prevPage() {
    if (cursorStack.length <= 1) return
    const next = cursorStack.slice(0, -1)
    setCursorStack(next)
    load(next[next.length - 1] || '')
  }

  const detailErrors = Array.isArray(detail?.errors) ? (detail?.errors as string[]) : []
  const detailFirewallActions = Array.isArray(detail?.firewallActions) ? (detail?.firewallActions as string[]) : []

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <PageHeader
        title="访问日志"
        description="检索网站 HTTP/HTTPS 实时与历史访问日志"
        actions={
          <Button variant="secondary" size="sm" onClick={() => navigate('/servers/logs/settings')}>
            日志设置
          </Button>
        }
      />

      <Tabs
        className="w-fit max-w-full"
        variant="segmented"
        value={mode}
        onValueChange={(v) => setMode(v as 'live' | 'today' | 'history')}
        tabs={[
          { value: 'live', label: '实时' },
          { value: 'today', label: '今天' },
          { value: 'history', label: '历史' },
        ]}
      />

      <form
        className="flex flex-wrap items-center gap-3"
        onSubmit={(e) => {
          e.preventDefault()
          setCursorStack([''])
          load('')
        }}
      >
        {mode === 'history' && (
          <Input type="date" aria-label="日期" value={dayInput} onChange={(e) => setDayInput(e.target.value)} className="w-40" />
        )}
        <Input placeholder="开始小时（00-23）" aria-label="开始小时" value={hourFrom} onChange={(e) => setHourFrom(e.target.value)} className="w-36" />
        <Input placeholder="结束小时（00-23）" aria-label="结束小时" value={hourTo} onChange={(e) => setHourTo(e.target.value)} className="w-36" />
        {!serverId && (
          <>
            <Select
              aria-label="集群"
              value={clusterId}
              onValueChange={(v) => {
                setClusterId(String(v ?? '0'))
                setNodeId('0')
              }}
              items={[{ value: '0', label: '全部集群' }, ...clusters.map((c) => ({ value: String(c.id), label: c.name }))]}
            />
            <Select
              aria-label="节点"
              value={nodeId}
              onValueChange={(v) => setNodeId(String(v ?? '0'))}
              items={[{ value: '0', label: '全部节点' }, ...nodes.map((n) => ({ value: String(n.id), label: n.name }))]}
            />
          </>
        )}
        {partitions.length > 0 && (
          <Select
            aria-label="分区"
            value={partition}
            onValueChange={(v) => setPartition(String(v ?? ''))}
            items={[{ value: '', label: '全部分区' }, ...partitions.map((p) => ({ value: String(p), label: `分区 ${p}` }))]}
          />
        )}
        <Input placeholder="域名" aria-label="域名" value={domain} onChange={(e) => setDomain(e.target.value)} className="w-40" />
        <Input placeholder="客户端 IP" aria-label="客户端 IP" value={ip} onChange={(e) => setIp(e.target.value)} className="w-36" />
        <Input placeholder="路径、UserAgent、请求ID等..." aria-label="关键词" value={keyword} onChange={(e) => setKeyword(e.target.value)} className="w-56" />
        <Select
          aria-label="每页条数"
          value={size}
          onValueChange={(v) => setSize(String(v ?? '30'))}
          items={[
            { value: '20', label: '20 条' },
            { value: '30', label: '30 条' },
            { value: '50', label: '50 条' },
            { value: '100', label: '100 条' },
          ]}
        />
        <Switch label="仅错误" checked={hasError} onCheckedChange={setHasError} />
        <Switch label="仅 WAF" checked={hasWAF} onCheckedChange={setHasWAF} />
        <Switch label="自动刷新" checked={autoRefresh} onCheckedChange={setAutoRefresh} />
        <Button type="submit" variant="primary">
          查询
        </Button>
      </form>

      <details className="text-xs text-kumo-subtle">
        <summary className="cursor-pointer">关键词说明</summary>
        <div className="mt-2 flex flex-col gap-1">
          <span>一些特殊的关键词：</span>
          <span>单个状态码：status:200</span>
          <span>状态码范围：status:500-504</span>
          <span>查询IP：ip:192.168.1.100</span>
          <span>查询URL：https://goedge.cloud/docs</span>
          <span>查询路径部分：requestPath:/hello/world</span>
          <span>查询协议版本：proto:HTTP/1.1</span>
          <span>协议：scheme:http</span>
          <span>请求方法：method:POST</span>
          <span>请求来源：referer:example.com</span>
        </div>
      </details>

      {hasLogs === false && !loading && items.length === 0 && (
        <Text variant="secondary" size="sm">
          当前条件下没有访问日志
        </Text>
      )}
      {error && <ErrorBanner message={error} onRetry={() => load('')} />}

      {loading ? (
        <LoadingState />
      ) : items.length === 0 ? (
        <EmptyState title="暂无访问日志" />
      ) : (
        <>
          <Table>
            <Table.Header>
              <Table.Row>
                <Table.Head className="w-20">状态</Table.Head>
                <Table.Head className="w-32">客户端 IP</Table.Head>
                <Table.Head>请求</Table.Head>
                {!serverId && <Table.Head>网站</Table.Head>}
                <Table.Head>节点 / 集群</Table.Head>
                <Table.Head>源站</Table.Head>
                <Table.Head className="w-20">大小</Table.Head>
                <Table.Head className="w-20">耗时</Table.Head>
                <Table.Head className="w-40">时间</Table.Head>
                <Table.Head className="w-20">操作</Table.Head>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {items.map((item) => (
                <Table.Row key={item.requestId}>
                  <Table.Cell>
                    <div className="flex flex-col gap-1">
                      <Badge variant={item.status >= 400 ? 'error' : item.status >= 300 ? 'beta' : 'success'}>{item.status}</Badge>
                      {item.firewallRuleSetId ? <Badge variant="secondary">WAF</Badge> : null}
                    </div>
                  </Table.Cell>
                  <Table.Cell>
                    <button
                      type="button"
                      className="text-left text-xs underline-offset-2 hover:underline"
                      onClick={() => setIpBoxIP(item.remoteAddr)}
                    >
                      {item.remoteAddr}
                    </button>
                  </Table.Cell>
                  <Table.Cell>
                    <div className="flex flex-col gap-0.5">
                      <Text size="xs">
                        {item.requestMethod} {item.host}
                        {item.requestURI}
                      </Text>
                      <Text variant="secondary" size="xs">
                        {item.userAgent}
                      </Text>
                      {(item.errors?.length ?? 0) > 0 && (
                        <Text variant="error" size="xs">
                          {item.errors?.[0]}
                        </Text>
                      )}
                    </div>
                  </Table.Cell>
                  {!serverId && (
                    <Table.Cell>
                      {item.serverId > 0 ? (
                        <button
                          type="button"
                          className="text-left text-xs text-kumo-brand hover:underline"
                          onClick={() => navigate(`/servers/${item.serverId}`)}
                        >
                          {item.serverName || `#${item.serverId}`}
                        </button>
                      ) : (
                        '-'
                      )}
                    </Table.Cell>
                  )}
                  <Table.Cell>
                    {item.nodeId > 0 ? (
                      <button
                        type="button"
                        className="text-left text-xs text-kumo-brand hover:underline"
                        onClick={() => item.clusterId && navigate(`/clusters/${item.clusterId}/nodes/${item.nodeId}`)}
                      >
                        {item.nodeName || `节点 #${item.nodeId}`}
                        {item.clusterName ? ` / ${item.clusterName}` : ''}
                      </button>
                    ) : (
                      '-'
                    )}
                  </Table.Cell>
                  <Table.Cell>
                    <Text variant="secondary" size="xs">
                      {item.originAddress || '-'}
                      {item.originStatus ? ` (${item.originStatus})` : ''}
                    </Text>
                  </Table.Cell>
                  <Table.Cell>
                    <Text variant="secondary" size="xs">
                      {formatBytes(item.bytesSent)}
                    </Text>
                  </Table.Cell>
                  <Table.Cell>
                    <div className="flex flex-col gap-0.5">
                      <Text variant="secondary" size="xs">
                        {(item.requestTime * 1000).toFixed(0)}ms
                      </Text>
                      {item.requestTime > 1 && <Badge variant="beta">慢查询</Badge>}
                    </div>
                  </Table.Cell>
                  <Table.Cell>
                    <Text variant="secondary" size="xs">
                      {item.timeLocal}
                    </Text>
                  </Table.Cell>
                  <Table.Cell>
                    <Button variant="ghost" size="sm" loading={detailLoading} onClick={() => void openDetail(item.requestId)}>
                      详情
                    </Button>
                  </Table.Cell>
                </Table.Row>
              ))}
            </Table.Body>
          </Table>
          <div className="flex items-center justify-between">
            <Button variant="secondary" size="sm" disabled={cursorStack.length <= 1} onClick={prevPage}>
              上一页
            </Button>
            <Button variant="secondary" size="sm" disabled={!hasMore} onClick={nextPage}>
              下一页
            </Button>
          </div>
        </>
      )}
      <IPBoxDialog ip={ipBoxIP ?? ''} open={ipBoxIP !== null} onOpenChange={(open) => !open && setIpBoxIP(null)} />
      <FormDialog
        open={detail !== null}
        onOpenChange={(open) => !open && setDetail(null)}
        title="访问日志详情"
        submitText="关闭"
        size="lg"
        onSubmit={() => setDetail(null)}
      >
        {detail && (
          <div className="flex max-h-[70vh] flex-col gap-4 overflow-y-auto">
            <section className="grid grid-cols-1 gap-3 border-b border-kumo-line pb-4 sm:grid-cols-2">
              <DetailField label="请求 ID">{String(detail.requestId ?? '-')}</DetailField>
              <DetailField label="时间">{String(detail.timeLocal ?? detail.timeISO8601 ?? '-')}</DetailField>
              <DetailField label="状态">
                {String(detail.status ?? '')} {String(detail.statusMessage ?? '')}
              </DetailField>
              <DetailField label="耗时">{detail.requestTime !== undefined ? `${(Number(detail.requestTime) * 1000).toFixed(1)} ms` : '-'}</DetailField>
              <DetailField label="客户端 IP">
                <button type="button" className="text-kumo-brand hover:underline" onClick={() => setIpBoxIP(String(detail.remoteAddr ?? ''))}>
                  {String(detail.remoteAddr ?? '-')}
                </button>
                {detail.rawRemoteAddr ? ` (${String(detail.rawRemoteAddr)})` : ''}
              </DetailField>
              <DetailField label="请求">
                {String(detail.requestMethod ?? '')} {String(detail.scheme ?? '')}://{String(detail.host ?? '')}
                {String(detail.requestURI ?? '')}
              </DetailField>
              <DetailField label="协议 / 路径">{String(detail.proto ?? '')} · {String(detail.requestPath ?? '-')}</DetailField>
              <DetailField label="响应大小">
                {formatBytes(Number(detail.bytesSent ?? 0))}
                {detail.bodyBytesSent !== undefined ? `（Body ${formatBytes(Number(detail.bodyBytesSent))}）` : ''}
              </DetailField>
              <DetailField label="网站">{String(detail.serverName || detail.serverId || '-')}</DetailField>
              <DetailField label="节点">{String(detail.nodeName || detail.nodeId || '-')}</DetailField>
              <DetailField label="源站">
                {String(detail.originAddress || '-')} {detail.originStatus ? `(${String(detail.originStatus)})` : ''}
              </DetailField>
              <DetailField label="Content-Type">{String(detail.contentType || '-')}</DetailField>
              <DetailField label="Referer">{String(detail.referer || '-')}</DetailField>
              <DetailField label="User-Agent">{String(detail.userAgent || '-')}</DetailField>
            </section>
            {detailErrors.length > 0 && (
              <section className="flex flex-col gap-2 border-b border-kumo-line pb-4">
                <Text variant="heading" as="h3">错误信息</Text>
                {detailErrors.map((err, index) => (
                  <Text key={index} variant="error" size="sm">{err}</Text>
                ))}
              </section>
            )}
            {(detail.firewallPolicyId || detail.firewallRuleSetId || detailFirewallActions.length > 0) && (
              <section className="flex flex-col gap-2 border-b border-kumo-line pb-4">
                <Text variant="heading" as="h3">WAF 信息</Text>
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <DetailField label="策略 ID">{String(detail.firewallPolicyId || '-')}</DetailField>
                  <DetailField label="规则分组 ID">{String(detail.firewallRuleGroupId || '-')}</DetailField>
                  <DetailField label="规则集 ID">{String(detail.firewallRuleSetId || '-')}</DetailField>
                  <DetailField label="规则 ID">{String(detail.firewallRuleId || '-')}</DetailField>
                </div>
                {detailFirewallActions.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {detailFirewallActions.map((action, index) => (
                      <Badge key={index} variant="secondary">{action}</Badge>
                    ))}
                  </div>
                )}
              </section>
            )}
            <section className="flex flex-col gap-2 border-b border-kumo-line pb-4">
              <Text variant="heading" as="h3">请求 Headers</Text>
              <HeadersBlock headers={detail.header as Record<string, string[]>} />
            </section>
            <section className="flex flex-col gap-2 border-b border-kumo-line pb-4">
              <Text variant="heading" as="h3">响应 Headers</Text>
              <HeadersBlock headers={detail.sentHeader as Record<string, string[]>} />
            </section>
            <section className="grid grid-cols-1 gap-3 border-b border-kumo-line pb-4 sm:grid-cols-2">
              <DetailField label="查询参数">{String(detail.args || detail.queryString || '-')}</DetailField>
              <DetailField label="Cookie">
                {detail.cookie ? JSON.stringify(detail.cookie) : '-'}
              </DetailField>
              <DetailField label="请求体">
                {detail.requestBody ? (
                  <Textarea aria-label="请求体" rows={5} readOnly value={String(detail.requestBody)} className="font-mono" />
                ) : (
                  '-'
                )}
              </DetailField>
              <DetailField label="Attrs">
                {detail.attrs ? (
                  <Textarea aria-label="Attrs" rows={5} readOnly value={JSON.stringify(detail.attrs, null, 2)} className="font-mono" />
                ) : (
                  '-'
                )}
              </DetailField>
            </section>
            <details>
              <summary className="cursor-pointer text-sm text-kumo-subtle">原始 JSON</summary>
              <Textarea aria-label="访问日志详情 JSON" rows={12} readOnly value={JSON.stringify(detail, null, 2)} className="mt-2 font-mono" />
            </details>
          </div>
        )}
      </FormDialog>
    </div>
  )
}
