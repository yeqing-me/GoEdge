import { Button } from '@cloudflare/kumo/components/button'
import { LayerCard } from '@cloudflare/kumo/components/layer-card'
import { Table } from '@cloudflare/kumo/components/table'
import { Text } from '@cloudflare/kumo/components/text'
import { useCallback, useEffect, useState } from 'react'
import { ApiError, api, type PagedResult } from '@/api/client'
import type { MessageItem } from '@/api/types'
import { EmptyState, ErrorBanner, LevelBadge, LoadingState, PageHeader, PaginationBar } from '@/components/common'

export function MessagesPage() {
  const [data, setData] = useState<PagedResult<MessageItem> | null>(null)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const load = useCallback((targetPage = page) => {
    setLoading(true)
    setError('')
    api
      .get<PagedResult<MessageItem>>('/messages', { page: targetPage, size: 20 })
      .then((res) => setData(res))
      .catch((err) => setError(err instanceof ApiError ? err.message : '加载消息失败'))
      .finally(() => setLoading(false))
  }, [page])

  useEffect(() => {
    load(page)
  }, [page, load])

  async function markRead(ids: number[]) {
    setSubmitting(true)
    try {
      await api.post('/messages/read', { ids })
      load(page)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '操作失败')
    } finally {
      setSubmitting(false)
    }
  }

  async function markAllRead() {
    setSubmitting(true)
    try {
      await api.post('/messages/read-all')
      setPage(1)
      load(1)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '操作失败')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <PageHeader
        title="系统消息"
        description="未读告警与节点状态通知"
        actions={
          <Button
            variant="secondary"
            size="sm"
            disabled={submitting || !data || data.items.length === 0}
            onClick={markAllRead}
          >
            全部标为已读
          </Button>
        }
      />

      {error && <ErrorBanner message={error} onRetry={() => load(page)} />}

      {loading ? (
        <LoadingState />
      ) : !data || data.items.length === 0 ? (
        <EmptyState title="暂无未读消息" description="所有系统通知都已处理。" />
      ) : (
        <LayerCard className="p-4">
          <div className="overflow-x-auto">
            <Table>
              <Table.Header>
                <Table.Row>
                  <Table.Head className="w-24">级别</Table.Head>
                  <Table.Head>消息内容</Table.Head>
                  <Table.Head className="w-40">来源</Table.Head>
                  <Table.Head className="w-44">时间</Table.Head>
                  <Table.Head className="w-24">操作</Table.Head>
                </Table.Row>
              </Table.Header>
              <Table.Body>
                {data.items.map((msg) => (
                  <Table.Row key={msg.id}>
                    <Table.Cell>
                      <LevelBadge level={msg.level} />
                    </Table.Cell>
                    <Table.Cell>
                      <Text size="sm">{msg.body}</Text>
                    </Table.Cell>
                    <Table.Cell>
                      <Text variant="secondary" size="xs">
                        {msg.cluster?.name || msg.node?.name || msg.role || '-'}
                      </Text>
                    </Table.Cell>
                    <Table.Cell>
                      <Text variant="secondary" size="xs">
                        {msg.datetime}
                      </Text>
                    </Table.Cell>
                    <Table.Cell>
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={submitting}
                        onClick={() => markRead([msg.id])}
                      >
                        已读
                      </Button>
                    </Table.Cell>
                  </Table.Row>
                ))}
              </Table.Body>
            </Table>
          </div>
          <PaginationBar page={data.page} perPage={data.size} total={data.total} onPageChange={setPage} />
        </LayerCard>
      )}
    </div>
  )
}
