import { Badge } from '@cloudflare/kumo/components/badge'
import { Button } from '@cloudflare/kumo/components/button'
import { Input } from '@cloudflare/kumo/components/input'
import { Select } from '@cloudflare/kumo/components/select'
import { Switch } from '@cloudflare/kumo/components/switch'
import { Table } from '@/components/common/Table'
import { Text } from '@cloudflare/kumo/components/text'
import { Pencil as PencilSimpleIcon, Plus as PlusIcon, Trash2 as TrashIcon } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ApiError, api, type PagedResult } from '@/api/client'
import { DetailPageFrame, DetailSidebar, type SideNavGroup } from '@/components/DetailSidebar'
import {
  ConfirmDialog,
  EmptyState,
  ErrorBanner,
  FormDialog,
  IconActionButton,
  LoadingState,
  PaginationBar,
  SuccessBanner,
} from '@/components/common'
import { MetricKeyDescriptions } from '@/components/MetricKeyDescriptions'
import { formatNumber, formatPercent } from '@/lib/format'

interface MetricDetail {
  id: number
  isOn: boolean
  code: string
  category: string
  name: string
  keys: string[]
  period: number
  periodUnit: string
  expiresPeriod: number
  value: string
  isPublic: boolean
  clusters: { id: number; name: string }[]
}

interface MetricChart {
  id: number
  name: string
  type: string
  widthDiv: number
  isOn: boolean
  maxItems: number
  ignoreEmptyKeys: boolean
  ignoredKeys: string[]
}

interface MetricStat {
  id: number
  time: string
  keys: string[]
  value: number
  clusterName: string
  nodeName: string
  serverName: string
  ratio: number
}

export function MetricDetailPage() {
  const { itemId = '', section = 'overview' } = useParams()
  const navigate = useNavigate()
  const base = `/servers/metrics/${itemId}`
  const [detail, setDetail] = useState<MetricDetail | null>(null)
  const [charts, setCharts] = useState<PagedResult<MetricChart> | null>(null)
  const [stats, setStats] = useState<PagedResult<MetricStat> | null>(null)
  const [chartPage, setChartPage] = useState(1)
  const [chartPageSize, setChartPageSize] = useState(20)
  const [statPage, setStatPage] = useState(1)
  const [statPageSize, setStatPageSize] = useState(20)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [name, setName] = useState('')
  const [value, setValue] = useState('')
  const [period, setPeriod] = useState('30')
  const [periodUnit, setPeriodUnit] = useState('day')
  const [expiresPeriod, setExpiresPeriod] = useState('0')
  const [keys, setKeys] = useState('')
  const [isOn, setIsOn] = useState(true)
  const [isPublic, setIsPublic] = useState(false)
  const [chartOpen, setChartOpen] = useState(false)
  const [editingChart, setEditingChart] = useState<MetricChart | null>(null)
  const [chartName, setChartName] = useState('')
  const [chartType, setChartType] = useState('bar')
  const [widthDiv, setWidthDiv] = useState('2')
  const [maxItems, setMaxItems] = useState('10')
  const [ignoreEmptyKeys, setIgnoreEmptyKeys] = useState(true)
  const [ignoredKeys, setIgnoredKeys] = useState('')
  const [deleteChart, setDeleteChart] = useState<MetricChart | null>(null)

  const load = useCallback(async () => {
    if (!itemId) return
    setLoading(true)
    setError('')
    try {
      if (section === 'overview') {
        const data = await api.get<MetricDetail>(`/servers/metrics/${itemId}`)
        setDetail(data)
        setName(data.name)
        setValue(data.value || '${countRequest}')
        setPeriod(String(data.period || 30))
        setPeriodUnit(data.periodUnit || 'day')
        setExpiresPeriod(String(data.expiresPeriod || 0))
        setKeys((data.keys ?? []).join('\n'))
        setIsOn(data.isOn)
        setIsPublic(data.isPublic)
      } else if (section === 'charts') {
        setCharts(
          await api.get<PagedResult<MetricChart>>(`/servers/metrics/${itemId}/charts`, {
            page: chartPage,
            size: chartPageSize,
          }),
        )
      } else if (section === 'stats') {
        setStats(
          await api.get<PagedResult<MetricStat>>(`/servers/metrics/${itemId}/stats`, {
            page: statPage,
            size: statPageSize,
          }),
        )
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载统计指标失败')
    } finally {
      setLoading(false)
    }
  }, [itemId, section, chartPage, chartPageSize, statPage, statPageSize])

  useEffect(() => {
    void load()
  }, [load])

  async function saveMetric() {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.put(`/servers/metrics/${itemId}`, {
        name,
        value,
        period: Number(period) || 30,
        periodUnit,
        expiresPeriod: Number(expiresPeriod) || 0,
        keys: keys.split(/[\n,]+/).map((s) => s.trim()).filter(Boolean),
        isOn,
        isPublic,
      })
      setNotice('保存成功')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }

  function openCreateChart() {
    setEditingChart(null)
    setChartName('')
    setChartType('bar')
    setWidthDiv('2')
    setMaxItems('10')
    setIgnoreEmptyKeys(true)
    setIgnoredKeys('')
    setChartOpen(true)
  }
  function openEditChart(chart: MetricChart) {
    setEditingChart(chart)
    setChartName(chart.name)
    setChartType(chart.type || 'bar')
    setWidthDiv(String(chart.widthDiv || 2))
    setMaxItems(String(chart.maxItems || 10))
    setIgnoreEmptyKeys(chart.ignoreEmptyKeys)
    setIgnoredKeys((chart.ignoredKeys ?? []).join('\n'))
    setChartOpen(true)
  }
  async function saveChart() {
    setSaving(true)
    setError('')
    try {
      const payload = {
        id: editingChart?.id,
        name: chartName,
        type: chartType,
        widthDiv: Number(widthDiv) || 2,
        maxItems: Number(maxItems) || 10,
        ignoreEmptyKeys,
        ignoredKeys: ignoredKeys.split(/[\n,]+/).map((s) => s.trim()).filter(Boolean),
        isOn: editingChart?.isOn ?? true,
      }
      if (editingChart) {
        await api.put(`/servers/metrics/${itemId}/charts/${editingChart.id}`, payload)
      } else {
        await api.post(`/servers/metrics/${itemId}/charts`, payload)
      }
      setChartOpen(false)
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存图表失败')
    } finally {
      setSaving(false)
    }
  }
  async function removeChart() {
    if (!deleteChart) return
    setSaving(true)
    try {
      await api.delete(`/servers/metrics/${itemId}/charts/${deleteChart.id}`)
      setDeleteChart(null)
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '删除图表失败')
    } finally {
      setSaving(false)
    }
  }

  const groups: SideNavGroup[] = [
    {
      title: '统计指标',
      items: [
        { label: '概述与修改', to: base, end: true },
        { label: '图表', to: `${base}/charts` },
        { label: '统计数据', to: `${base}/stats` },
      ],
    },
    { title: '其他', items: [{ label: '返回统计指标', to: '/servers/metrics', end: true }] },
  ]

  return (
    <DetailPageFrame
      sidebar={
        <DetailSidebar
          backTo="/servers/metrics"
          backLabel="返回统计指标"
          title={detail?.name || `指标 #${itemId}`}
          subtitle={detail?.value || detail?.category}
          groups={groups}
        />
      }
    >
      {error && <ErrorBanner message={error} onRetry={load} />}
      {notice && <SuccessBanner message={notice} />}

      {section === 'overview' && (
        <div className="flex flex-col gap-5">
          <Text variant="heading" size="lg" as="h2">
            统计指标配置
          </Text>
          {loading ? (
            <LoadingState />
          ) : (
            <>
              <div className="flex max-w-xl flex-col gap-4 border-t border-kumo-line pt-5">
                <Input label="指标名称" value={name} onChange={(e) => setName(e.target.value)} />
                <Select
                  label="统计数值"
                  value={value}
                  onValueChange={(v) => setValue(String(v ?? ''))}
                  items={
                    detail?.category === 'http'
                      ? [
                          { value: '${countRequest}', label: '请求数' },
                          { value: '${countConnection}', label: '连接数' },
                          { value: '${countTrafficOut}', label: '下行流量' },
                          { value: '${countTrafficIn}', label: '上行流量' },
                        ]
                      : [
                          { value: '${countConnection}', label: '连接数' },
                          { value: '${countTrafficOut}', label: '下行流量' },
                          { value: '${countTrafficIn}', label: '上行流量' },
                        ]
                  }
                />
                <Text variant="secondary" size="xs">修改统计对象、统计周期、统计数值等任一参数时，将重新记录数据。</Text>
                <div className="flex flex-col gap-1">
                  <div className="grid grid-cols-2 gap-4">
                    <Input label="统计周期" type="number" value={period} onChange={(e) => setPeriod(e.target.value)} />
                    <Select
                      label="周期单位"
                      value={periodUnit}
                      onValueChange={(v) => setPeriodUnit(String(v ?? 'day'))}
                      items={[
                        { value: 'minute', label: '分钟' },
                        { value: 'hour', label: '小时' },
                        { value: 'day', label: '天' },
                        { value: 'week', label: '周' },
                        { value: 'month', label: '月' },
                      ]}
                    />
                  </div>
                  <Text variant="secondary" size="xs">在此周期内同一对象累积为同一数据。</Text>
                </div>
                <div className="flex flex-col gap-1">
                  <Input
                    label="数据保留周期（0 表示自动计算）"
                    type="number"
                    value={expiresPeriod}
                    onChange={(e) => setExpiresPeriod(e.target.value)}
                  />
                  <Text variant="secondary" size="xs">自动删除此周期以外的数据。单位和统计周期一致。不填或者为0，表示自动计算。</Text>
                </div>
                <div className="flex flex-col gap-1">
                  <Input
                    label="统计对象（逗号或换行分隔）"
                    value={keys}
                    onChange={(e) => setKeys(e.target.value)}
                  />
                  <Text variant="secondary" size="xs">{'可使用 ${remoteAddr}、${requestPath}、${host} 等请求变量，多个对象用逗号或换行分隔。'}</Text>
          <MetricKeyDescriptions />
                </div>
                <Switch label="启用指标" checked={isOn} onCheckedChange={setIsOn} />
                <div className="flex flex-col gap-1">
                  <Switch label="公开指标" checked={isPublic} onCheckedChange={setIsPublic} />
                  <Text variant="secondary" size="xs">选中表示所有集群自动使用此指标。</Text>
                </div>
                <div>
                  <Button variant="primary" loading={saving} onClick={saveMetric}>
                    保存指标
                  </Button>
                </div>
              </div>
              <section className="flex flex-col gap-3 border-t border-kumo-line pt-5">
                <Text variant="heading" as="h3">
                  使用此指标的集群
                </Text>
                {detail && detail.clusters.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {detail.clusters.map((c) => (
                      <Button key={c.id} variant="secondary" size="sm" onClick={() => navigate(`/clusters/${c.id}/settings/metrics`)}>
                        {c.name}
                      </Button>
                    ))}
                  </div>
                ) : (
                  <Text variant="secondary" size="sm">
                    暂无集群使用此指标
                  </Text>
                )}
              </section>
            </>
          )}
        </div>
      )}

      {section === 'charts' && (
        <div className="flex flex-col gap-5">
          <div className="flex items-center justify-between">
            <Text variant="heading" size="lg" as="h2">
              图表
            </Text>
            <Button variant="primary" size="sm" icon={PlusIcon} onClick={openCreateChart}>
              添加图表
            </Button>
          </div>
          {loading ? (
            <LoadingState />
          ) : !charts || charts.items.length === 0 ? (
            <EmptyState title="暂无图表" />
          ) : (
            <Table
              footer={
                <PaginationBar
                  page={charts.page}
                  perPage={charts.size}
                  total={charts.total}
                  onPageChange={setChartPage}
                  onPerPageChange={(size) => {
                    setChartPageSize(size)
                    setChartPage(1)
                  }}
                />
              }
            >
              <Table.Header>
                <Table.Row>
                  <Table.Head>名称</Table.Head>
                  <Table.Head>类型</Table.Head>
                  <Table.Head>宽度占比</Table.Head>
                  <Table.Head>状态</Table.Head>
                  <Table.Head className="w-24">操作</Table.Head>
                </Table.Row>
              </Table.Header>
              <Table.Body>
                {charts.items.map((chart) => (
                  <Table.Row
                    key={chart.id}
                    className="cursor-pointer"
                    onClick={() => navigate(`${base}/charts/${chart.id}`)}
                  >
                    <Table.Cell>
                      <span className="font-medium text-kumo-default">{chart.name}</span>
                    </Table.Cell>
                    <Table.Cell>{chart.type}</Table.Cell>
                    <Table.Cell>1/{chart.widthDiv}</Table.Cell>
                    <Table.Cell>
                      <Badge variant={chart.isOn ? 'success' : 'secondary'}>{chart.isOn ? '启用' : '停用'}</Badge>
                    </Table.Cell>
                    <Table.Cell onClick={(e) => e.stopPropagation()}>
                      <div className="flex gap-1">
                        <IconActionButton label="修改图表" icon={PencilSimpleIcon} onClick={() => openEditChart(chart)} />
                        <IconActionButton label="删除图表" icon={TrashIcon} onClick={() => setDeleteChart(chart)} />
                      </div>
                    </Table.Cell>
                  </Table.Row>
                ))}
              </Table.Body>
            </Table>
          )}
        </div>
      )}

      {section === 'stats' && (
        <div className="flex flex-col gap-5">
          <Text variant="heading" size="lg" as="h2">
            统计数据
          </Text>
          {loading ? (
            <LoadingState />
          ) : !stats || stats.items.length === 0 ? (
            <EmptyState title="暂无统计数据" />
          ) : (
            <Table
              footer={
                <PaginationBar
                  page={stats.page}
                  perPage={stats.size}
                  total={stats.total}
                  onPageChange={setStatPage}
                  onPerPageChange={(size) => {
                    setStatPageSize(size)
                    setStatPage(1)
                  }}
                />
              }
            >
              <Table.Header>
                <Table.Row>
                  <Table.Head>时间</Table.Head>
                  <Table.Head>对象</Table.Head>
                  <Table.Head>数值</Table.Head>
                  <Table.Head>占比</Table.Head>
                  <Table.Head>来源</Table.Head>
                </Table.Row>
              </Table.Header>
              <Table.Body>
                {stats.items.map((stat) => (
                  <Table.Row key={stat.id}>
                    <Table.Cell>{stat.time}</Table.Cell>
                    <Table.Cell>{(stat.keys ?? []).join(', ') || '-'}</Table.Cell>
                    <Table.Cell>{formatNumber(stat.value)}</Table.Cell>
                    <Table.Cell>{formatPercent(stat.ratio)}</Table.Cell>
                    <Table.Cell>
                      <Text variant="secondary" size="xs">
                        {[stat.clusterName, stat.nodeName, stat.serverName].filter(Boolean).join(' / ') || '-'}
                      </Text>
                    </Table.Cell>
                  </Table.Row>
                ))}
              </Table.Body>
            </Table>
          )}
        </div>
      )}

      <FormDialog
        open={chartOpen}
        onOpenChange={setChartOpen}
        title={editingChart ? '修改图表' : '添加图表'}
        loading={saving}
        onSubmit={saveChart}
      >
        <div className="flex flex-col gap-1">
          <Input label="图表名称 *" value={chartName} onChange={(e) => setChartName(e.target.value)} />
          <Text variant="secondary" size="xs">也会作为有些图表的标题。</Text>
        </div>
        <div className="flex flex-col gap-1">
          <Select
            label="图表类型"
            value={chartType}
            onValueChange={(v) => setChartType(String(v ?? 'bar'))}
            items={[
              { value: 'bar', label: '柱图' },
              { value: 'pie', label: '饼图' },
              { value: 'timeBar', label: '时间柱图' },
              { value: 'timeLine', label: '时间线图' },
              { value: 'table', label: '表格' },
            ]}
          />
          <Text variant="secondary" size="xs">
            {chartType === 'pie'
              ? '通过饼图展示各个对象的占比。'
              : chartType === 'timeBar'
                ? '通过柱图展示各个对象在不同时间段的变化。'
                : chartType === 'timeLine'
                  ? '通过线图展示各个对象在不同时间段的变化。'
                  : chartType === 'table'
                    ? '以表格的形式展示数据。'
                    : '通过柱图展示各个对象的排行。'}
          </Text>
        </div>
        <Input label="宽度占比分母" type="number" value={widthDiv} onChange={(e) => setWidthDiv(e.target.value)} />
        <div className="flex flex-col gap-1">
          <Input label="最多显示条目" type="number" value={maxItems} onChange={(e) => setMaxItems(e.target.value)} />
          <Text variant="secondary" size="xs">在图表中能显示的最多对象数，0表示不限制。</Text>
        </div>
        <div className="flex flex-col gap-1">
          <Switch label="忽略空键" checked={ignoreEmptyKeys} onCheckedChange={setIgnoreEmptyKeys} />
          <Text variant="secondary" size="xs">选中后，空的对象值不会在图表中出现。</Text>
        </div>
        <div className="flex flex-col gap-1">
          <Input label="忽略的键（逗号或换行分隔）" value={ignoredKeys} onChange={(e) => setIgnoredKeys(e.target.value)} />
          <Text variant="secondary" size="xs">这些对象不会在图表中出现。</Text>
        </div>
      </FormDialog>
      <ConfirmDialog
        open={deleteChart !== null}
        onOpenChange={(open) => !open && setDeleteChart(null)}
        title="删除图表"
        description={`确定要删除图表「${deleteChart?.name ?? ''}」吗？`}
        confirmText="删除"
        loading={saving}
        onConfirm={removeChart}
      />
    </DetailPageFrame>
  )
}
