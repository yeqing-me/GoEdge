import { Badge } from '@cloudflare/kumo/components/badge'
import { Button } from '@cloudflare/kumo/components/button'
import { Input } from '@cloudflare/kumo/components/input'
import { Table } from '@/components/common/Table'
import { Pencil as PencilSimpleIcon, Plus as PlusIcon, Trash2 as TrashIcon } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ApiError, api } from '@/api/client'
import {
  ConfirmDialog,
  EmptyState,
  ErrorBanner,
  FormDialog,
  IconActionButton,
  LoadingState,
  PageHeader,
} from '@/components/common'

interface ServerGroupItem {
  id: number
  name: string
  countServers: number
}

export function ServerGroupsPage() {
  const navigate = useNavigate()
  const [items, setItems] = useState<ServerGroupItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<ServerGroupItem | null>(null)
  const [name, setName] = useState('')
  const [saving, setSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<ServerGroupItem | null>(null)

  const load = useCallback(() => {
    setLoading(true)
    setError('')
    api
      .get<{ items: ServerGroupItem[] }>('/servers/groups')
      .then((res) => setItems(res.items))
      .catch((err) => setError(err instanceof ApiError ? err.message : '加载分组失败'))
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    load()
  }, [load])

  async function save() {
    setSaving(true)
    setError('')
    try {
      if (editing) {
        await api.put(`/servers/groups/${editing.id}`, { name })
      } else {
        await api.post('/servers/groups', { name })
      }
      setDialogOpen(false)
      load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return
    setSaving(true)
    try {
      await api.delete(`/servers/groups/${deleteTarget.id}`)
      setDeleteTarget(null)
      load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '删除失败')
    } finally {
      setSaving(false)
    }
  }

  async function moveGroup(index: number, delta: number) {
    const target = index + delta
    if (target < 0 || target >= items.length) return
    const next = [...items]
    const [item] = next.splice(index, 1)
    next.splice(target, 0, item)
    setItems(next)
    try {
      await api.post('/servers/groups/sort', { groupIds: next.map((g) => g.id) })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存排序失败')
      load()
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <PageHeader
        title="网站分组"
        description="将网站列表按业务分组管理，支持分组级统一配置"
        actions={
          <Button
            variant="primary"
           
            icon={PlusIcon}
            onClick={() => {
              setEditing(null)
              setName('')
              setDialogOpen(true)
            }}
          >
            创建分组
          </Button>
        }
      />

      {error && <ErrorBanner message={error} onRetry={load} />}

      {loading ? (
        <LoadingState />
      ) : items.length === 0 ? (
        <EmptyState title="暂无网站分组" />
      ) : (
        <Table>
          <Table.Header>
            <Table.Row>
              <Table.Head>分组名称</Table.Head>
                <Table.Head>关联网站数</Table.Head>
                <Table.Head className="w-28">操作</Table.Head>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {items.map((g, index) => (
                <Table.Row
                  key={g.id}
                  className="cursor-pointer"
                  onClick={() => navigate(`/servers/groups/${g.id}`)}
                >
                  <Table.Cell>
                    <span className="font-medium text-kumo-default">{g.name}</span>
                  </Table.Cell>
                  <Table.Cell>
                    <Badge variant="secondary">{g.countServers}</Badge>
                  </Table.Cell>
                  <Table.Cell onClick={(e) => e.stopPropagation()}>
                    <div className="flex items-center gap-1">
                      <Button variant="ghost" size="sm" disabled={index === 0} onClick={() => void moveGroup(index, -1)}>
                        上移
                      </Button>
                      <Button variant="ghost" size="sm" disabled={index === items.length - 1} onClick={() => void moveGroup(index, 1)}>
                        下移
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => navigate(`/servers/groups/${g.id}/settings/remoteAddr`)}>
                        设置
                      </Button>
                      <IconActionButton
                        label="修改分组"
                        icon={PencilSimpleIcon}
                        onClick={() => {
                          setEditing(g)
                          setName(g.name)
                          setDialogOpen(true)
                        }}
                      />
                      <IconActionButton label="删除分组" icon={TrashIcon} onClick={() => setDeleteTarget(g)} />
                    </div>
                  </Table.Cell>
                </Table.Row>
              ))}
            </Table.Body>
          </Table>
      )}

      <FormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        title={editing ? '修改分组' : '创建分组'}
        loading={saving}
        onSubmit={save}
      >
        <Input label="分组名称" value={name} onChange={(e) => setName(e.target.value)} />
      </FormDialog>

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="删除分组"
        description={`确定要删除分组「${deleteTarget?.name ?? ''}」吗？`}
        confirmText="删除"
        loading={saving}
        onConfirm={handleDelete}
      />
    </div>
  )
}
