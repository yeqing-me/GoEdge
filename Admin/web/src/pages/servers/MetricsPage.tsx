import { Badge } from '@cloudflare/kumo/components/badge'
import { LayerCard } from '@cloudflare/kumo/components/layer-card'
import { Table } from '@cloudflare/kumo/components/table'
import { TrashIcon } from '@phosphor-icons/react'
import { useCallback, useEffect, useState } from 'react'
import { ApiError, api, type PagedResult } from '@/api/client'
import {
  ConfirmDialog,
  EmptyState,
  ErrorBanner,
  IconActionButton,
  LoadingState,
  PageHeader,
  PaginationBar,
  StatusBadge,
} from '@/components/common'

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
  const [data, setData] = useState<PagedResult<MetricItem> | null>(null)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [deleteTarget, setDeleteTarget] = useState<MetricItem | null>(null)
  const [saving, setSaving] = useState(false)

  const load = useCallback(
    (p = page) => {
      setLoading(true)
      setError('')
      api
        .get<PagedResult<MetricItem>>('/servers/metrics', { page: p, size: 20 })
        .then(setData)
        .catch((err) => setError(err instanceof ApiError ? err.message : '加载统计指标失败'))
        .finally(() => setLoading(false))
    },
    [page],
  )

  useEffect(() => {
    load(page)
  }, [page, load])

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
      <PageHeader title="统计指标" description="管理用于网站流量与请求维度分析的自定义统计指标" />

      {error && <ErrorBanner message={error} onRetry={() => load(page)} />}

      {loading ? (
        <LoadingState />
      ) : !data || data.items.length === 0 ? (
        <EmptyState title="暂无统计指标" />
      ) : (
        <LayerCard className="p-4">
          <Table>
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
                <Table.Row key={item.id}>
                  <Table.Cell>{item.name}</Table.Cell>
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
                  <Table.Cell>
                    <IconActionButton label="删除指标" icon={TrashIcon} onClick={() => setDeleteTarget(item)} />
                  </Table.Cell>
                </Table.Row>
              ))}
            </Table.Body>
          </Table>
          <PaginationBar page={data.page} perPage={data.size} total={data.total} onPageChange={setPage} />
        </LayerCard>
      )}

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
