import { Badge } from '@cloudflare/kumo/components/badge'
import { Button } from '@cloudflare/kumo/components/button'
import { Table } from '@/components/common/Table'
import { Text } from '@cloudflare/kumo/components/text'
import { ArrowLeft as ArrowLeftIcon } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ApiError, api } from '@/api/client'
import { ConfirmDialog, EmptyState, ErrorBanner, LoadingState, PageHeader, SuccessBanner } from '@/components/common'

interface CacheTaskKey {
  id: number
  key: string
  isDone: boolean
  isDoing: boolean
  errors: Record<string, string>
  clusterName: string
}

interface CacheTaskDetail {
  id: number
  type: string
  keyType: string
  description: string
  isDone: boolean
  isOk: boolean
  createdTime: string
  doneTime: string
  keys: CacheTaskKey[]
}

export function CacheTaskDetailPage() {
  const { taskId } = useParams()
  const navigate = useNavigate()
  const [task, setTask] = useState<CacheTaskDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [deleteOpen, setDeleteOpen] = useState(false)

  const load = useCallback(async () => {
    if (!taskId) return
    setLoading(true)
    setError('')
    try {
      setTask(await api.get<CacheTaskDetail>(`/servers/cache-tasks/${taskId}`))
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载缓存任务失败')
    } finally {
      setLoading(false)
    }
  }, [taskId])
  useEffect(() => {
    void load()
  }, [load])

  async function reset() {
    if (!taskId) return
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.post(`/servers/cache-tasks/${taskId}/reset`)
      setNotice('任务已重置')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '重置任务失败')
    } finally {
      setSaving(false)
    }
  }
  async function removeTask() {
    if (!taskId) return
    setSaving(true)
    setError('')
    try {
      await api.delete(`/servers/cache-tasks/${taskId}`)
      navigate('/servers/components/cache/batch', { replace: true })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '删除任务失败')
    } finally {
      setSaving(false)
    }
  }

  if (loading && !task) return <LoadingState />
  if (!task) {
    return (
      <div className="mx-auto w-full max-w-3xl">
        <ErrorBanner message={error || '找不到任务'} onRetry={load} />
      </div>
    )
  }

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <PageHeader
        back={
          <Button variant="ghost" size="sm" icon={ArrowLeftIcon} onClick={() => navigate('/servers/components/cache/batch')}>
            返回缓存任务
          </Button>
        }
        title={`缓存任务 #${task.id}`}
        description={`${task.type === 'fetch' ? '预热' : '刷新'} · ${task.createdTime}`}
        actions={
          <div className="flex items-center gap-2">
            <Button variant="secondary" loading={saving} onClick={reset}>
              重置任务
            </Button>
            <Button variant="destructive" loading={saving} onClick={() => setDeleteOpen(true)}>
              删除任务
            </Button>
          </div>
        }
      />
      {error && <ErrorBanner message={error} onRetry={load} />}
      {notice && <SuccessBanner message={notice} />}
      <div className="flex flex-wrap items-center gap-3 border-t border-kumo-line pt-5">
        <Badge variant={task.isDone ? (task.isOk ? 'success' : 'error') : 'beta'}>
          {task.isDone ? (task.isOk ? '已完成' : '失败') : '执行中'}
        </Badge>
        <Text variant="secondary" size="sm">
          键类型：{task.keyType || 'key'} · 完成时间：{task.doneTime || '-'}
        </Text>
      </div>
      {task.keys.length === 0 ? (
        <EmptyState title="暂无任务键" />
      ) : (
        <Table>
          <Table.Header>
            <Table.Row>
              <Table.Head>URL / 键</Table.Head>
              <Table.Head>集群</Table.Head>
              <Table.Head>状态</Table.Head>
              <Table.Head>错误信息</Table.Head>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {task.keys.map((key) => (
              <Table.Row key={key.id}>
                <Table.Cell>
                  <Text size="sm">{key.key}</Text>
                </Table.Cell>
                <Table.Cell>{key.clusterName || '-'}</Table.Cell>
                <Table.Cell>
                  <Badge variant={key.isDone ? 'success' : key.isDoing ? 'beta' : 'secondary'}>
                    {key.isDone ? '完成' : key.isDoing ? '执行中' : '等待'}
                  </Badge>
                </Table.Cell>
                <Table.Cell>
                  {Object.entries(key.errors ?? {}).length === 0 ? (
                    '-'
                  ) : (
                    <div className="flex flex-col gap-0.5">
                      {Object.entries(key.errors).map(([nodeId, msg]) => (
                        <Text key={nodeId} variant="secondary" size="xs">
                          节点 {nodeId}: {msg}
                        </Text>
                      ))}
                    </div>
                  )}
                </Table.Cell>
              </Table.Row>
            ))}
          </Table.Body>
        </Table>
      )}
      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="删除缓存任务"
        description={`确定要删除缓存任务 #${task.id} 吗？`}
        confirmText="删除"
        loading={saving}
        onConfirm={removeTask}
      />
    </div>
  )
}
