import { Badge } from '@cloudflare/kumo/components/badge'
import { Button } from '@cloudflare/kumo/components/button'
import { Input } from '@cloudflare/kumo/components/input'
import { Select } from '@cloudflare/kumo/components/select'
import { Switch } from '@cloudflare/kumo/components/switch'
import { Text } from '@cloudflare/kumo/components/text'
import { Table } from '@/components/common/Table'
import { Plus as PlusIcon, Trash2 as TrashIcon } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ApiError, api, type PagedResult } from '@/api/client'
import {
  ConfirmDialog,
  EmptyState,
  ErrorBanner,
  FormDialog,
  IconActionButton,
  LoadingState,
  PageHeader,
  PaginationBar,
  StatusBadge,
} from '@/components/common'
import { MetricKeyDescriptions } from '@/components/MetricKeyDescriptions'

interface MetricItem {
  id: number
  name: string
  code: string
  category: string
  period: number
  periodUnit: string
  keys: string[]
  value: string
  isOn: boolean
}

export function MetricsPage() {
  const navigate = useNavigate()
  const [data, setData] = useState<PagedResult<MetricItem> | null>(null)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [deleteTarget, setDeleteTarget] = useState<MetricItem | null>(null)
  const [saving, setSaving] = useState(false)
  const [createOpen, setCreateOpen] = useState(false)
  const [name, setName] = useState('')
  const [category, setCategory] = useState('http')
  const [keys, setKeys] = useState('')
  const [period, setPeriod] = useState('30')
  const [periodUnit, setPeriodUnit] = useState('day')
  const [expiresPeriod, setExpiresPeriod] = useState('0')
  const [value, setValue] = useState('${countRequest}')
  const [isPublic, setIsPublic] = useState(false)

  const load = useCallback(
    (p = page) => {
      setLoading(true)
      setError('')
      api
        .get<PagedResult<MetricItem>>('/servers/metrics', { page: p, size: pageSize, category })
        .then(setData)
        .catch((err) => setError(err instanceof ApiError ? err.message : '加载统计指标失败'))
        .finally(() => setLoading(false))
    },
    [page, pageSize, category],
  )

  useEffect(() => {
    load(page)
  }, [page, load])

  async function handleCreate() {
    setSaving(true)
    setError('')
    try {
      await api.post('/servers/metrics', {
        name,
        category,
        keys: keys.split(/[\n,]+/).map((s) => s.trim()).filter(Boolean),
        period: Number(period) || 30,
        periodUnit,
        expiresPeriod: Number(expiresPeriod) || 0,
        value,
        isPublic,
      })
      setCreateOpen(false)
      setName('')
      setKeys('')
      setExpiresPeriod('0')
      load(1)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '创建统计指标失败')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return
    setSaving(true)
    try {
      await api.delete(`/servers/metrics/${deleteTarget.id}`)
      setDeleteTarget(null)
      load(page)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '删除失败')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <PageHeader
        title="统计指标"
        description="管理用于网站流量与请求维度分析的自定义统计指标"
        actions={
          <Button variant="primary" icon={PlusIcon} onClick={() => setCreateOpen(true)}>
            创建指标
          </Button>
        }
      />

      {error && <ErrorBanner message={error} onRetry={() => load(page)} />}

      {loading ? (
        <LoadingState />
      ) : !data || data.items.length === 0 ? (
        <EmptyState title="暂无统计指标" />
      ) : (
        <Table
          footer={
            <PaginationBar
              page={data.page}
              perPage={data.size}
              total={data.total}
              onPageChange={setPage}
              onPerPageChange={(size) => {
                setPageSize(size)
                setPage(1)
              }}
            />
          }
        >
          <Table.Header>
            <Table.Row>
              <Table.Head>指标名称</Table.Head>
              <Table.Head>统计对象</Table.Head>
              <Table.Head>周期</Table.Head>
              <Table.Head>数值</Table.Head>
              <Table.Head>状态</Table.Head>
              <Table.Head className="w-20">操作</Table.Head>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {data.items.map((item) => (
              <Table.Row
                key={item.id}
                className="cursor-pointer"
                onClick={() => navigate(`/servers/metrics/${item.id}`)}
              >
                <Table.Cell>
                  <span className="font-medium text-kumo-default">{item.name}</span>
                </Table.Cell>
                <Table.Cell>
                  <div className="flex flex-wrap gap-1">
                    {(item.keys ?? []).map((k) => (
                      <Badge key={k} variant="secondary">
                        {k}
                      </Badge>
                    ))}
                  </div>
                </Table.Cell>
                <Table.Cell>
                  {item.period} {item.periodUnit}
                </Table.Cell>
                <Table.Cell>{item.value}</Table.Cell>
                <Table.Cell>
                  <StatusBadge active={item.isOn} />
                </Table.Cell>
                <Table.Cell onClick={(e) => e.stopPropagation()}>
                  <IconActionButton label="删除指标" icon={TrashIcon} onClick={() => setDeleteTarget(item)} />
                </Table.Cell>
              </Table.Row>
            ))}
          </Table.Body>
        </Table>
      )}

      <FormDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        title="创建统计指标"
        loading={saving}
        onSubmit={handleCreate}
      >
        <Input label="指标名称 *" value={name} onChange={(e) => setName(e.target.value)} />
        <Select
          label="指标类型"
          value={category}
          onValueChange={(v) => setCategory(String(v ?? 'http'))}
          items={[
            { value: 'http', label: 'HTTP' },
            { value: 'tcp', label: 'TCP' },
            { value: 'udp', label: 'UDP' },
          ]}
        />
        <div className="flex flex-col gap-1">
          <Input
            label="统计对象（逗号或换行分隔）*"
            placeholder="serverId, domain"
            value={keys}
            onChange={(e) => setKeys(e.target.value)}
          />
          <Text variant="secondary" size="xs">{'可使用 ${remoteAddr}、${requestPath}、${host} 等请求变量，多个对象用逗号或换行分隔。'}</Text>
          <MetricKeyDescriptions />
        </div>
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
        <Select
          label="统计数值"
          value={value}
          onValueChange={(v) => setValue(String(v ?? '${countRequest}'))}
          items={
            category === 'http'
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
        <div className="flex flex-col gap-1">
          <Switch label="公用（所有集群自动使用此指标）" checked={isPublic} onCheckedChange={setIsPublic} />
          <Text variant="secondary" size="xs">选中表示所有集群自动使用此指标。</Text>
        </div>
      </FormDialog>

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="删除统计指标"
        description={`确定要删除统计指标「${deleteTarget?.name ?? ''}」吗？`}
        confirmText="删除"
        loading={saving}
        onConfirm={handleDelete}
      />
    </div>
  )
}
