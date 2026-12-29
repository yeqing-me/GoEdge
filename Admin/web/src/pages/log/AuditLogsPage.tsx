import { Button } from '@cloudflare/kumo/components/button'
import { Input } from '@cloudflare/kumo/components/input'
import { LayerCard } from '@cloudflare/kumo/components/layer-card'
import { Select } from '@cloudflare/kumo/components/select'
import { Table } from '@cloudflare/kumo/components/table'
import { Text } from '@cloudflare/kumo/components/text'
import { TrashIcon } from '@phosphor-icons/react'
import { useCallback, useEffect, useState } from 'react'
import { ApiError, api, type PagedResult } from '@/api/client'
import {
  ConfirmDialog,
  EmptyState,
  ErrorBanner,
  IconActionButton,
  LevelBadge,
  LoadingState,
  PageHeader,
  PaginationBar,
  SuccessBanner,
} from '@/components/common'

interface AuditLogItem {
  id: number
  level: string
  description: string
  userName: string
  ip: string
  action: string
  createdTime: string
}

export function AuditLogsPage() {
  const [data, setData] = useState<PagedResult<AuditLogItem> | null>(null)
  const [page, setPage] = useState(1)
  const [level, setLevel] = useState('')
  const [keyword, setKeyword] = useState('')
  const [searchInput, setSearchInput] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [cleanOpen, setCleanOpen] = useState(false)
  const [cleaning, setCleaning] = useState(false)

  const load = useCallback(
    (p = page) => {
      setLoading(true)
      setError('')
      api
        .get<PagedResult<AuditLogItem>>('/logs', { page: p, size: 20, level, keyword })
        .then(setData)
        .catch((err) => setError(err instanceof ApiError ? err.message : '加载审计日志失败'))
        .finally(() => setLoading(false))
    },
    [page, level, keyword],
  )

  useEffect(() => {
    load(page)
  }, [page, load])

  async function cleanOldLogs() {
    setCleaning(true)
    setError('')
    try {
      await api.post('/logs/clean', { days: 30 })
      setCleanOpen(false)
      setNotice('已清理 30 天前的审计日志')
      load(1)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '清理失败')
    } finally {
      setCleaning(false)
    }
  }

  async function deleteLog(id: number) {
    try {
      await api.delete(`/logs/${id}`)
      load(page)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '删除失败')
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <PageHeader
        title="审计日志"
        description="记录管理员与平台用户的系统操作行为"
        actions={
          <Button variant="secondary" size="sm" onClick={() => setCleanOpen(true)}>
            清理 30 天前日志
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
              { value: 'info', label: '信息' },
              { value: 'warn', label: '警告' },
              { value: 'error', label: '错误' },
            ]}
          />
          <Input
            placeholder="搜索操作描述、IP..."
            aria-label="搜索审计日志"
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
        <EmptyState title="暂无审计日志" />
      ) : (
        <LayerCard className="p-4">
          <div className="overflow-x-auto">
            <Table>
              <Table.Header>
                <Table.Row>
                  <Table.Head className="w-20">级别</Table.Head>
                  <Table.Head className="w-32">操作者</Table.Head>
                  <Table.Head>操作内容</Table.Head>
                  <Table.Head className="w-36">来源 IP</Table.Head>
                  <Table.Head className="w-44">时间</Table.Head>
                  <Table.Head className="w-16">操作</Table.Head>
                </Table.Row>
              </Table.Header>
              <Table.Body>
                {data.items.map((item) => (
                  <Table.Row key={item.id}>
                    <Table.Cell>
                      <LevelBadge level={item.level} />
                    </Table.Cell>
                    <Table.Cell>{item.userName || '-'}</Table.Cell>
                    <Table.Cell>
                      <div className="flex flex-col">
                        <Text size="sm">{item.description}</Text>
                        <Text variant="secondary" size="xs">
                          {item.action}
                        </Text>
                      </div>
                    </Table.Cell>
                    <Table.Cell>
                      <Text variant="secondary" size="xs">
                        {item.ip || '-'}
                      </Text>
                    </Table.Cell>
                    <Table.Cell>
                      <Text variant="secondary" size="xs">
                        {item.createdTime}
                      </Text>
                    </Table.Cell>
                    <Table.Cell>
                      <IconActionButton label="删除日志" icon={TrashIcon} onClick={() => deleteLog(item.id)} />
                    </Table.Cell>
                  </Table.Row>
                ))}
              </Table.Body>
            </Table>
          </div>
          <PaginationBar page={data.page} perPage={data.size} total={data.total} onPageChange={setPage} />
        </LayerCard>
      )}

      <ConfirmDialog
        open={cleanOpen}
        onOpenChange={setCleanOpen}
        title="清理审计日志"
        description="确定要永久删除 30 天前的所有审计日志吗？"
        confirmText="清理"
        loading={cleaning}
        onConfirm={cleanOldLogs}
      />
    </div>
  )
}
