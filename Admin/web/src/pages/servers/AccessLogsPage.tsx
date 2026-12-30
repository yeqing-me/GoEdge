import { Badge } from '@cloudflare/kumo/components/badge'
import { Button } from '@cloudflare/kumo/components/button'
import { Input, Textarea } from '@cloudflare/kumo/components/input'
import { LayerCard } from '@cloudflare/kumo/components/layer-card'
import { Switch } from '@cloudflare/kumo/components/switch'
import { Table } from '@cloudflare/kumo/components/table'
import { Text } from '@cloudflare/kumo/components/text'
import { useCallback, useEffect, useState } from 'react'
import { IPBoxDialog } from '@/components/IPBoxDialog'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ApiError, api } from '@/api/client'
import { EmptyState, ErrorBanner, FormDialog, LoadingState, PageHeader } from '@/components/common'
import { formatBytes } from '@/lib/format'

interface AccessLogItem {
  requestId: string
  serverId: number
  remoteAddr: string
  host: string
  requestMethod: string
  requestURI: string
  status: number
  bytesSent: number
  requestTime: number
  timeLocal: string
  userAgent: string
}

interface AccessLogResp {
  items: AccessLogItem[]
  hasMore: boolean
  lastRequestId: string
  day: string
}

export function AccessLogsPage() {
  const navigate = useNavigate()
  const { serverId } = useParams()
  const [searchParams] = useSearchParams()
  const [items, setItems] = useState<AccessLogItem[]>([])
  const [hasMore, setHasMore] = useState(false)
  const [lastRequestId, setLastRequestId] = useState('')
  const [day, setDay] = useState('')
  const [domain, setDomain] = useState('')
  const [ip, setIp] = useState('')
  const [keyword, setKeyword] = useState('')
  const [hasError, setHasError] = useState(false)
  const [hasWAF, setHasWAF] = useState(searchParams.get('hasWAF') === '1')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [detail, setDetail] = useState<Record<string, unknown> | null>(null)
  const [ipBoxIP, setIpBoxIP] = useState<string | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)

  const load = useCallback(
    (cursor = '') => {
      setLoading(true)
      setError('')
      api
        .get<AccessLogResp>('/servers/logs', {
          day,
          domain,
          ip,
          keyword,
          serverId: serverId || undefined,
          hasError: hasError ? '1' : undefined,
          hasWAF: hasWAF ? '1' : undefined,
          requestId: cursor || undefined,
          size: 30,
        })
        .then((res) => {
          setItems(res.items)
          setHasMore(res.hasMore)
          setLastRequestId(res.lastRequestId)
        })
        .catch((err) => setError(err instanceof ApiError ? err.message : '加载访问日志失败'))
        .finally(() => setLoading(false))
    },
    [day, domain, ip, keyword, hasError, hasWAF, serverId],
  )

  useEffect(() => {
    load('')
  }, [load])

  async function openDetail(requestId: string) {
    setDetailLoading(true)
    try {
      const res = await api.get<Record<string, unknown>>('/servers/logs/detail', { requestId })
      setDetail(res)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载日志详情失败')
    } finally {
      setDetailLoading(false)
    }
  }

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

      <form
        className="flex flex-wrap items-center gap-3"
        onSubmit={(e) => {
          e.preventDefault()
          load('')
        }}
      >
        <Input
          type="date"
          aria-label="日期"
          value={day}
          onChange={(e) => setDay(e.target.value)}
          className="w-40"
        />
        <Input
          placeholder="域名"
          aria-label="域名"
          value={domain}
          onChange={(e) => setDomain(e.target.value)}
          className="w-44"
        />
        <Input
          placeholder="客户端 IP"
          aria-label="客户端 IP"
          value={ip}
          onChange={(e) => setIp(e.target.value)}
          className="w-40"
        />
        <Input
          placeholder="关键词"
          aria-label="关键词"
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          className="w-44"
        />
        <Switch label="仅错误" checked={hasError} onCheckedChange={setHasError} />
        <Switch label="仅 WAF" checked={hasWAF} onCheckedChange={setHasWAF} />
        <Button type="submit" variant="primary">
          查询
        </Button>
      </form>

      {error && <ErrorBanner message={error} onRetry={() => load('')} />}

      {loading ? (
        <LoadingState />
      ) : items.length === 0 ? (
        <EmptyState title="暂无访问日志" />
      ) : (
        <LayerCard className="p-4">
          <div className="overflow-x-auto">
            <Table>
              <Table.Header>
                <Table.Row>
                  <Table.Head className="w-20">状态</Table.Head>
                  <Table.Head className="w-36">客户端 IP</Table.Head>
                  <Table.Head>请求</Table.Head>
                  <Table.Head className="w-24">大小</Table.Head>
                  <Table.Head className="w-24">耗时</Table.Head>
                  <Table.Head className="w-44">时间</Table.Head>
                  <Table.Head className="w-20">操作</Table.Head>
                </Table.Row>
              </Table.Header>
              <Table.Body>
                {items.map((item) => (
                  <Table.Row key={item.requestId}>
                    <Table.Cell>
                      <Badge variant={item.status >= 400 ? 'error' : item.status >= 300 ? 'beta' : 'success'}>
                        {item.status}
                      </Badge>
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
                      </div>
                    </Table.Cell>
                    <Table.Cell>
                      <Text variant="secondary" size="xs">
                        {formatBytes(item.bytesSent)}
                      </Text>
                    </Table.Cell>
                    <Table.Cell>
                      <Text variant="secondary" size="xs">
                        {(item.requestTime * 1000).toFixed(0)}ms
                      </Text>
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
          </div>
          {hasMore && (
            <div className="flex justify-end pt-3">
              <Button variant="secondary" size="sm" onClick={() => load(lastRequestId)}>
                下一页
              </Button>
            </div>
          )}
        </LayerCard>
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
        <Textarea
          aria-label="访问日志详情 JSON"
          rows={22}
          readOnly
          value={detail ? JSON.stringify(detail, null, 2) : ''}
        />
      </FormDialog>
    </div>
  )
}