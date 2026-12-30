import { Badge } from '@cloudflare/kumo/components/badge'
import { Button } from '@cloudflare/kumo/components/button'
import { Checkbox } from '@cloudflare/kumo/components/checkbox'
import { LayerCard } from '@cloudflare/kumo/components/layer-card'
import { Table } from '@cloudflare/kumo/components/table'
import { Text } from '@cloudflare/kumo/components/text'
import { Trash2 as TrashIcon } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ApiError, api } from '@/api/client'
import { ConfirmDialog, EmptyState, ErrorBanner, IconActionButton, LoadingState, PageHeader, SuccessBanner } from '@/components/common'

interface NodeTaskItem {
  id: number
  type: string
  isDone: boolean
  isOk: boolean
  error: string
  updatedTime: string
  clusterName: string
  nodeName: string
}

export function NodeTasksPage() {
  const navigate = useNavigate()
  const [items, setItems] = useState<NodeTaskItem[]>([])
  const [selected, setSelected] = useState<number[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [deleteAllOpen, setDeleteAllOpen] = useState(false)

  const load = useCallback(() => {
    setLoading(true)
    setError('')
    api
      .get<{ items: NodeTaskItem[] }>('/clusters/tasks')
      .then((res) => {
        setItems(res.items)
        setSelected((prev) => prev.filter((id) => res.items.some((item) => item.id === id)))
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : '加载任务失败'))
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    load()
  }, [load])

  async function deleteTask(id: number) {
    try {
      await api.delete(`/clusters/tasks/${id}`)
      load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '删除任务失败')
    }
  }

  async function deleteSelected() {
    if (selected.length === 0) return
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.post('/clusters/tasks/delete-batch', { taskIds: selected })
      setNotice('已删除选中的同步任务')
      setSelected([])
      load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '批量删除任务失败')
    } finally {
      setSaving(false)
    }
  }

  async function deleteAll() {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.post('/clusters/tasks/delete-all')
      setDeleteAllOpen(false)
      setSelected([])
      setNotice('已清空全部同步任务')
      load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '清空任务失败')
    } finally {
      setSaving(false)
    }
  }

  function toggleSelected(id: number, checked: boolean) {
    setSelected((prev) => (checked ? [...new Set([...prev, id])] : prev.filter((item) => item !== id)))
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <PageHeader
        title="节点同步任务"
        description="查看正在执行或异常的边缘节点配置同步任务"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {selected.length > 0 && (
              <Button variant="secondary" loading={saving} onClick={() => void deleteSelected()}>
                删除选中 ({selected.length})
              </Button>
            )}
            <Button variant="secondary" disabled={saving || items.length === 0} onClick={() => setDeleteAllOpen(true)}>
              清空全部
            </Button>
            <Button variant="secondary" onClick={load}>
              刷新
            </Button>
          </div>
        }
      />

      {error && <ErrorBanner message={error} onRetry={load} />}
      {notice && <SuccessBanner message={notice} />}

      {loading ? (
        <LoadingState />
      ) : items.length === 0 ? (
        <EmptyState title="暂无同步任务" description="所有边缘节点配置均已同步完成。" />
      ) : (
        <LayerCard className="p-4">
          <Table>
            <Table.Header>
              <Table.Row>
                <Table.Head className="w-10">
                  <Checkbox
                    aria-label="全选任务"
                    checked={selected.length === items.length && items.length > 0}
                    onCheckedChange={(checked) => setSelected(checked === true ? items.map((item) => item.id) : [])}
                  />
                </Table.Head>
                <Table.Head>集群</Table.Head>
                <Table.Head>节点</Table.Head>
                <Table.Head>任务类型</Table.Head>
                <Table.Head>状态</Table.Head>
                <Table.Head>错误信息</Table.Head>
                <Table.Head>更新时间</Table.Head>
                <Table.Head className="w-20">操作</Table.Head>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {items.map((t) => (
                <Table.Row key={t.id}>
                  <Table.Cell>
                    <Checkbox
                      aria-label={`选择任务 ${t.id}`}
                      checked={selected.includes(t.id)}
                      onCheckedChange={(checked) => toggleSelected(t.id, checked === true)}
                    />
                  </Table.Cell>
                  <Table.Cell>
                    <button
                      type="button"
                      className="text-left hover:underline"
                      onClick={() => navigate(`/clusters/tasks/${t.id}`)}
                    >
                      {t.clusterName || '-'}
                    </button>
                  </Table.Cell>
                  <Table.Cell>{t.nodeName || '-'}</Table.Cell>
                  <Table.Cell>{t.type}</Table.Cell>
                  <Table.Cell>
                    {t.isDone ? (
                      t.isOk ? (
                        <Badge variant="success">完成</Badge>
                      ) : (
                        <Badge variant="error">失败</Badge>
                      )
                    ) : (
                      <Badge variant="beta">同步中</Badge>
                    )}
                  </Table.Cell>
                  <Table.Cell>
                    <Text variant="secondary" size="xs">
                      {t.error || '-'}
                    </Text>
                  </Table.Cell>
                  <Table.Cell>
                    <Text variant="secondary" size="xs">
                      {t.updatedTime}
                    </Text>
                  </Table.Cell>
                  <Table.Cell>
                    <IconActionButton label="删除任务" icon={TrashIcon} onClick={() => void deleteTask(t.id)} />
                  </Table.Cell>
                </Table.Row>
              ))}
            </Table.Body>
          </Table>
        </LayerCard>
      )}

      <ConfirmDialog
        open={deleteAllOpen}
        onOpenChange={setDeleteAllOpen}
        title="清空同步任务"
        description="确定要清空全部节点同步任务吗？"
        confirmText="清空"
        loading={saving}
        onConfirm={deleteAll}
      />
    </div>
  )
}
