import { Badge } from '@cloudflare/kumo/components/badge'
import { Button } from '@cloudflare/kumo/components/button'
import { Input } from '@cloudflare/kumo/components/input'
import { LayerCard } from '@cloudflare/kumo/components/layer-card'
import { Switch } from '@cloudflare/kumo/components/switch'
import { Table } from '@cloudflare/kumo/components/table'
import { Text } from '@cloudflare/kumo/components/text'
import { useCallback, useEffect, useState } from 'react'
import { ApiError, api } from '@/api/client'
import { EmptyState, ErrorBanner, LoadingState, PageHeader } from '@/components/common'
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
  const [items, setItems] = useState<AccessLogItem[]>([])
  const [hasMore, setHasMore] = useState(false)
  const [lastRequestId, setLastRequestId] = useState('')
  const [day, setDay] = useState('')
  const [domain, setDomain] = useState('')
  const [ip, setIp] = useState('')
  const [keyword, setKeyword] = useState('')
  const [hasError, setHasError] = useState(false)
  const [hasWAF, setHasWAF] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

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
    [day, domain, ip, keyword, hasError, hasWAF],
  )

  useEffect(() => {
    load('')
  }, [load])

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <PageHeader title="访问日志" description="检索网站 HTTP/HTTPS 实时与历史访问日志" />

      <LayerCard className="p-4">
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
          <Button type="submit" variant="primary" size="sm">
            查询
          </Button>
        </form>
      </LayerCard>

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
                      <Text size="xs">{item.remoteAddr}</Text>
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
    </div>
  )
}
