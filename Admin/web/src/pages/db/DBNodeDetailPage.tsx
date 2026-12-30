import { Badge } from '@cloudflare/kumo/components/badge'
import { Button } from '@cloudflare/kumo/components/button'
import { Input } from '@cloudflare/kumo/components/input'
import { Switch } from '@cloudflare/kumo/components/switch'
import { Table } from '@/components/common/Table'
import { Tabs } from '@cloudflare/kumo/components/tabs'
import { Text } from '@cloudflare/kumo/components/text'
import { useCallback, useEffect, useState } from 'react'
import { ArrowLeft as ArrowLeftIcon } from 'lucide-react'
import { useNavigate, useParams } from 'react-router-dom'
import { ApiError, api, type PagedResult } from '@/api/client'
import {
  ConfirmDialog,
  EmptyState,
  ErrorBanner,
  LevelBadge,
  LoadingState,
  PageHeader,
  SuccessBanner,
} from '@/components/common'

interface DBNodeDetail {
  id: number
  name: string
  host: string
  port: number
  database: string
  username: string
  isOn: boolean
  description: string
  charset: string
  statusOk: boolean
  statusError: string
}

interface DBTableItem {
  name: string
  rows: number
  size: string
  canClean: boolean
  canDelete: boolean
  comment: string
}

interface DBLogItem {
  id: number
  tag: string
  description: string
  level: string
  createdTime: string
}

export function DBNodeDetailPage() {
  const { nodeId = '', section = 'overview' } = useParams()
  const navigate = useNavigate()
  const base = `/db/${nodeId}`
  const [node, setNode] = useState<DBNodeDetail | null>(null)
  const [tables, setTables] = useState<DBTableItem[]>([])
  const [logs, setLogs] = useState<PagedResult<DBLogItem> | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const [name, setName] = useState('')
  const [host, setHost] = useState('')
  const [port, setPort] = useState('3306')
  const [database, setDatabase] = useState('')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [description, setDescription] = useState('')
  const [isOn, setIsOn] = useState(true)
  const [cleanTarget, setCleanTarget] = useState<{ name: string; action: 'clean' | 'delete' } | null>(null)

  const load = useCallback(async () => {
    if (!nodeId) return
    setLoading(true)
    setError('')
    try {
      if (section === 'overview' || section === 'update') {
        const detail = await api.get<DBNodeDetail>(`/db/${nodeId}`)
        setNode(detail)
        setName(detail.name)
        setHost(detail.host)
        setPort(String(detail.port || 3306))
        setDatabase(detail.database)
        setUsername(detail.username)
        setDescription(detail.description || '')
        setIsOn(detail.isOn)
      }
      if (section === 'clean') {
        const res = await api.get<{ items: DBTableItem[] }>(`/db/${nodeId}/tables`)
        setTables(res.items ?? [])
      }
      if (section === 'logs') {
        setLogs(await api.get<PagedResult<DBLogItem>>(`/db/${nodeId}/logs`, { page: 1, size: 50 }))
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载数据库节点失败')
    } finally {
      setLoading(false)
    }
  }, [nodeId, section])
  useEffect(() => {
    void load()
  }, [load])

  async function save() {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.put(`/db/${nodeId}`, { name, host, port: Number(port) || 3306, database, username, password, description, isOn })
      setPassword('')
      setNotice('数据库节点已保存')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }
  async function tableAction() {
    if (!cleanTarget) return
    setSaving(true)
    setError('')
    try {
      if (cleanTarget.action === 'clean') {
        await api.post(`/db/${nodeId}/tables/${encodeURIComponent(cleanTarget.name)}/clean`)
      } else {
        await api.delete(`/db/${nodeId}/tables/${encodeURIComponent(cleanTarget.name)}`)
      }
      setCleanTarget(null)
      setNotice(cleanTarget.action === 'clean' ? '数据表已清空' : '数据表已删除')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '操作失败')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <PageHeader
        back={
          <Button variant="ghost" size="sm" icon={ArrowLeftIcon} onClick={() => navigate('/db')}>
            返回数据库节点
          </Button>
        }
        title={node?.name || `数据库节点 #${nodeId}`}
        description={node ? `${node.host}:${node.port}/${node.database}` : undefined}
      />
      <Tabs className="w-fit max-w-full"
        variant="underline"
        value={section}
        onValueChange={(value) => navigate(value === 'overview' ? base : `${base}/${value}`)}
        tabs={[
          { value: 'overview', label: '概述' },
          { value: 'update', label: '修改配置' },
          { value: 'clean', label: '清理数据表' },
          { value: 'logs', label: '运行日志' },
        ]}
      />
      {error && <ErrorBanner message={error} onRetry={load} />}
      {notice && <SuccessBanner message={notice} />}

      {section === 'overview' && (
        <div className="flex flex-col gap-5">
          <Text variant="heading" size="lg" as="h2">
            数据库节点概述
          </Text>
          {loading && !node ? (
            <LoadingState />
          ) : node ? (
            <>
              <div className="grid grid-cols-2 gap-4 border-t border-kumo-line pt-5 sm:grid-cols-3">
                <div className="flex flex-col gap-1">
                  <Text variant="secondary" size="xs">
                    连接地址
                  </Text>
                  <Text size="sm">
                    {node.host}:{node.port}
                  </Text>
                </div>
                <div className="flex flex-col gap-1">
                  <Text variant="secondary" size="xs">
                    数据库
                  </Text>
                  <Text size="sm">{node.database}</Text>
                </div>
                <div className="flex flex-col gap-1">
                  <Text variant="secondary" size="xs">
                    用户名
                  </Text>
                  <Text size="sm">{node.username}</Text>
                </div>
                <div className="flex flex-col gap-1">
                  <Text variant="secondary" size="xs">
                    连接状态
                  </Text>
                  <div>
                    <Badge variant={node.statusOk ? 'success' : 'error'}>{node.statusOk ? '正常' : '异常'}</Badge>
                  </div>
                </div>
                <div className="flex flex-col gap-1">
                  <Text variant="secondary" size="xs">
                    启用状态
                  </Text>
                  <div>
                    <Badge variant={node.isOn ? 'success' : 'secondary'}>{node.isOn ? '启用' : '停用'}</Badge>
                  </div>
                </div>
              </div>
              {node.statusError && (
                <Text variant="secondary" size="sm">
                  {node.statusError}
                </Text>
              )}
              {node.description && (
                <Text variant="secondary" size="sm">
                  {node.description}
                </Text>
              )}
              <div className="border-t border-kumo-line pt-5">
                <Button variant="primary" size="sm" onClick={() => navigate(`${base}/update`)}>
                  修改配置
                </Button>
              </div>
            </>
          ) : null}
        </div>
      )}

      {section === 'update' && (
        <div className="flex flex-col gap-5">
          <Text variant="heading" size="lg" as="h2">
            修改数据库节点
          </Text>
          {loading && !node ? (
            <LoadingState />
          ) : (
            <div className="flex max-w-xl flex-col gap-4 border-t border-kumo-line pt-5">
              <Input label="节点名称 *" value={name} onChange={(e) => setName(e.target.value)} />
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input label="主机地址 *" value={host} onChange={(e) => setHost(e.target.value)} />
                <Input label="端口" type="number" value={port} onChange={(e) => setPort(e.target.value)} />
              </div>
              <Input label="数据库名 *" value={database} onChange={(e) => setDatabase(e.target.value)} />
              <Input label="用户名 *" value={username} onChange={(e) => setUsername(e.target.value)} />
              <Input label="密码（留空保持不变）" type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
              <Input label="备注" value={description} onChange={(e) => setDescription(e.target.value)} />
              <Switch label="启用节点" checked={isOn} onCheckedChange={setIsOn} />
              <div>
                <Button variant="primary" loading={saving} onClick={save}>
                  保存修改
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {section === 'clean' && (
        <div className="flex flex-col gap-5">
          <Text variant="heading" size="lg" as="h2">
            清理数据表
          </Text>
          {loading ? (
            <LoadingState />
          ) : tables.length === 0 ? (
            <EmptyState title="暂无可清理数据表" />
          ) : (
            <Table>
              <Table.Header>
                <Table.Row>
                  <Table.Head>表名</Table.Head>
                  <Table.Head>占用空间</Table.Head>
                  <Table.Head>用途</Table.Head>
                  <Table.Head className="w-32">操作</Table.Head>
                </Table.Row>
              </Table.Header>
              <Table.Body>
                {tables.map((table) => (
                  <Table.Row key={table.name}>
                    <Table.Cell>{table.name}</Table.Cell>
                    <Table.Cell>
                      {table.size}
                      {table.rows > 0 ? ` (${table.rows} 行)` : ''}
                    </Table.Cell>
                    <Table.Cell>{table.comment || '-'}</Table.Cell>
                    <Table.Cell>
                      <div className="flex gap-2">
                        {table.canClean && (
                          <Button variant="secondary" size="sm" onClick={() => setCleanTarget({ name: table.name, action: 'clean' })}>
                            清空
                          </Button>
                        )}
                        {table.canDelete && (
                          <Button variant="ghost" size="sm" onClick={() => setCleanTarget({ name: table.name, action: 'delete' })}>
                            删除
                          </Button>
                        )}
                      </div>
                    </Table.Cell>
                  </Table.Row>
                ))}
              </Table.Body>
            </Table>
          )}
        </div>
      )}

      {section === 'logs' && (
        <div className="flex flex-col gap-5">
          <Text variant="heading" size="lg" as="h2">
            运行日志
          </Text>
          {loading ? (
            <LoadingState />
          ) : !logs || logs.items.length === 0 ? (
            <EmptyState title="暂无运行日志" />
          ) : (
            <Table>
              <Table.Header>
                <Table.Row>
                  <Table.Head className="w-24">级别</Table.Head>
                  <Table.Head>标签</Table.Head>
                  <Table.Head>日志描述</Table.Head>
                  <Table.Head className="w-44">时间</Table.Head>
                </Table.Row>
              </Table.Header>
              <Table.Body>
                {logs.items.map((log) => (
                  <Table.Row key={log.id}>
                    <Table.Cell>
                      <LevelBadge level={log.level} />
                    </Table.Cell>
                    <Table.Cell>{log.tag || '-'}</Table.Cell>
                    <Table.Cell>{log.description}</Table.Cell>
                    <Table.Cell>
                      <Text variant="secondary" size="xs">
                        {log.createdTime}
                      </Text>
                    </Table.Cell>
                  </Table.Row>
                ))}
              </Table.Body>
            </Table>
          )}
        </div>
      )}

      <ConfirmDialog
        open={cleanTarget !== null}
        onOpenChange={(open) => !open && setCleanTarget(null)}
        title={cleanTarget?.action === 'clean' ? '清空数据表' : '删除数据表'}
        description={
          cleanTarget?.action === 'clean'
            ? `确定要清空数据表「${cleanTarget?.name}」吗？`
            : `确定要删除数据表「${cleanTarget?.name}」吗？`
        }
        confirmText={cleanTarget?.action === 'clean' ? '清空' : '删除'}
        loading={saving}
        onConfirm={tableAction}
      />
    </div>
  )
}
