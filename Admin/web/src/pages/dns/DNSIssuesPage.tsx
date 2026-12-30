import { Badge } from '@cloudflare/kumo/components/badge'
import { Button } from '@cloudflare/kumo/components/button'
import { LayerCard } from '@cloudflare/kumo/components/layer-card'
import { Table } from '@cloudflare/kumo/components/table'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ApiError, api } from '@/api/client'
import { EmptyState, ErrorBanner, LoadingState, PageHeader } from '@/components/common'

interface DNSIssueItem {
  target: string
  targetId: number
  type: string
  description: string
  mustFix: boolean
  params?: Record<string, string>
}

export function DNSIssuesPage() {
  const navigate = useNavigate()
  const [items, setItems] = useState<DNSIssueItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(() => {
    setLoading(true)
    setError('')
    api
      .get<{ items: DNSIssueItem[] }>('/dns/issues')
      .then((res) => setItems(res.items))
      .catch((err) => setError(err instanceof ApiError ? err.message : '加载 DNS 问题失败'))
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    load()
  }, [load])

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <PageHeader
        title="DNS 问题修复"
        description="自动检测集群与网站域名解析配置异常"
        actions={
          <Button variant="secondary" onClick={load}>
            重新检测
          </Button>
        }
      />

      {error && <ErrorBanner message={error} onRetry={load} />}

      {loading ? (
        <LoadingState />
      ) : items.length === 0 ? (
        <EmptyState title="未发现 DNS 配置问题" description="当前所有集群和网站的 DNS 解析均正常。" />
      ) : (
        <LayerCard className="p-4">
          <Table>
            <Table.Header>
              <Table.Row>
                <Table.Head>对象</Table.Head>
                <Table.Head>类型</Table.Head>
                <Table.Head>问题描述</Table.Head>
                <Table.Head className="w-28">级别</Table.Head>
                <Table.Head className="w-20">操作</Table.Head>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {items.map((item, idx) => (
                <Table.Row key={`${item.targetId}-${idx}`}>
                  <Table.Cell>{item.target}</Table.Cell>
                  <Table.Cell>{item.type}</Table.Cell>
                  <Table.Cell>{item.description}</Table.Cell>
                  <Table.Cell>
                    <Badge variant={item.mustFix ? 'error' : 'beta'}>
                      {item.mustFix ? '必须修复' : '建议修复'}
                    </Badge>
                  </Table.Cell>
                  <Table.Cell>
                    {item.type === 'cluster' && (
                      <Button variant="ghost" size="sm" onClick={() => navigate(`/clusters/${item.targetId}/settings/dns`)}>
                        修复
                      </Button>
                    )}
                    {item.type === 'node' && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          const clusterId = item.params?.clusterId
                          if (clusterId) navigate(`/clusters/${clusterId}/nodes/${item.targetId}/settings/dns`)
                          else navigate('/clusters')
                        }}
                      >
                        修复
                      </Button>
                    )}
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
