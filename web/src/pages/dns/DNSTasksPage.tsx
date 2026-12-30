import { Badge } from '@cloudflare/kumo/components/badge'
import { Button } from '@cloudflare/kumo/components/button'
import { Table } from '@/components/common/Table'
import { Text } from '@cloudflare/kumo/components/text'
import { Trash2 as TrashIcon } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { ApiError, api } from '@/api/client'
import { ConfirmDialog, EmptyState, ErrorBanner, IconActionButton, LoadingState, PageHeader, SuccessBanner } from '@/components/common'

interface DNSTaskItem {
  id: number
  type: string
  isDone: boolean
  isOk: boolean
  error: string
  updatedTime: string
  clusterName: string
  domainName: string
  nodeName?: string
  serverName?: string
}

const TASK_TYPE_LABELS: Record<string, string> = {
  node: '节点解析',
  server: '网站解析',
  cluster: '集群解析',
}

export function DNSTasksPage() {
  const [items, setItems] = useState<DNSTaskItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [saving, setSaving] = useState(false)
  const [autoRefresh, setAutoRefresh] = useState(false)
  const [deleteAllOpen, setDeleteAllOpen] = useState(false)

  const load = useCallback(() => {
    setLoading(true)
    setError('')
    api
      .get<{ items: DNSTaskItem[] }>('/dns/tasks')
      .then((res) => setItems(res.items))
      .catch((err) => setError(err instanceof ApiError ? err.message : '加载 DNS任务失败'))
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    if (!autoRefresh) return
    const timer = window.setInterval(load, 5000)
    return () => window.clearInterval(timer)
  }, [autoRefresh, load])

  async function deleteTask(id: number) {
    try {
      await api.delete(`/dns/tasks/${id}`)
      load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '删除任务失败')
    }
  }

  async function deleteAll() {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.post('/dns/tasks/delete-all')
      setDeleteAllOpen(false)
      setNotice('已清空全部 DNS 同步任务')
      load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '清空任务失败')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <PageHeader
        title="DNS 同步任务"
        description="查看正在执行或异常的 DNS解析同步任务"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" onClick={() => setAutoRefresh((v) => !v)}>
              {autoRefresh ? '关闭自动刷新' : '自动刷新'}
            </Button>
            <Button variant="secondary" disabled={saving || items.length === 0} onClick={() => setDeleteAllOpen(true)}>
              清空全部
            </Button>
            <Button variant="secondary" onClick={load}>
              刷新
            </Button>
          </div>
        }
      />

      {error && <ErrorBanner message={error} onRetry={load} />}
      {notice && <SuccessBanner message={notice} />}

      {loading ? (
        <LoadingState />
      ) : items.length === 0 ? (
        <EmptyState title="暂无 DNS 同步任务" />
      ) : (
        <Table>
          <Table.Header>
            <Table.Row>
              <Table.Head>集群</Table.Head>
                <Table.Head>域名</Table.Head>
                <Table.Head>节点 / 网站</Table.Head>
                <Table.Head>类型</Table.Head>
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
                  <Table.Cell>{t.domainName || '-'}</Table.Cell>
                  <Table.Cell>{[t.nodeName, t.serverName].filter(Boolean).join(' / ') || '-'}</Table.Cell>
                  <Table.Cell>{TASK_TYPE_LABELS[t.type] || t.type}</Table.Cell>
                  <Table.Cell>
                    {t.isDone ? (
                      <Badge variant={t.isOk ? 'success' : 'error'}>{t.isOk ? '完成' : '失败'}</Badge>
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
      )}

      <ConfirmDialog
        open={deleteAllOpen}
        onOpenChange={setDeleteAllOpen}
        title="清空 DNS 同步任务"
        description="确定要清空全部 DNS 同步任务吗？"
        confirmText="清空"
        loading={saving}
        onConfirm={deleteAll}
      />
    </div>
  )
}
