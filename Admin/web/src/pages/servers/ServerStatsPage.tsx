import { Button } from '@cloudflare/kumo/components/button'
import { Input } from '@cloudflare/kumo/components/input'
import { Table } from '@/components/common/Table'
import { Tabs } from '@cloudflare/kumo/components/tabs'
import { Text } from '@cloudflare/kumo/components/text'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ApiError, api } from '@/api/client'
import { ErrorBanner, LoadingState } from '@/components/common'
import { formatBytes, formatNumber } from '@/lib/format'

interface StatRow {
  time: string
  bytes: number
  cachedBytes: number
  countRequests: number
  countCachedRequests?: number
}

interface NameCount {
  name: string
  count: number
  countryName?: string
  provinceName?: string
}

interface WAFStats {
  countDailyLog: number
  countDailyBlock: number
  countDailyCaptcha: number
  countWeeklyBlock: number
  countMonthlyBlock: number
  groups: NameCount[]
  logDailyStats: { day: string; count: number }[]
  blockDailyStats: { day: string; count: number }[]
  captchaDailyStats: { day: string; count: number }[]
}

interface StatsData {
  minutely: StatRow[]
  hourly: StatRow[]
  daily: StatRow[]
  statIsOn?: boolean
  month?: string
  countries?: NameCount[]
  provinces?: NameCount[]
  cities?: NameCount[]
  providers?: NameCount[]
  systems?: NameCount[]
  browsers?: NameCount[]
  waf?: WAFStats
}

export function ServerStatsPage() {
  const { serverId, section = 'traffic' } = useParams()
  const navigate = useNavigate()
  const [data, setData] = useState<StatsData | null>(null)
  const [month, setMonth] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    if (!serverId) return
    setLoading(true)
    setError('')
    try {
      const res = await api.get<StatsData>(`/servers/${serverId}/stats`, { month: month || undefined })
      setData(res)
      if (!month && res.month) setMonth(res.month)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载统计数据失败')
    } finally {
      setLoading(false)
    }
  }, [serverId, month])

  useEffect(() => {
    void load()
  }, [load])

  const base = `/servers/${serverId}/stats`

  function renderTimeTable(rows: StatRow[], timeLabel: string) {
    if (rows.length === 0) {
      return (
        <Text variant="secondary" size="sm">
          暂无统计数据
        </Text>
      )
    }
    return (
      <Table>
        <Table.Header>
          <Table.Row>
            <Table.Head>{timeLabel}</Table.Head>
            <Table.Head>请求数</Table.Head>
            <Table.Head>总流量</Table.Head>
            <Table.Head>缓存流量</Table.Head>
          </Table.Row>
        </Table.Header>
        <Table.Body>
          {rows.map((row, index) => (
            <Table.Row key={`${row.time}-${index}`}>
              <Table.Cell>{row.time}</Table.Cell>
              <Table.Cell>{formatNumber(row.countRequests)}</Table.Cell>
              <Table.Cell>{formatBytes(row.bytes)}</Table.Cell>
              <Table.Cell>{formatBytes(row.cachedBytes)}</Table.Cell>
            </Table.Row>
          ))}
        </Table.Body>
      </Table>
    )
  }

  function renderNameCountTable(rows: NameCount[] | undefined, title: string, extra?: (row: NameCount) => string) {
    if (!rows || rows.length === 0) {
      return (
        <Text variant="secondary" size="sm">
          暂无数据
        </Text>
      )
    }
    return (
      <Table>
        <Table.Header>
          <Table.Row>
            <Table.Head>{title}</Table.Head>
            <Table.Head className="w-40">请求数</Table.Head>
          </Table.Row>
        </Table.Header>
        <Table.Body>
          {rows.map((row, index) => (
            <Table.Row key={`${row.name}-${index}`}>
              <Table.Cell>{extra ? extra(row) : row.name || '-'}</Table.Cell>
              <Table.Cell>{formatNumber(row.count)}</Table.Cell>
            </Table.Row>
          ))}
        </Table.Body>
      </Table>
    )
  }

  return (
    <div className="flex flex-col gap-5">
      <Text variant="heading" size="lg" as="h2">
        统计监控
      </Text>
      <Tabs className="w-fit max-w-full"
        variant="underline"
        value={section}
        onValueChange={(v) => navigate(`${base}/${v}`)}
        tabs={[
          { value: 'traffic', label: '流量统计' },
          { value: 'regions', label: '地区统计' },
          { value: 'providers', label: '运营商统计' },
          { value: 'clients', label: '客户端统计' },
          { value: 'waf', label: 'WAF统计' },
        ]}
      />
      {error && <ErrorBanner message={error} onRetry={load} />}
      {data && data.statIsOn === false && section !== 'traffic' && section !== 'waf' && (
        <div className="flex flex-wrap items-center gap-2 rounded-md border border-kumo-line bg-kumo-recessed p-3 text-sm text-kumo-default">
          <span>要想查看统计数据，需要先开启统计功能。</span>
          <Button variant="secondary" size="sm" onClick={() => navigate(`/servers/${serverId}/settings/stat`)}>
            修改配置
          </Button>
        </div>
      )}
      {section !== 'traffic' && section !== 'waf' && (
        <div className="flex flex-wrap items-end gap-2">
          <Input label="月份 (YYYYMM)" value={month} onChange={(e) => setMonth(e.target.value)} className="w-40" />
          <Button variant="secondary" onClick={load}>
            查询
          </Button>
        </div>
      )}
      {loading ? (
        <LoadingState />
      ) : data ? (
        <>
          {section === 'traffic' && (
            <>
              <section className="flex flex-col gap-3 border-t border-kumo-line pt-5">
                <Text variant="heading" as="h3">
                  最近 24 小时（按小时）
                </Text>
                {renderTimeTable(data.hourly, '时间')}
              </section>
              <section className="flex flex-col gap-3 border-t border-kumo-line pt-5">
                <Text variant="heading" as="h3">
                  最近 15 天（按日）
                </Text>
                {renderTimeTable(data.daily, '日期')}
              </section>
              <section className="flex flex-col gap-3 border-t border-kumo-line pt-5">
                <Text variant="heading" as="h3">
                  最近 120 分钟（按分钟）
                </Text>
                {renderTimeTable(data.minutely, '分钟')}
              </section>
            </>
          )}
          {section === 'regions' && (
            <>
              <section className="flex flex-col gap-3 border-t border-kumo-line pt-5">
                <Text variant="heading" as="h3">
                  国家 / 地区
                </Text>
                {renderNameCountTable(data.countries, '国家 / 地区')}
              </section>
              <section className="flex flex-col gap-3 border-t border-kumo-line pt-5">
                <Text variant="heading" as="h3">
                  省份
                </Text>
                {renderNameCountTable(data.provinces, '省份', (row) =>
                  [row.countryName, row.name].filter(Boolean).join(' / ') || '-',
                )}
              </section>
              <section className="flex flex-col gap-3 border-t border-kumo-line pt-5">
                <Text variant="heading" as="h3">
                  城市
                </Text>
                {renderNameCountTable(data.cities, '城市', (row) =>
                  [row.provinceName, row.name].filter(Boolean).join(' / ') || '-',
                )}
              </section>
            </>
          )}
          {section === 'providers' && (
            <section className="flex flex-col gap-3 border-t border-kumo-line pt-5">
              <Text variant="heading" as="h3">
                运营商
              </Text>
              {renderNameCountTable(data.providers, '运营商')}
            </section>
          )}
          {section === 'clients' && (
            <>
              <section className="flex flex-col gap-3 border-t border-kumo-line pt-5">
                <Text variant="heading" as="h3">
                  操作系统
                </Text>
                {renderNameCountTable(data.systems, '操作系统')}
              </section>
              <section className="flex flex-col gap-3 border-t border-kumo-line pt-5">
                <Text variant="heading" as="h3">
                  浏览器
                </Text>
                {renderNameCountTable(data.browsers, '浏览器')}
              </section>
            </>
          )}
          {section === 'waf' && data.waf && (
            <>
              <div className="grid grid-cols-2 gap-4 border-t border-kumo-line pt-5 sm:grid-cols-5">
                <div className="flex flex-col gap-1">
                  <Text variant="secondary" size="xs">
                    今日拦截
                  </Text>
                  <Text size="sm">{formatNumber(data.waf.countDailyBlock)}</Text>
                </div>
                <div className="flex flex-col gap-1">
                  <Text variant="secondary" size="xs">
                    今日验证码
                  </Text>
                  <Text size="sm">{formatNumber(data.waf.countDailyCaptcha)}</Text>
                </div>
                <div className="flex flex-col gap-1">
                  <Text variant="secondary" size="xs">
                    今日记录
                  </Text>
                  <Text size="sm">{formatNumber(data.waf.countDailyLog)}</Text>
                </div>
                <div className="flex flex-col gap-1">
                  <Text variant="secondary" size="xs">
                    本周拦截
                  </Text>
                  <Text size="sm">{formatNumber(data.waf.countWeeklyBlock)}</Text>
                </div>
                <div className="flex flex-col gap-1">
                  <Text variant="secondary" size="xs">
                    本月拦截
                  </Text>
                  <Text size="sm">{formatNumber(data.waf.countMonthlyBlock)}</Text>
                </div>
              </div>
              <section className="flex flex-col gap-3 border-t border-kumo-line pt-5">
                <Text variant="heading" as="h3">
                  拦截类型分布
                </Text>
                {renderNameCountTable(data.waf.groups, '规则分组')}
              </section>
              <section className="flex flex-col gap-3 border-t border-kumo-line pt-5">
                <Text variant="heading" as="h3">
                  近 15 日趋势
                </Text>
                {data.waf.logDailyStats.length === 0 ? (
                  <Text variant="secondary" size="sm">
                    暂无数据
                  </Text>
                ) : (
                  <Table>
                    <Table.Header>
                      <Table.Row>
                        <Table.Head>日期</Table.Head>
                        <Table.Head>记录</Table.Head>
                        <Table.Head>拦截</Table.Head>
                        <Table.Head>验证码</Table.Head>
                      </Table.Row>
                    </Table.Header>
                    <Table.Body>
                      {data.waf.logDailyStats.map((stat, index) => (
                        <Table.Row key={stat.day}>
                          <Table.Cell>{stat.day}</Table.Cell>
                          <Table.Cell>{formatNumber(stat.count)}</Table.Cell>
                          <Table.Cell>{formatNumber(data.waf?.blockDailyStats[index]?.count)}</Table.Cell>
                          <Table.Cell>{formatNumber(data.waf?.captchaDailyStats[index]?.count)}</Table.Cell>
                        </Table.Row>
                      ))}
                    </Table.Body>
                  </Table>
                )}
              </section>
            </>
          )}
        </>
      ) : null}
    </div>
  )
}
