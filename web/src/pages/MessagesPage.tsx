import { Button } from '@cloudflare/kumo/components/button'
import { Table } from '@/components/common/Table'
import { Text } from '@cloudflare/kumo/components/text'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ApiError, api, type PagedResult } from '@/api/client'
import type { MessageItem } from '@/api/types'
import { EmptyState, ErrorBanner, LevelBadge, LoadingState, PageHeader, PaginationBar } from '@/components/common'

interface MessageLink {
  label: string
  to: string
}

function parseParams(raw: string): unknown {
  if (!raw) return null
  try {
    return JSON.parse(raw)
  } catch {
    return null
  }
}

function messageLinks(msg: MessageItem): MessageLink[] {
  const params = parseParams(msg.params)
  const links: MessageLink[] = []
  const clusterId = msg.cluster?.id ?? 0
  const nodeId = msg.node?.id ?? 0
  const paramMap = params && typeof params === 'object' && !Array.isArray(params) ? (params as Record<string, unknown>) : null
  switch (msg.type) {
    case 'HealthCheckFailed': {
      if (Array.isArray(params)) {
        for (const item of params) {
          const record = item as Record<string, unknown>
          const node = record.node as Record<string, unknown> | undefined
          const id = Number(node?.id ?? 0)
          if (id > 0 && clusterId > 0) {
            links.push({ label: `${String(node?.name ?? `节点 #${id}`)}: ${String(record.error ?? '')}`, to: `/clusters/${clusterId}/nodes/${id}` })
          }
        }
      }
      break
    }
    case 'ClusterDNSSyncFailed':
      if (clusterId > 0) links.push({ label: '查看问题', to: `/dns/clusters/${clusterId}` })
      break
    case 'SSLCertExpiring':
    case 'SSLCertACMETaskSuccess':
    case 'SSLCertACMETaskFailed': {
      const certId = Number(paramMap?.certId ?? 0)
      if (certId > 0) links.push({ label: '查看证书', to: `/servers/certs/${certId}` })
      if (Number(paramMap?.acmeTaskId ?? 0) > 0) links.push({ label: '查看任务', to: '/servers/certs/acme' })
      break
    }
    case 'serverNamesRequireAuditing': {
      const serverId = Number(paramMap?.serverId ?? 0)
      if (serverId > 0) links.push({ label: '去审核', to: `/servers/${serverId}/domains` })
      break
    }
    case 'NodeSchedule':
    case 'NodeOfflineDay':
      if (clusterId > 0 && nodeId > 0) links.push({ label: '查看详情', to: `/clusters/${clusterId}/nodes/${nodeId}` })
      break
  }
  return links
}

export function MessagesPage() {
  const navigate = useNavigate()
  const [data, setData] = useState<PagedResult<MessageItem> | null>(null)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const load = useCallback((targetPage = page) => {
    setLoading(true)
    setError('')
    api
      .get<PagedResult<MessageItem>>('/messages', { page: targetPage, size: pageSize })
      .then((res) => setData(res))
      .catch((err) => setError(err instanceof ApiError ? err.message : '加载消息失败'))
      .finally(() => setLoading(false))
  }, [page, pageSize])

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
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              disabled={submitting || !data || data.items.length === 0}
              onClick={() => data && void markRead(data.items.map((item) => item.id))}
            >
              当前页已读
            </Button>
            <Button
              variant="secondary"
              disabled={submitting || !data || data.items.length === 0}
              onClick={markAllRead}
            >
              全部标为已读
            </Button>
          </div>
        }
      />

      {error && <ErrorBanner message={error} onRetry={() => load(page)} />}

      {loading ? (
        <LoadingState />
      ) : !data || data.items.length === 0 ? (
        <EmptyState title="暂无未读消息" description="所有系统通知都已处理。" />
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
                  <div className="flex flex-col gap-1">
                    <Text size="sm">{msg.body}</Text>
                    {messageLinks(msg).length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {messageLinks(msg).map((link, index) => (
                          <button
                            key={`${link.to}-${index}`}
                            type="button"
                            className="text-sm font-medium text-kumo-brand hover:underline"
                            onClick={() => navigate(link.to)}
                          >
                            {link.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </Table.Cell>
                <Table.Cell>
                  {msg.cluster || msg.node ? (
                    <div className="flex flex-col gap-0.5">
                      {msg.cluster && (
                        <button
                          type="button"
                          className="text-left text-xs text-kumo-brand hover:underline"
                          onClick={() =>
                            navigate(msg.role === 'dns' ? `/dns/clusters/${msg.cluster?.id}` : `/clusters/${msg.cluster?.id}`)
                          }
                        >
                          集群：{msg.cluster.name}
                        </button>
                      )}
                      {msg.node && msg.cluster && (
                        <button
                          type="button"
                          className="text-left text-xs text-kumo-brand hover:underline"
                          onClick={() =>
                            navigate(
                              msg.role === 'dns'
                                ? `/dns/clusters/${msg.cluster?.id}`
                                : `/clusters/${msg.cluster?.id}/nodes/${msg.node?.id}`,
                            )
                          }
                        >
                          节点：{msg.node.name}
                        </button>
                      )}
                    </div>
                  ) : (
                    <Text variant="secondary" size="xs">
                      {msg.role || '-'}
                    </Text>
                  )}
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
      )}
    </div>
  )
}
