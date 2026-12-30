import { Badge } from '@cloudflare/kumo/components/badge'
import { Button } from '@cloudflare/kumo/components/button'
import { Input } from '@cloudflare/kumo/components/input'
import { Select } from '@cloudflare/kumo/components/select'
import { Switch } from '@cloudflare/kumo/components/switch'
import { Table } from '@/components/common/Table'
import { Text } from '@cloudflare/kumo/components/text'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ApiError, api, type PagedResult } from '@/api/client'
import { DetailPageFrame, DetailSidebar, type SideNavGroup } from '@/components/DetailSidebar'
import { EmptyState, ErrorBanner, LoadingState, SuccessBanner } from '@/components/common'
import { formatNumber } from '@/lib/format'

interface MetricItemInfo {
  id: number
  name: string
  category: string
  value: string
  period: number
  periodUnit: string
}

interface MetricChartDetail {
  id: number
  name: string
  type: string
  widthDiv: number
  isOn: boolean
  maxItems: number
  ignoreEmptyKeys: boolean
  ignoredKeys: string[]
  params: Record<string, unknown>
  item: MetricItemInfo
}

interface MetricStat {
  id: number
  time: string
  keys: string[]
  value: number
  ratio: number
}

const CHART_TYPES = [
  { value: 'bar', label: '柱图' },
  { value: 'pie', label: '饼图' },
  { value: 'timeBar', label: '时间柱图' },
  { value: 'timeLine', label: '时间线图' },
  { value: 'table', label: '表格' },
]

const CHART_COLORS = ['#2563eb', '#16a34a', '#d97706', '#dc2626', '#7c3aed', '#0891b2', '#db2777', '#65a30d']

function chartTypeLabel(type: string) {
  return CHART_TYPES.find((item) => item.value === type)?.label ?? type
}

function ChartVisualization({
  chart,
  stats,
}: {
  chart: MetricChartDetail
  stats: MetricStat[]
}) {
  const filtered = useMemo(() => {
    const ignored = new Set(chart.ignoredKeys ?? [])
    let rows = stats.filter((stat) => {
      if (ignored.size === 0) return true
      return !stat.keys.some((key) => ignored.has(key))
    })
    if (chart.ignoreEmptyKeys) {
      rows = rows.filter((stat) => stat.keys.some((key) => key.length > 0))
    }
    if (chart.maxItems > 0 && (chart.type === 'bar' || chart.type === 'pie')) {
      const totals = new Map<string, number>()
      for (const stat of rows) {
        const label = stat.keys.join(' / ') || '-'
        totals.set(label, (totals.get(label) ?? 0) + stat.value)
      }
      const allowed = new Set(
        [...totals.entries()]
          .sort((a, b) => b[1] - a[1])
          .slice(0, chart.maxItems)
          .map(([key]) => key),
      )
      rows = rows.filter((stat) => allowed.has(stat.keys.join(' / ') || '-'))
    }
    return rows
  }, [chart, stats])

  if (filtered.length === 0) {
    return (
      <Text variant="secondary" size="sm">
        暂无统计数据
      </Text>
    )
  }

  if (chart.type === 'table') {
    return (
      <Table>
        <Table.Header>
          <Table.Row>
            <Table.Head>对象</Table.Head>
            <Table.Head>数值</Table.Head>
            <Table.Head>时间</Table.Head>
          </Table.Row>
        </Table.Header>
        <Table.Body>
          {filtered.slice(0, 100).map((stat) => (
            <Table.Row key={stat.id}>
              <Table.Cell>{(stat.keys ?? []).join(' / ') || '-'}</Table.Cell>
              <Table.Cell>{formatNumber(stat.value)}</Table.Cell>
              <Table.Cell>{stat.time}</Table.Cell>
            </Table.Row>
          ))}
        </Table.Body>
      </Table>
    )
  }

  if (chart.type === 'pie' || chart.type === 'bar') {
    const totals = new Map<string, number>()
    for (const stat of filtered) {
      const label = stat.keys.join(' / ') || '-'
      totals.set(label, (totals.get(label) ?? 0) + stat.value)
    }
    let entries = [...totals.entries()].map(([label, value]) => ({ label, value }))
    entries.sort((a, b) => b.value - a.value)
    if (chart.maxItems > 0) entries = entries.slice(0, chart.maxItems)
    const total = entries.reduce((sum, entry) => sum + entry.value, 0)

    if (chart.type === 'bar') {
      const max = Math.max(...entries.map((entry) => entry.value), 1)
      return (
        <div className="flex flex-col gap-3">
          {entries.map((entry, index) => (
            <div key={entry.label} className="flex items-center gap-3">
              <div className="w-40 shrink-0 truncate" title={entry.label}>
                <Text size="sm">{entry.label}</Text>
              </div>
              <div className="h-5 flex-1 overflow-hidden rounded bg-kumo-tint">
                <div
                  className="h-full rounded"
                  style={{
                    width: `${Math.max(1, (entry.value * 100) / max)}%`,
                    backgroundColor: CHART_COLORS[index % CHART_COLORS.length],
                  }}
                />
              </div>
              <div className="w-24 text-right">
                <Text variant="secondary" size="xs">
                  {formatNumber(entry.value)}
                </Text>
              </div>
            </div>
          ))}
        </div>
      )
    }

    const radius = 70
    const circumference = 2 * Math.PI * radius
    let offset = 0
    return (
      <div className="flex flex-wrap items-center gap-6">
        <svg viewBox="0 0 200 200" className="h-56 w-56" role="img" aria-label={chart.name}>
          <circle cx="100" cy="100" r={radius} fill="none" stroke="currentColor" strokeWidth="28" className="text-kumo-tint" />
          {entries.map((entry, index) => {
            const ratio = total > 0 ? entry.value / total : 0
            const dash = ratio * circumference
            const segment = (
              <circle
                key={entry.label}
                cx="100"
                cy="100"
                r={radius}
                fill="none"
                stroke={CHART_COLORS[index % CHART_COLORS.length]}
                strokeWidth="28"
                strokeDasharray={`${dash} ${circumference - dash}`}
                strokeDashoffset={-offset}
                transform="rotate(-90 100 100)"
              />
            )
            offset += dash
            return segment
          })}
        </svg>
        <div className="flex flex-col gap-2">
          {entries.map((entry, index) => (
            <div key={entry.label} className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: CHART_COLORS[index % CHART_COLORS.length] }} />
              <Text size="sm">{entry.label}</Text>
              <Text variant="secondary" size="xs">
                {formatNumber(entry.value)} ({total > 0 ? ((entry.value * 100) / total).toFixed(2) : '0.00'}%)
              </Text>
            </div>
          ))}
        </div>
      </div>
    )
  }

  const timeTotals = new Map<string, number>()
  for (const stat of filtered) {
    timeTotals.set(stat.time, (timeTotals.get(stat.time) ?? 0) + stat.value)
  }
  const series = [...timeTotals.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .slice(-20)
    .map(([time, value]) => ({ time, value }))
  const max = Math.max(...series.map((item) => item.value), 1)

  if (chart.type === 'timeBar') {
    return (
      <div className="flex h-64 items-end gap-1 overflow-x-auto border-b border-kumo-line pb-2">
        {series.map((item) => (
          <div key={item.time} className="flex min-w-10 flex-1 flex-col items-center gap-1">
            <div
              className="w-full max-w-12 rounded-t bg-blue-500"
              style={{ height: `${Math.max(2, (item.value * 100) / max)}%` }}
              title={`${item.time}: ${formatNumber(item.value)}`}
            />
            <div className="w-16 truncate text-center">
              <Text variant="secondary" size="xs">
                {item.time}
              </Text>
            </div>
          </div>
        ))}
      </div>
    )
  }

  const width = 640
  const height = 200
  const padding = 16
  const stepX = series.length > 1 ? (width - padding * 2) / (series.length - 1) : 0
  const pointsAttr = series
    .map((item, index) => {
      const x = padding + index * stepX
      const y = height - padding - (item.value * (height - padding * 2)) / max
      return `${x.toFixed(1)},${y.toFixed(1)}`
    })
    .join(' ')
  return (
    <div className="flex flex-col gap-2">
      <svg viewBox={`0 0 ${width} ${height}`} className="h-64 w-full" role="img" aria-label={chart.name}>
        <line x1={padding} y1={height - padding} x2={width - padding} y2={height - padding} stroke="currentColor" className="text-kumo-line" />
        {series.length > 1 && (
          <polyline points={pointsAttr} fill="none" stroke="#2563eb" strokeWidth="2" />
        )}
        {series.map((item, index) => {
          const x = padding + index * stepX
          const y = height - padding - (item.value * (height - padding * 2)) / max
          return <circle key={item.time} cx={x} cy={y} r="3" fill="#2563eb" />
        })}
      </svg>
      <div className="flex justify-between gap-1 overflow-hidden">
        {series.map((item, index) => (
          <div key={item.time} className="truncate">
            <Text variant="secondary" size="xs">
              {index === 0 || index === series.length - 1 ? item.time : ''}
            </Text>
          </div>
        ))}
      </div>
    </div>
  )
}

export function MetricChartDetailPage() {
  const { itemId = '', chartId = '', section = 'overview' } = useParams()
  const navigate = useNavigate()
  const [chart, setChart] = useState<MetricChartDetail | null>(null)
  const [stats, setStats] = useState<MetricStat[]>([])
  const [name, setName] = useState('')
  const [type, setType] = useState('bar')
  const [isOn, setIsOn] = useState(true)
  const [widthDiv, setWidthDiv] = useState('2')
  const [maxItems, setMaxItems] = useState('10')
  const [ignoreEmptyKeys, setIgnoreEmptyKeys] = useState(true)
  const [ignoredKeys, setIgnoredKeys] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [showTestData, setShowTestData] = useState(false)

  const load = useCallback(async () => {
    if (!itemId || !chartId) return
    setLoading(true)
    setError('')
    try {
      const data = await api.get<MetricChartDetail>(`/servers/metrics/${itemId}/charts/${chartId}`)
      setChart(data)
      setName(data.name)
      setType(data.type || 'bar')
      setIsOn(data.isOn)
      setWidthDiv(String(data.widthDiv || 2))
      setMaxItems(String(data.maxItems || 0))
      setIgnoreEmptyKeys(Boolean(data.ignoreEmptyKeys))
      setIgnoredKeys((data.ignoredKeys ?? []).join('\n'))
      if (section === 'overview') {
        try {
          const statRes = await api.get<PagedResult<MetricStat>>(`/servers/metrics/${itemId}/stats`, { page: 1, size: 200 })
          setStats(statRes.items ?? [])
        } catch {
          setStats([])
        }
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载图表失败')
    } finally {
      setLoading(false)
    }
  }, [itemId, chartId, section])

  useEffect(() => {
    void load()
  }, [load])

  async function save() {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.put(`/servers/metrics/${itemId}/charts/${chartId}`, {
        id: Number(chartId),
        name,
        type,
        isOn,
        widthDiv: Number(widthDiv) || 2,
        maxItems: Number(maxItems) || 0,
        ignoreEmptyKeys,
        ignoredKeys: ignoredKeys.split(/[\n,]+/).map((item) => item.trim()).filter(Boolean),
      })
      setNotice('保存成功')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }

  const testStats: MetricStat[] = Array.from({ length: 12 }, (_, index) => {
    const hour = String(index + 1).padStart(2, '0')
    const keys = ['example.com', '/static/app.js', '/api/data']
    return {
      id: -(index + 1),
      time: `2026-01-01 ${hour}:00`,
      keys: [keys[index % keys.length], `object-${(index % 4) + 1}`],
      value: Math.round(1000 + Math.sin(index / 2) * 300 + index * 60),
      ratio: 0,
    }
  })

  const base = `/servers/metrics/${itemId}/charts/${chartId}`
  const groups: SideNavGroup[] = [
    {
      title: '图表',
      items: [
        { label: '详情', to: base, end: true },
        { label: '修改', to: `${base}/update` },
      ],
    },
    {
      title: '其他',
      items: [
        { label: '图表列表', to: `/servers/metrics/${itemId}/charts` },
        { label: '返回统计指标', to: `/servers/metrics/${itemId}/charts` },
      ],
    },
  ]

  return (
    <DetailPageFrame
      sidebar={
        <DetailSidebar
          backTo={`/servers/metrics/${itemId}/charts`}
          backLabel="返回图表列表"
          title={chart?.name || `图表 #${chartId}`}
          subtitle={chart ? chartTypeLabel(chart.type) : undefined}
          groups={groups}
        />
      }
    >
      {error && <ErrorBanner message={error} onRetry={load} />}
      {notice && <SuccessBanner message={notice} />}
      {loading ? (
        <LoadingState />
      ) : !chart ? (
        <EmptyState title="找不到图表" />
      ) : section === 'update' ? (
        <div className="flex flex-col gap-5">
          <Text variant="heading" size="lg" as="h2">
            修改图表
          </Text>
          <div className="flex max-w-xl flex-col gap-4 border-t border-kumo-line pt-5">
            <div className="flex flex-col gap-1">
              <Input label="图表名称 *" value={name} onChange={(e) => setName(e.target.value)} />
              <Text variant="secondary" size="xs">也会作为有些图表的标题。</Text>
            </div>
            <div className="flex flex-col gap-1">
              <Select
                label="图表类型 *"
                value={type}
                onValueChange={(v) => setType(String(v ?? 'bar'))}
                items={CHART_TYPES}
              />
              <Text variant="secondary" size="xs">
                {type === 'pie'
                  ? '通过饼图展示各个对象的占比。'
                  : type === 'timeBar'
                    ? '通过柱图展示各个对象在不同时间段的变化。'
                    : type === 'timeLine'
                      ? '通过线图展示各个对象在不同时间段的变化。'
                      : type === 'table'
                        ? '以表格的形式展示数据。'
                        : '通过柱图展示各个对象的排行。'}
              </Text>
            </div>
            <Switch label="启用当前图表" checked={isOn} onCheckedChange={setIsOn} />
            <Input label="宽度占比分母" type="number" value={widthDiv} onChange={(e) => setWidthDiv(e.target.value)} />
            <div className="flex flex-col gap-1">
              <Input label="对象数限制（0 表示不限制）" type="number" value={maxItems} onChange={(e) => setMaxItems(e.target.value)} />
              <Text variant="secondary" size="xs">在图表中能显示的最多对象数，0表示不限制。</Text>
            </div>
            <div className="flex flex-col gap-1">
              <Switch label="忽略空值对象" checked={ignoreEmptyKeys} onCheckedChange={setIgnoreEmptyKeys} />
              <Text variant="secondary" size="xs">选中后，空的对象值不会在图表中出现。</Text>
            </div>
            <div className="flex flex-col gap-1">
              <Input
                label="忽略其他对象（逗号或换行分隔）"
                value={ignoredKeys}
                onChange={(e) => setIgnoredKeys(e.target.value)}
              />
              <Text variant="secondary" size="xs">这些对象不会在图表中出现。</Text>
            </div>
            <div>
              <Button variant="primary" loading={saving} onClick={() => void save()}>
                保存图表
              </Button>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-5">
          <div className="flex items-center justify-between">
            <Text variant="heading" size="lg" as="h2">
              图表详情
            </Text>
            <div className="flex gap-2">
              <Button variant="secondary" size="sm" onClick={() => navigate(`${base}/update`)}>
                修改
              </Button>
              <Badge variant={chart.isOn ? 'success' : 'secondary'}>{chart.isOn ? '启用' : '停用'}</Badge>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4 border-t border-kumo-line pt-5 sm:grid-cols-4">
            <div className="flex flex-col gap-1">
              <Text variant="secondary" size="xs">
                图表类型
              </Text>
              <Text size="sm">{chartTypeLabel(chart.type)}</Text>
            </div>
            <div className="flex flex-col gap-1">
              <Text variant="secondary" size="xs">
                对象数限制
              </Text>
              <Text size="sm">{chart.maxItems > 0 ? chart.maxItems : '没有限制'}</Text>
            </div>
            <div className="flex flex-col gap-1">
              <Text variant="secondary" size="xs">
                忽略空值对象
              </Text>
              <Text size="sm">{chart.ignoreEmptyKeys ? '是' : '否'}</Text>
            </div>
            <div className="flex flex-col gap-1">
              <Text variant="secondary" size="xs">
                统计指标
              </Text>
              <Text size="sm">{chart.item?.name || '-'}</Text>
            </div>
          </div>
          {chart.ignoredKeys && chart.ignoredKeys.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 border-t border-kumo-line pt-5">
              <Text variant="secondary" size="sm">
                忽略对象：
              </Text>
              {chart.ignoredKeys.map((key) => (
                <Badge key={key} variant="secondary">
                  {key}
                </Badge>
              ))}
            </div>
          )}
          <section className="flex flex-col gap-3 border-t border-kumo-line pt-5">
            <div className="flex items-center justify-between">
              <Text variant="heading" as="h3">
                数据图表
              </Text>
              <Button variant="secondary" size="sm" onClick={() => setShowTestData((value) => !value)}>
                {showTestData ? '显示实际数据' : '显示测试数据'}
              </Button>
            </div>
            {showTestData && (
              <Text variant="secondary" size="sm">
                图中数据均为测试数据。
              </Text>
            )}
            <ChartVisualization chart={chart} stats={showTestData ? testStats : stats} />
          </section>
        </div>
      )}
    </DetailPageFrame>
  )
}
