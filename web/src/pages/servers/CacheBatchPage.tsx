import { Badge } from '@cloudflare/kumo/components/badge'
import { Button } from '@cloudflare/kumo/components/button'
import { Textarea } from '@cloudflare/kumo/components/input'
import { LayerCard } from '@cloudflare/kumo/components/layer-card'
import { Select } from '@cloudflare/kumo/components/select'
import { Table } from '@/components/common/Table'
import { Tabs } from '@cloudflare/kumo/components/tabs'
import { Text } from '@cloudflare/kumo/components/text'
import { Trash2 as TrashIcon } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ApiError, api, type PagedResult } from '@/api/client'
import {
  EmptyState,
  ErrorBanner,
  IconActionButton,
  LoadingState,
  PageHeader,
  PaginationBar,
  SuccessBanner,
} from '@/components/common'

interface CacheTaskItem {
  id: number
  type: string
  keyType: string
  description: string
  isDone: boolean
  isOk: boolean
  createdTime: string
}

export function CacheBatchPage() {
  const navigate = useNavigate()
  const [tab, setTab] = useState('purge')
  const [keyType, setKeyType] = useState('key')
  const [urlsText, setUrlsText] = useState('')
  const [tasks, setTasks] = useState<PagedResult<CacheTaskItem> | null>(null)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [failKeys, setFailKeys] = useState<{ key: string; reason: number }[]>([])

  const loadTasks = useCallback(
    (p = page) => {
      setLoading(true)
      api
        .get<PagedResult<CacheTaskItem>>('/servers/cache-tasks', { page: p, size: pageSize })
        .then(setTasks)
        .catch((err) => setError(err instanceof ApiError ? err.message : '加载任务记录失败'))
        .finally(() => setLoading(false))
    },
    [page, pageSize],
  )

  useEffect(() => {
    loadTasks(page)
  }, [page, loadTasks])

  async function submitTask() {
    const keys = urlsText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean)
    if (keys.length === 0) {
      setError('请至少输入一个 URL')
      return
    }
    setSubmitting(true)
    setError('')
    setNotice('')
    setFailKeys([])
    try {
      const res = await api.post<{ submitted?: boolean; failKeys?: { key: string; reason: number }[] }>('/servers/cache-tasks', {
        type: tab === 'fetch' ? 'fetch' : 'purge',
        keyType: tab === 'fetch' ? 'key' : keyType,
        keys,
      })
      if (res.submitted === false) {
        setFailKeys(res.failKeys ?? [])
        setError(`有 ${res.failKeys?.length ?? 0} 个 URL 无法完成操作，请删除后重试`)
        return
      }
      setUrlsText('')
      setNotice(tab === 'fetch' ? '预热任务已提交' : '刷新任务已提交')
      loadTasks(1)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '提交任务失败')
    } finally {
      setSubmitting(false)
    }
  }

  async function deleteTask(id: number) {
    try {
      await api.delete(`/servers/cache-tasks/${id}`)
      loadTasks(page)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '删除任务失败')
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <PageHeader title="刷新 / 预热缓存" description="批量清除边缘节点缓存或主动拉取热门资源预热" />

      {error && <ErrorBanner message={error} />}
      {notice && <SuccessBanner message={notice} />}

      <Tabs className="w-fit max-w-full"
        variant="underline"
        value={tab}
        onValueChange={setTab}
        tabs={[
          { value: 'purge', label: '刷新缓存' },
          { value: 'fetch', label: '预热缓存' },
          { value: 'tasks', label: '任务记录' },
        ]}
      />

      {(tab === 'purge' || tab === 'fetch') && (
        <LayerCard className="p-6">
          <div className="flex max-w-2xl flex-col gap-4">
            {tab === 'purge' && (
              <Select
                label="刷新方式"
                value={keyType}
                onValueChange={(v) => setKeyType(String(v ?? 'key'))}
                items={[
                  { value: 'key', label: '按 URL 刷新' },
                  { value: 'prefix', label: '按目录前缀刷新' },
                ]}
              />
            )}
            <div className="flex flex-col gap-1">
              <Textarea
                label={tab === 'fetch' ? '预热 URL 列表（每行一个）' : keyType === 'prefix' && tab === 'purge' ? '刷新目录列表（每行一个）' : '刷新 URL 列表（每行一个）'}
                rows={8}
                placeholder="https://example.com/static/app.js"
                value={urlsText}
                onChange={(e) => setUrlsText(e.target.value)}
              />
              <Text variant="secondary" size="xs">
                {tab === 'fetch'
                  ? '每行一个URL。'
                  : keyType === 'prefix'
                    ? '每行一个URL目录，比如https://example.com/hello/；如果只填写域名部分，表示清理全站，比如https://example.com/。'
                    : '每行一个URL，比如https://example.com/hello/world.html。'}
              </Text>
            </div>
            <div>
              <Button variant="primary" loading={submitting} onClick={submitTask}>
                {tab === 'fetch' ? '提交预热任务' : '提交刷新任务'}
              </Button>
            </div>
            {failKeys.length > 0 && (
              <div className="flex flex-col gap-1">
                {failKeys.map((item) => (
                  <Text key={item.key} variant="error" size="sm">
                    {item.key}: 无法处理 (原因代码 {item.reason})
                  </Text>
                ))}
              </div>
            )}
          </div>
        </LayerCard>
      )}

      {tab === 'tasks' && (
        <>
          {loading ? (
            <LoadingState />
          ) : !tasks || tasks.items.length === 0 ? (
            <EmptyState title="暂无缓存任务记录" />
          ) : (
            <Table
              footer={
                <PaginationBar
                  page={tasks.page}
                  perPage={tasks.size}
                  total={tasks.total}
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
                  <Table.Head>ID</Table.Head>
                  <Table.Head>类型</Table.Head>
                  <Table.Head>状态</Table.Head>
                  <Table.Head>创建时间</Table.Head>
                  <Table.Head className="w-20">操作</Table.Head>
                </Table.Row>
              </Table.Header>
              <Table.Body>
                {tasks.items.map((t) => (
                  <Table.Row
                    key={t.id}
                    className="cursor-pointer"
                    onClick={() => navigate(`/servers/components/cache/batch/tasks/${t.id}`)}
                  >
                    <Table.Cell>
                      <span className="font-medium text-kumo-default">#{t.id}</span>
                    </Table.Cell>
                    <Table.Cell>
                      <Badge variant="secondary">{t.type === 'fetch' ? '预热' : '刷新'}</Badge>
                    </Table.Cell>
                    <Table.Cell>
                      {t.isDone ? (
                        <Badge variant={t.isOk ? 'success' : 'error'}>{t.isOk ? '完成' : '失败'}</Badge>
                      ) : (
                        <Badge variant="beta">执行中</Badge>
                      )}
                    </Table.Cell>
                    <Table.Cell>
                      <Text variant="secondary" size="xs">
                        {t.createdTime}
                      </Text>
                    </Table.Cell>
                    <Table.Cell onClick={(e) => e.stopPropagation()}>
                      <IconActionButton label="删除任务" icon={TrashIcon} onClick={() => deleteTask(t.id)} />
                    </Table.Cell>
                  </Table.Row>
                ))}
              </Table.Body>
            </Table>
          )}
        </>
      )}
    </div>
  )
}
