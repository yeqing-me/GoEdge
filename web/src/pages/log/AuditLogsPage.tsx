import { Button } from '@cloudflare/kumo/components/button'
import { Input } from '@cloudflare/kumo/components/input'
import { Select } from '@cloudflare/kumo/components/select'
import { Table } from '@/components/common/Table'
import { Text } from '@cloudflare/kumo/components/text'
import { Trash2 as TrashIcon } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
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
  region?: string
  action: string
  createdTime: string
}

export function AuditLogsPage() {
  const navigate = useNavigate()
  const [data, setData] = useState<PagedResult<AuditLogItem> | null>(null)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [level, setLevel] = useState('')
  const [dayFrom, setDayFrom] = useState('')
  const [dayTo, setDayTo] = useState('')
  const [userType, setUserType] = useState('')
  const [keyword, setKeyword] = useState('')
  const [searchInput, setSearchInput] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [cleanOpen, setCleanOpen] = useState(false)
  const [cleaning, setCleaning] = useState(false)
  const [logConfig, setLogConfig] = useState<{ canDelete?: boolean; canClean?: boolean }>({})

  const load = useCallback(
    (p = page) => {
      setLoading(true)
      setError('')
      api
        .get<PagedResult<AuditLogItem>>('/logs', {
          page: p,
          size: pageSize,
          level,
          dayFrom,
          dayTo,
          userType,
          keyword,
        })
        .then(setData)
        .catch((err) => setError(err instanceof ApiError ? err.message : '加载日志审计失败'))
        .finally(() => setLoading(false))
    },
    [page, pageSize, level, dayFrom, dayTo, userType, keyword],
  )

  useEffect(() => {
    load(page)
  }, [page, load])

  useEffect(() => {
    api
      .get<{ canDelete?: boolean; canClean?: boolean }>('/logs/settings')
      .then(setLogConfig)
      .catch(() => {})
  }, [])

  async function cleanOldLogs() {
    setCleaning(true)
    setError('')
    try {
      await api.post('/logs/clean', { days: 30 })
      setCleanOpen(false)
      setNotice('已清理 30 天前的日志审计')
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
        title="日志审计"
        description="记录管理员与平台用户的系统操作行为"
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={() => navigate('/log/settings')}>
              日志设置
            </Button>
            <Button variant="secondary" size="sm" onClick={() => navigate('/log/clean')}>
              清理日志
            </Button>
            {logConfig.canClean !== false && (
              <Button variant="secondary" size="sm" onClick={() => setCleanOpen(true)}>
                清理 30 天前日志
              </Button>
            )}
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                const search = new URLSearchParams()
                if (dayFrom) search.set('dayFrom', dayFrom)
                if (dayTo) search.set('dayTo', dayTo)
                if (keyword) search.set('keyword', keyword)
                if (level) search.set('level', level)
                if (userType) search.set('userType', userType)
                window.location.href = `/api/v1/logs/export?${search.toString()}`
              }}
            >
              导出 Excel
            </Button>
          </div>
        }
      />

      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          setPage(1)
          setKeyword(searchInput.trim())
        }}
      >
        <Input
          type="date"
          aria-label="开始日期"
          value={dayFrom}
          onChange={(e) => setDayFrom(e.target.value)}
          className="w-40"
        />
        <Input
          type="date"
          aria-label="结束日期"
          value={dayTo}
          onChange={(e) => setDayTo(e.target.value)}
          className="w-40"
        />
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
        <Select
          aria-label="用户类型"
          value={userType}
          onValueChange={(v) => {
            setUserType(String(v ?? ''))
            setPage(1)
          }}
          items={[
            { value: '', label: '全部用户类型' },
            { value: 'admin', label: '管理员' },
            { value: 'user', label: '用户' },
          ]}
        />
        <Input
          placeholder="搜索操作描述、IP..."
          aria-label="搜索日志审计"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          className="w-64"
        />
        <Button type="submit" variant="secondary">
          搜索
        </Button>
        {(dayFrom || dayTo || keyword || level || userType || searchInput) && (
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              setDayFrom('')
              setDayTo('')
              setLevel('')
              setUserType('')
              setKeyword('')
              setSearchInput('')
              setPage(1)
            }}
          >
            清除条件
          </Button>
        )}
      </form>

      {error && <ErrorBanner message={error} onRetry={() => load(page)} />}
      {notice && <SuccessBanner message={notice} />}

      {loading ? (
        <LoadingState />
      ) : !data || data.items.length === 0 ? (
        <EmptyState title="暂无日志审计" />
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
              <Table.Head className="w-20">级别</Table.Head>
              <Table.Head className="w-32">操作者</Table.Head>
              <Table.Head>操作内容</Table.Head>
              <Table.Head className="w-48">来源 IP / 区域</Table.Head>
              <Table.Head className="w-44">时间</Table.Head>
              {logConfig.canDelete !== false && <Table.Head className="w-16">操作</Table.Head>}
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
                    {item.region ? ` (${item.region})` : ''}
                  </Text>
                </Table.Cell>
                <Table.Cell>
                  <Text variant="secondary" size="xs">
                    {item.createdTime}
                  </Text>
                </Table.Cell>
                {logConfig.canDelete !== false && (
                  <Table.Cell>
                    <IconActionButton label="删除日志" icon={TrashIcon} onClick={() => deleteLog(item.id)} />
                  </Table.Cell>
                )}
              </Table.Row>
            ))}
          </Table.Body>
        </Table>
      )}

      <ConfirmDialog
        open={cleanOpen}
        onOpenChange={setCleanOpen}
        title="清理日志审计"
        description="确定要永久删除 30 天前的所有日志审计吗？"
        confirmText="清理"
        loading={cleaning}
        onConfirm={cleanOldLogs}
      />
    </div>
  )
}
