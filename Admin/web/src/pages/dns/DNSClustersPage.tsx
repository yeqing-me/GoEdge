import { Badge } from '@cloudflare/kumo/components/badge'
import { Button } from '@cloudflare/kumo/components/button'
import { Table } from '@/components/common/Table'
import { Text } from '@cloudflare/kumo/components/text'
import { RotateCw as ArrowClockwiseIcon } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ApiError, api, type PagedResult } from '@/api/client'
import {
  EmptyState,
  ErrorBanner,
  LoadingState,
  PageHeader,
  PaginationBar,
  SuccessBanner,
} from '@/components/common'

interface DNSClusterItem {
  id: number
  name: string
  dnsName: string
  dnsDomainId: number
  domainName: string
  providerName: string
}

export function DNSClustersPage() {
  const navigate = useNavigate()
  const [data, setData] = useState<PagedResult<DNSClusterItem> | null>(null)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [loading, setLoading] = useState(true)
  const [syncingId, setSyncingId] = useState<number>(0)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const load = useCallback(
    (p = page) => {
      setLoading(true)
      setError('')
      api
        .get<PagedResult<DNSClusterItem>>('/dns/clusters', { page: p, size: pageSize })
        .then(setData)
        .catch((err) => setError(err instanceof ApiError ? err.message : '加载 DNS 集群失败'))
        .finally(() => setLoading(false))
    },
    [page, pageSize],
  )

  useEffect(() => {
    load(page)
  }, [page, load])

  async function syncCluster(clusterId: number) {
    setSyncingId(clusterId)
    setError('')
    setNotice('')
    try {
      await api.post(`/dns/clusters/${clusterId}/sync`)
      setNotice('DNS 解析记录同步已触发')
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '同步失败')
    } finally {
      setSyncingId(0)
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <PageHeader title="DNS 集群" description="查看边缘节点集群绑定的 DNS 域名与服务商，支持一键同步解析记录" />

      {error && <ErrorBanner message={error} onRetry={() => load(page)} />}
      {notice && <SuccessBanner message={notice} />}

      {loading ? (
        <LoadingState />
      ) : !data || data.items.length === 0 ? (
        <EmptyState title="暂无 DNS 集群" />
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
              <Table.Head>集群名称</Table.Head>
              <Table.Head>子域名</Table.Head>
              <Table.Head>DNS 服务商</Table.Head>
              <Table.Head className="w-36">操作</Table.Head>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {data.items.map((item) => (
              <Table.Row
                key={item.id}
                className="cursor-pointer"
                onClick={() => navigate(`/dns/clusters/${item.id}`)}
              >
                <Table.Cell>
                  <span className="font-medium text-kumo-default">{item.name}</span>
                </Table.Cell>
                <Table.Cell>
                  {item.domainName ? (
                    <Badge variant="secondary">
                      {item.dnsName ? `${item.dnsName}.${item.domainName}` : item.domainName}
                    </Badge>
                  ) : (
                    <Text variant="secondary" size="xs">
                      未绑定域名
                    </Text>
                  )}
                </Table.Cell>
                <Table.Cell>{item.providerName || '-'}</Table.Cell>
                <Table.Cell onClick={(e) => e.stopPropagation()}>
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={ArrowClockwiseIcon}
                    disabled={item.dnsDomainId <= 0}
                    loading={syncingId === item.id}
                    onClick={() => syncCluster(item.id)}
                  >
                    同步解析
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
