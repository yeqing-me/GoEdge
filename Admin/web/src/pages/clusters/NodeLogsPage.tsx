import { Button } from '@cloudflare/kumo/components/button'
import { Input } from '@cloudflare/kumo/components/input'
import { LayerCard } from '@cloudflare/kumo/components/layer-card'
import { Select } from '@cloudflare/kumo/components/select'
import { Table } from '@cloudflare/kumo/components/table'
import { Text } from '@cloudflare/kumo/components/text'
import { useCallback, useEffect, useState } from 'react'
import { ApiError, api, type PagedResult } from '@/api/client'
import {
  EmptyState,
  ErrorBanner,
  LevelBadge,
  LoadingState,
  PageHeader,
  PaginationBar,
  SuccessBanner,
} from '@/components/common'

interface NodeLogItem {
  id: number
  tag: string
  description: string
  level: string
  isFixed: boolean
  isRead: boolean
  nodeId: number
  count: number
  createdTime: string
}

export function NodeLogsPage() {
  const [data, setData] = useState<PagedResult<NodeLogItem> | null>(null)
  const [page, setPage] = useState(1)
  const [level, setLevel] = useState('')
  const [keyword, setKeyword] = useState('')
  const [searchInput, setSearchInput] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const load = useCallback(
    (p = page) => {
      setLoading(true)
      setError('')
      api
        .get<PagedResult<NodeLogItem>>('/clusters/logs', { page: p, size: 20, level, keyword })
        .then(setData)
        .catch((err) => setError(err instanceof ApiError ? err.message : '加载节点日志失败'))
        .finally(() => setLoading(false))
    },
    [page, level, keyword],
  )

  useEffect(() => {
    load(page)
  }, [page, load])

  async function fixAll() {
    setError('')
    setNotice('')
    try {
      await api.post('/clusters/logs/fix', { ids: [] })
      setNotice('已将所有日志标记为已修复')
      load(1)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '操作失败')
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <PageHeader
        title="节点运行日志"
        description="查看边缘节点上报的错误、警告和运行日志"
        actions={
          <Button variant="secondary" size="sm" onClick={fixAll}>
            全部标为已修复
          </Button>
        }
      />

      <LayerCard className="p-4">
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            setPage(1)
            setKeyword(searchInput.trim())
          }}
        >
          <Select
            aria-label="日志级别"
            value={level}
            onValueChange={(v) => {
              setLevel(String(v ?? ''))
              setPage(1)
            }}
            items={[
              { value: '', label: '全部级别' },
              { value: 'error', label: '错误' },
              { value: 'warning', label: '警告' },
              { value: 'info', label: '信息' },
            ]}
          />
          <Input
            placeholder="搜索日志关键词..."
            aria-label="搜索日志关键词"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            className="w-64"
          />
          <Button type="submit" variant="secondary" size="sm">
            搜索
          </Button>
        </form>
      </LayerCard>

      {error && <ErrorBanner message={error} onRetry={() => load(page)} />}
      {notice && <SuccessBanner message={notice} />}

      {loading ? (
        <LoadingState />
      ) : !data || data.items.length === 0 ? (
        <EmptyState title="暂无节点日志" />
      ) : (
        <LayerCard className="p-4">
          <div className="overflow-x-auto">
            <Table>
              <Table.Header>
                <Table.Row>
                  <Table.Head className="w-24">级别</Table.Head>
                  <Table.Head className="w-32">标签</Table.Head>
                  <Table.Head>日志描述</Table.Head>
                  <Table.Head className="w-20">次数</Table.Head>
                  <Table.Head className="w-44">时间</Table.Head>
                </Table.Row>
              </Table.Header>
              <Table.Body>
                {data.items.map((item) => (
                  <Table.Row key={item.id}>
                    <Table.Cell>
                      <LevelBadge level={item.level} />
                    </Table.Cell>
                    <Table.Cell>
                      <Text variant="secondary" size="xs">
                        {item.tag || '-'}
                      </Text>
                    </Table.Cell>
                    <Table.Cell>
                      <Text size="sm">{item.description}</Text>
                    </Table.Cell>
                    <Table.Cell>{item.count || 1}</Table.Cell>
                    <Table.Cell>
                      <Text variant="secondary" size="xs">
                        {item.createdTime}
                      </Text>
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
