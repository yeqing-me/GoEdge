import { Button } from '@cloudflare/kumo/components/button'
import { Input } from '@cloudflare/kumo/components/input'
import { Select } from '@cloudflare/kumo/components/select'
import { Table } from '@/components/common/Table'
import { Tabs } from '@cloudflare/kumo/components/tabs'
import { Text } from '@cloudflare/kumo/components/text'
import { useCallback, useEffect, useState } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { ApiError, api, type PagedResult } from '@/api/client'
import {
  ConfirmDialog,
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
  nodeName?: string
  clusterName?: string
  serverId?: number
  serverName?: string
  count: number
  createdTime: string
}

export function NodeLogsPage() {
  const params = useParams()
  const [searchParams] = useSearchParams()
  const nodeId = params.nodeId || searchParams.get('nodeId') || ''
  const [data, setData] = useState<PagedResult<NodeLogItem> | null>(null)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [logType, setLogType] = useState('')
  const [level, setLevel] = useState('')
  const [tag, setTag] = useState('')
  const [clusterId, setClusterId] = useState('0')
  const [nodeFilterId, setNodeFilterId] = useState('0')
  const [clusters, setClusters] = useState<{ id: number; name: string }[]>([])
  const [nodes, setNodes] = useState<{ id: number; name: string }[]>([])
  const [keyword, setKeyword] = useState('')
  const [searchInput, setSearchInput] = useState('')
  const [dayFrom, setDayFrom] = useState('')
  const [dayTo, setDayTo] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [saving, setSaving] = useState(false)

  const load = useCallback(
    (p = page) => {
      setLoading(true)
      setError('')
      api
        .get<PagedResult<NodeLogItem>>('/clusters/logs', {
          page: p,
          size: pageSize,
          type: logType || undefined,
          level: level || undefined,
          keyword: keyword || undefined,
          dayFrom: dayFrom || undefined,
          dayTo: dayTo || undefined,
          tag: tag || undefined,
          clusterId: Number(clusterId) || undefined,
          nodeId: nodeId || (Number(nodeFilterId) || undefined),
        })
        .then(setData)
        .catch((err) => setError(err instanceof ApiError ? err.message : '加载节点日志失败'))
        .finally(() => setLoading(false))
    },
    [page, pageSize, logType, level, keyword, dayFrom, dayTo, tag, clusterId, nodeId, nodeFilterId],
  )

  useEffect(() => {
    load(page)
  }, [page, load])

  useEffect(() => {
    api.get<PagedResult<{ id: number; name: string }>>('/clusters', { page: 1, size: 200 }).then((res) => setClusters(res.items)).catch(() => {})
  }, [])

  useEffect(() => {
    const cid = Number(clusterId) || 0
    if (!cid) {
      setNodes([])
      setNodeFilterId('0')
      return
    }
    api.get<{ items: { id: number; name: string }[] }>(`/clusters/${cid}/node-options`).then((res) => setNodes(res.items ?? [])).catch(() => setNodes([]))
  }, [clusterId])

  async function postAction(url: string, body: Record<string, unknown>, message: string) {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.post(url, body)
      setNotice(message)
      load(1)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '操作失败')
    } finally {
      setSaving(false)
    }
  }

  async function fixAll() {
    await postAction('/clusters/logs/fix', { ids: [] }, '已将所有日志标记为已修复')
  }

  async function fixPage() {
    const ids = (data?.items ?? []).map((item) => item.id)
    if (ids.length === 0) return
    await postAction('/clusters/logs/fix', { ids }, '已将本页日志标记为已修复')
  }

  async function readPage() {
    const ids = (data?.items ?? []).map((item) => item.id)
    if (ids.length === 0) return
    await postAction('/clusters/logs/read', { logIds: ids }, '已将本页日志标记为已读')
  }

  async function readAll() {
    await postAction('/clusters/logs/read-all', {}, '已将全部日志标记为已读')
  }

  async function fixOne(id: number) {
    await postAction('/clusters/logs/fix', { ids: [id] }, '日志已标记为已修复')
  }

  async function readOne(id: number) {
    await postAction('/clusters/logs/read', { logIds: [id] }, '日志已标记为已读')
  }

  async function deleteMatching() {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.post('/clusters/logs/delete', {
        keyword,
        level,
        type: logType,
        tag,
        dayFrom,
        dayTo,
        clusterId: Number(clusterId) || 0,
        nodeId: nodeId ? Number(nodeId) : Number(nodeFilterId) || 0,
      })
      setDeleteOpen(false)
      setNotice('已删除匹配的运行日志')
      load(1)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '删除日志失败')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <PageHeader
        title="节点日志"
        description="查看边缘节点上报的错误、警告和运行日志"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" onClick={() => void readAll()}>
              全部已读
            </Button>
            <Button variant="secondary" onClick={() => void fixAll()}>
              全部标为已修复
            </Button>
          </div>
        }
      />

      <Tabs className="w-fit max-w-full"
        variant="underline"
        value={logType}
        onValueChange={(v) => {
          setLogType(String(v ?? ''))
          setPage(1)
        }}
        tabs={[
          { value: '', label: '全部日志' },
          { value: 'unread', label: '未读日志' },
          { value: 'needFix', label: '需修复' },
        ]}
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
            { value: 'error', label: '错误' },
            { value: 'warning', label: '警告' },
            { value: 'info', label: '信息' },
            { value: 'success', label: '成功' },
          ]}
        />
        <Input
          placeholder="日志标签，如 NODE..."
          aria-label="日志标签"
          value={tag}
          onChange={(e) => {
            setTag(e.target.value)
            setPage(1)
          }}
          className="w-36"
        />
        <Select
          aria-label="日志集群"
          value={clusterId}
          onValueChange={(v) => {
            setClusterId(String(v ?? '0'))
            setPage(1)
          }}
          items={[{ value: '0', label: '全部集群' }, ...clusters.map((c) => ({ value: String(c.id), label: c.name }))]}
        />
        <Select
          aria-label="日志节点"
          value={nodeFilterId}
          onValueChange={(v) => {
            setNodeFilterId(String(v ?? '0'))
            setPage(1)
          }}
          items={[{ value: '0', label: '全部节点' }, ...nodes.map((n) => ({ value: String(n.id), label: n.name }))]}
        />
        <Input
          placeholder="搜索日志关键词..."
          aria-label="搜索日志关键词"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          className="w-64"
        />
        <Button type="submit" variant="secondary" loading={saving}>
          搜索
        </Button>
        {keyword && (
          <Button type="button" variant="destructive" disabled={saving} onClick={() => setDeleteOpen(true)}>
            删除匹配日志
          </Button>
        )}
      </form>

      {logType === 'unread' && data && data.items.length > 0 && (
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" disabled={saving} onClick={() => void readPage()}>
            本页已读
          </Button>
        </div>
      )}
      {logType === 'needFix' && data && data.items.length > 0 && (
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" disabled={saving} onClick={() => void fixPage()}>
            本页已修复
          </Button>
        </div>
      )}

      {error && <ErrorBanner message={error} onRetry={() => load(page)} />}
      {notice && <SuccessBanner message={notice} />}

      {loading ? (
        <LoadingState />
      ) : !data || data.items.length === 0 ? (
        <EmptyState title="暂无节点日志" />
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
              <Table.Head className="w-32">标签</Table.Head>
              <Table.Head>集群 / 节点 / 网站</Table.Head>
              <Table.Head>日志描述</Table.Head>
              <Table.Head className="w-20">次数</Table.Head>
              <Table.Head className="w-44">时间</Table.Head>
              <Table.Head className="w-32">操作</Table.Head>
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
                  <Text variant="secondary" size="xs">
                    {[item.clusterName, item.nodeName, item.serverName].filter(Boolean).join(' / ') || '-'}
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
                <Table.Cell>
                  <div className="flex items-center gap-1">
                    {!item.isFixed && (
                      <Button variant="ghost" size="sm" disabled={saving} onClick={() => void fixOne(item.id)}>
                        已修复
                      </Button>
                    )}
                    {item.isFixed && !item.isRead && (
                      <Button variant="ghost" size="sm" disabled={saving} onClick={() => void readOne(item.id)}>
                        已读
                      </Button>
                    )}
                    {item.isFixed && item.isRead && (
                      <Text variant="secondary" size="xs">
                        已读
                      </Text>
                    )}
                  </div>
                </Table.Cell>
              </Table.Row>
            ))}
          </Table.Body>
        </Table>
      )}

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="删除匹配日志"
        description={`确定要删除关键词「${keyword}」匹配的运行日志吗？`}
        confirmText="删除"
        loading={saving}
        onConfirm={deleteMatching}
      />
    </div>
  )
}
