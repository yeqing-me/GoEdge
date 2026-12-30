import { Badge } from '@cloudflare/kumo/components/badge'
import { Button } from '@cloudflare/kumo/components/button'
import { Input } from '@cloudflare/kumo/components/input'
import { Switch } from '@cloudflare/kumo/components/switch'
import { Text } from '@cloudflare/kumo/components/text'
import { Table } from '@/components/common/Table'
import { Plus as PlusIcon, Trash2 as TrashIcon } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ApiError, api, type PagedResult } from '@/api/client'
import {
  ConfirmDialog,
  EmptyState,
  ErrorBanner,
  FormDialog,
  IconActionButton,
  LoadingState,
  PageHeader,
  PaginationBar,
  StatusBadge,
} from '@/components/common'

interface DBNodeItem {
  id: number
  name: string
  host: string
  port: number
  database: string
  username: string
  isOn: boolean
  description: string
  statusOk: boolean
  statusError: string
  version?: string
  size?: number
  sizeText?: string
}

export function DBNodesPage() {
  const navigate = useNavigate()
  const [data, setData] = useState<PagedResult<DBNodeItem> | null>(null)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [host, setHost] = useState('127.0.0.1')
  const [port, setPort] = useState('3306')
  const [database, setDatabase] = useState('edges')
  const [username, setUsername] = useState('root')
  const [password, setPassword] = useState('')
  const [description, setDescription] = useState('')
  const [isOn, setIsOn] = useState(true)
  const [saving, setSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<DBNodeItem | null>(null)

  const load = useCallback(
    (p = page) => {
      setLoading(true)
      setError('')
      api
        .get<PagedResult<DBNodeItem>>('/db', { page: p, size: pageSize })
        .then(setData)
        .catch((err) => setError(err instanceof ApiError ? err.message : '加载数据库节点失败'))
        .finally(() => setLoading(false))
    },
    [page, pageSize],
  )

  useEffect(() => {
    load(page)
  }, [page, load])

  async function handleCreate() {
    setSaving(true)
    setError('')
    try {
      await api.post('/db', {
        name,
        host,
        port: Number(port) || 3306,
        database,
        username,
        password,
        description,
        isOn,
      })
      setOpen(false)
      setName('')
      setPassword('')
      load(1)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '创建数据库节点失败')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return
    setSaving(true)
    try {
      await api.delete(`/db/${deleteTarget.id}`)
      setDeleteTarget(null)
      load(page)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '删除失败')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <PageHeader
        title="数据库节点"
        description="管理用于存储访问日志的 MySQL 数据库节点"
        actions={
          <Button variant="primary" icon={PlusIcon} onClick={() => setOpen(true)}>
            添加数据库节点
          </Button>
        }
      />

      {error && <ErrorBanner message={error} onRetry={() => load(page)} />}

      {loading ? (
        <LoadingState />
      ) : !data || data.items.length === 0 ? (
        <EmptyState title="暂无数据库节点" />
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
              <Table.Head>节点名称</Table.Head>
              <Table.Head>地址</Table.Head>
              <Table.Head>数据库名</Table.Head>
              <Table.Head>版本</Table.Head>
              <Table.Head>用量</Table.Head>
              <Table.Head>连接状态</Table.Head>
              <Table.Head>启用</Table.Head>
              <Table.Head className="w-20">操作</Table.Head>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {data.items.map((n) => (
              <Table.Row
                key={n.id}
                className="cursor-pointer"
                onClick={() => navigate(`/db/${n.id}`)}
              >
                <Table.Cell>
                  <span className="font-medium text-kumo-default">{n.name}</span>
                </Table.Cell>
                <Table.Cell>
                  {n.host}:{n.port}
                </Table.Cell>
                <Table.Cell>{n.database}</Table.Cell>
                <Table.Cell>{n.version || '-'}</Table.Cell>
                <Table.Cell>{n.sizeText || '-'}</Table.Cell>
                <Table.Cell>
                  {n.statusOk ? (
                    <Badge variant="success">正常</Badge>
                  ) : (
                    <div className="flex flex-col gap-0.5">
                      <Badge variant="error">异常</Badge>
                      {n.statusError && (
                        <Text variant="secondary" size="xs">
                          {n.statusError}
                        </Text>
                      )}
                    </div>
                  )}
                </Table.Cell>
                <Table.Cell>
                  <StatusBadge active={n.isOn} />
                </Table.Cell>
                <Table.Cell onClick={(e) => e.stopPropagation()}>
                  <IconActionButton label="删除数据库节点" icon={TrashIcon} onClick={() => setDeleteTarget(n)} />
                </Table.Cell>
              </Table.Row>
            ))}
          </Table.Body>
        </Table>
      )}

      <FormDialog open={open} onOpenChange={setOpen} title="添加数据库节点" loading={saving} onSubmit={handleCreate}>
        <div className="flex flex-col gap-1">
          <Input label="节点名称 *" value={name} onChange={(e) => setName(e.target.value)} />
          <Text variant="secondary" size="xs">给节点起一个容易识别的名称。</Text>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1">
            <Input label="主机地址 *" value={host} onChange={(e) => setHost(e.target.value)} />
            <Text variant="secondary" size="xs">连接数据库的主机地址，通常是域名或者IP；出于性能考虑，请使用局域网内的数据库。</Text>
          </div>
          <div className="flex flex-col gap-1">
            <Input label="端口" type="number" value={port} onChange={(e) => setPort(e.target.value)} />
            <Text variant="secondary" size="xs">连接数据库的端口。</Text>
          </div>
        </div>
        <div className="flex flex-col gap-1">
          <Input label="数据库名 *" value={database} onChange={(e) => setDatabase(e.target.value)} />
          <Text variant="secondary" size="xs">要写入日志的数据库名称，需要事先创建好，而且需要有创建新表和读写数据的权限。建议命名为edge_logs。</Text>
        </div>
        <div className="flex flex-col gap-1">
          <Input label="用户名 *" value={username} onChange={(e) => setUsername(e.target.value)} />
          <Text variant="secondary" size="xs">连接数据库的用户名。</Text>
        </div>
        <div className="flex flex-col gap-1">
          <Input label="密码" type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
          <Text variant="secondary" size="xs">连接数据库的密码。</Text>
        </div>
        <Input label="备注" value={description} onChange={(e) => setDescription(e.target.value)} />
        <Switch label="启用节点" checked={isOn} onCheckedChange={setIsOn} />
      </FormDialog>

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="删除数据库节点"
        description={`确定要删除数据库节点「${deleteTarget?.name ?? ''}」吗？`}
        confirmText="删除"
        loading={saving}
        onConfirm={handleDelete}
      />
    </div>
  )
}
