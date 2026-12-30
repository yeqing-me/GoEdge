import { Button } from '@cloudflare/kumo/components/button'
import { Input } from '@cloudflare/kumo/components/input'
import { Switch } from '@cloudflare/kumo/components/switch'
import { Table } from '@/components/common/Table'
import { Text } from '@cloudflare/kumo/components/text'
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
  StatusBadge,
} from '@/components/common'

interface RegionItem {
  id: number
  name: string
  description: string
  isOn: boolean
  countNodes?: number
}

export function RegionsPage() {
  const navigate = useNavigate()
  const [items, setItems] = useState<RegionItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<RegionItem | null>(null)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [isOn, setIsOn] = useState(true)
  const [saving, setSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<RegionItem | null>(null)

  const load = useCallback(() => {
    setLoading(true)
    setError('')
    api
      .get<{ items: RegionItem[] }>('/clusters/regions')
      .then((res) => setItems(res.items))
      .catch((err) => setError(err instanceof ApiError ? err.message : '加载区域失败'))
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    load()
  }, [load])

  function openCreate() {
    setEditing(null)
    setName('')
    setDescription('')
    setIsOn(true)
    setDialogOpen(true)
  }

  function openEdit(item: RegionItem) {
    setEditing(item)
    setName(item.name)
    setDescription(item.description)
    setIsOn(item.isOn)
    setDialogOpen(true)
  }

  async function save() {
    setSaving(true)
    setError('')
    try {
      if (editing) {
        await api.put(`/clusters/regions/${editing.id}`, { name, description, isOn })
      } else {
        await api.post('/clusters/regions', { name, description })
      }
      setDialogOpen(false)
      load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }

  async function moveRegion(index: number, delta: number) {
    const target = index + delta
    if (target < 0 || target >= items.length) return
    const next = [...items]
    const [item] = next.splice(index, 1)
    next.splice(target, 0, item)
    setItems(next)
    try {
      await api.post('/clusters/regions/sort', { regionIds: next.map((r) => r.id) })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存区域排序失败')
      void load()
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return
    setSaving(true)
    try {
      await api.delete(`/clusters/regions/${deleteTarget.id}`)
      setDeleteTarget(null)
      load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '删除失败')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <PageHeader
        title="区域设置"
        description="按地理位置或机房划分边缘节点区域"
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => navigate('/clusters/regions/nodes')}>
              所有区域节点
            </Button>
            <Button variant="primary" icon={PlusIcon} onClick={openCreate}>
              添加区域
            </Button>
          </div>
        }
      />

      {error && <ErrorBanner message={error} onRetry={load} />}

      {loading ? (
        <LoadingState />
      ) : items.length === 0 ? (
        <EmptyState title="暂无节点区域" />
      ) : (
        <Table>
          <Table.Header>
            <Table.Row>
              <Table.Head>区域名称</Table.Head>
                <Table.Head>描述</Table.Head>
                <Table.Head>节点数</Table.Head>
                <Table.Head className="w-28">状态</Table.Head>
                <Table.Head className="w-48">操作</Table.Head>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {items.map((item, index) => (
                <Table.Row
                  key={item.id}
                  className="cursor-pointer"
                  onClick={() => navigate(`/clusters/regions/${item.id}/nodes`)}
                >
                  <Table.Cell>{item.name}</Table.Cell>
                  <Table.Cell>
                    <Text variant="secondary" size="sm">
                      {item.description || '-'}
                    </Text>
                  </Table.Cell>
                  <Table.Cell>{item.countNodes ?? 0}</Table.Cell>
                  <Table.Cell>
                    <StatusBadge active={item.isOn} />
                  </Table.Cell>
                  <Table.Cell onClick={(e) => e.stopPropagation()}>
                    <div className="flex items-center gap-1">
                      <Button variant="ghost" size="sm" disabled={index === 0} onClick={() => void moveRegion(index, -1)}>
                        上移
                      </Button>
                      <Button variant="ghost" size="sm" disabled={index === items.length - 1} onClick={() => void moveRegion(index, 1)}>
                        下移
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => navigate(`/clusters/regions/${item.id}/nodes`)}>
                        节点
                      </Button>
                      <IconActionButton label="修改区域" icon={PencilSimpleIcon} onClick={() => openEdit(item)} />
                      <IconActionButton label="删除区域" icon={TrashIcon} onClick={() => setDeleteTarget(item)} />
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
        title={editing ? '修改区域' : '添加区域'}
        loading={saving}
        onSubmit={save}
      >
        <Input label="区域名称" value={name} onChange={(e) => setName(e.target.value)} />
        <Input label="描述" value={description} onChange={(e) => setDescription(e.target.value)} />
        {editing && <Switch label="启用" checked={isOn} onCheckedChange={setIsOn} />}
      </FormDialog>

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="删除区域"
        description={`确定要删除区域「${deleteTarget?.name ?? ''}」吗？`}
        confirmText="删除"
        loading={saving}
        onConfirm={handleDelete}
      />
    </div>
  )
}
