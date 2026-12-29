import { Badge } from '@cloudflare/kumo/components/badge'
import { Button } from '@cloudflare/kumo/components/button'
import { LayerCard } from '@cloudflare/kumo/components/layer-card'
import { Table } from '@cloudflare/kumo/components/table'
import { Text } from '@cloudflare/kumo/components/text'
import { TrashIcon } from '@phosphor-icons/react'
import { useCallback, useEffect, useState } from 'react'
import { ApiError, api } from '@/api/client'
import { EmptyState, ErrorBanner, IconActionButton, LoadingState, PageHeader } from '@/components/common'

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
  const [items, setItems] = useState<NodeTaskItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(() => {
    setLoading(true)
    setError('')
    api
      .get<{ items: NodeTaskItem[] }>('/clusters/tasks')
      .then((res) => setItems(res.items))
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

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <PageHeader
        title="节点同步任务"
        description="查看正在执行或异常的边缘节点配置同步任务"
        actions={
          <Button variant="secondary" size="sm" onClick={load}>
            刷新
          </Button>
        }
      />

      {error && <ErrorBanner message={error} onRetry={load} />}

      {loading ? (
        <LoadingState />
      ) : items.length === 0 ? (
        <EmptyState title="暂无同步任务" description="所有边缘节点配置均已同步完成。" />
      ) : (
        <LayerCard className="p-4">
          <Table>
            <Table.Header>
              <Table.Row>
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
                  <Table.Cell>{t.clusterName || '-'}</Table.Cell>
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
                    <IconActionButton label="删除任务" icon={TrashIcon} onClick={() => deleteTask(t.id)} />
                  </Table.Cell>
                </Table.Row>
              ))}
            </Table.Body>
          </Table>
        </LayerCard>
      )}
    </div>
  )
}
