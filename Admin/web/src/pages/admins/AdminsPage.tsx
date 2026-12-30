import { Badge } from '@cloudflare/kumo/components/badge'
import { Button } from '@cloudflare/kumo/components/button'
import { Checkbox } from '@cloudflare/kumo/components/checkbox'
import { Input } from '@cloudflare/kumo/components/input'
import { Switch } from '@cloudflare/kumo/components/switch'
import { Table } from '@/components/common/Table'
import { Text } from '@cloudflare/kumo/components/text'
import { KeyRound as KeyIcon, Pencil as PencilSimpleIcon, Plus as PlusIcon, Trash2 as TrashIcon } from 'lucide-react'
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

const ALL_MODULES = [
  { code: 'dashboard', label: '仪表盘' },
  { code: 'server', label: '网站服务' },
  { code: 'node', label: '边缘节点' },
  { code: 'dns', label: '域名解析' },
  { code: 'user', label: '平台用户' },
  { code: 'admin', label: '系统用户' },
  { code: 'log', label: '审计日志' },
  { code: 'setting', label: '系统设置' },
]

interface AdminItem {
  id: number
  username: string
  fullname: string
  isSuper: boolean
  isOn: boolean
  canLogin: boolean
  modules: string[]
  createdTime: string
}

interface AccessKeyItem {
  id: number
  uniqueId: string
  secret: string
  description: string
}

export function AdminsPage() {
  const navigate = useNavigate()
  const [data, setData] = useState<PagedResult<AdminItem> | null>(null)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<AdminItem | null>(null)
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [fullname, setFullname] = useState('')
  const [isSuper, setIsSuper] = useState(false)
  const [isOn, setIsOn] = useState(true)
  const [canLogin, setCanLogin] = useState(true)
  const [modules, setModules] = useState<string[]>(['dashboard'])
  const [saving, setSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<AdminItem | null>(null)

  const [akAdmin, setAkAdmin] = useState<AdminItem | null>(null)
  const [accessKeys, setAccessKeys] = useState<AccessKeyItem[]>([])
  const [akDesc, setAkDesc] = useState('')

  const load = useCallback(
    (p = page) => {
      setLoading(true)
      setError('')
      api
        .get<PagedResult<AdminItem>>('/admins', { page: p, size: pageSize })
        .then(setData)
        .catch((err) => setError(err instanceof ApiError ? err.message : '加载管理员失败'))
        .finally(() => setLoading(false))
    },
    [page, pageSize],
  )

  useEffect(() => {
    load(page)
  }, [page, load])

  function openCreate() {
    setEditing(null)
    setUsername('')
    setPassword('')
    setFullname('')
    setIsSuper(false)
    setIsOn(true)
    setCanLogin(true)
    setModules(['dashboard'])
    setDialogOpen(true)
  }

  function openEdit(a: AdminItem) {
    setEditing(a)
    setUsername(a.username)
    setPassword('')
    setFullname(a.fullname)
    setIsSuper(a.isSuper)
    setIsOn(a.isOn)
    setCanLogin(a.canLogin)
    setModules(a.modules ?? [])
    setDialogOpen(true)
  }

  function toggleModule(code: string, checked: boolean) {
    setModules((prev) => (checked ? [...new Set([...prev, code])] : prev.filter((c) => c !== code)))
  }

  async function save() {
    setSaving(true)
    setError('')
    try {
      const payload = { username, password, fullname, isSuper, isOn, canLogin, modules }
      if (editing) {
        await api.put(`/admins/${editing.id}`, payload)
      } else {
        await api.post('/admins', payload)
      }
      setDialogOpen(false)
      load(page)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存管理员失败')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return
    setSaving(true)
    try {
      await api.delete(`/admins/${deleteTarget.id}`)
      setDeleteTarget(null)
      load(page)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '删除管理员失败')
    } finally {
      setSaving(false)
    }
  }

  async function openAccessKeys(a: AdminItem) {
    setAkAdmin(a)
    try {
      const res = await api.get<{ items: AccessKeyItem[] }>(`/admins/${a.id}/access-keys`)
      setAccessKeys(res.items ?? [])
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载 AccessKey 失败')
    }
  }

  async function createAccessKey() {
    if (!akAdmin) return
    try {
      await api.post(`/admins/${akAdmin.id}/access-keys`, { description: akDesc })
      setAkDesc('')
      void openAccessKeys(akAdmin)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '创建 AccessKey 失败')
    }
  }

  async function deleteAccessKey(keyId: number) {
    if (!akAdmin) return
    try {
      await api.delete(`/admins/${akAdmin.id}/access-keys/${keyId}`)
      void openAccessKeys(akAdmin)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '删除 AccessKey 失败')
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <PageHeader
        title="系统用户"
        description="管理后台系统管理员账号、权限模块与 API AccessKey"
        actions={
          <Button variant="primary" icon={PlusIcon} onClick={openCreate}>
            创建管理员
          </Button>
        }
      />

      {error && <ErrorBanner message={error} onRetry={() => load(page)} />}

      {loading ? (
        <LoadingState />
      ) : !data || data.items.length === 0 ? (
        <EmptyState title="暂无系统管理员" />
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
              <Table.Head>用户名 / 全名</Table.Head>
              <Table.Head>角色权限</Table.Head>
              <Table.Head>状态</Table.Head>
              <Table.Head>创建时间</Table.Head>
              <Table.Head className="w-36">操作</Table.Head>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {data.items.map((a) => (
              <Table.Row
                key={a.id}
                className="cursor-pointer"
                onClick={() => navigate(`/admins/${a.id}`)}
              >
                <Table.Cell>
                  <div className="flex flex-col">
                    <Text size="sm">{a.username}</Text>
                    <Text variant="secondary" size="xs">
                      {a.fullname}
                    </Text>
                  </div>
                </Table.Cell>
                <Table.Cell>
                  {a.isSuper ? (
                    <Badge variant="primary">超级管理员</Badge>
                  ) : (
                    <div className="flex flex-wrap gap-1">
                      {(a.modules ?? []).map((m) => (
                        <Badge key={m} variant="secondary">
                          {ALL_MODULES.find((x) => x.code === m)?.label ?? m}
                        </Badge>
                      ))}
                    </div>
                  )}
                </Table.Cell>
                <Table.Cell>
                  <StatusBadge active={a.isOn} />
                </Table.Cell>
                <Table.Cell>
                  <Text variant="secondary" size="xs">
                    {a.createdTime}
                  </Text>
                </Table.Cell>
                <Table.Cell onClick={(e) => e.stopPropagation()}>
                  <div className="flex items-center gap-1">
                    <IconActionButton label="管理 AccessKey" icon={KeyIcon} onClick={() => void openAccessKeys(a)} />
                    <IconActionButton label="修改管理员" icon={PencilSimpleIcon} onClick={() => openEdit(a)} />
                    <IconActionButton label="删除管理员" icon={TrashIcon} onClick={() => setDeleteTarget(a)} />
                  </div>
                </Table.Cell>
              </Table.Row>
            ))}
          </Table.Body>
        </Table>
      )}

      {akAdmin && (
        <section className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Text variant="heading" as="h2">
              {akAdmin.username} — AccessKey 管理
            </Text>
            <div className="flex items-center gap-2">
              <Input
                placeholder="备注说明"
                aria-label="AccessKey 备注"
                value={akDesc}
                onChange={(e) => setAkDesc(e.target.value)}
                className="w-48"
              />
              <Button variant="primary" onClick={createAccessKey}>
                新增 Key
              </Button>
            </div>
          </div>
          {accessKeys.length === 0 ? (
            <Text variant="secondary" size="sm">
              暂无 AccessKey
            </Text>
          ) : (
            <Table>
              <Table.Header>
                <Table.Row>
                  <Table.Head>AccessKey ID</Table.Head>
                  <Table.Head>Secret</Table.Head>
                  <Table.Head>备注</Table.Head>
                  <Table.Head className="w-20">操作</Table.Head>
                </Table.Row>
              </Table.Header>
              <Table.Body>
                {accessKeys.map((k) => (
                  <Table.Row key={k.id}>
                    <Table.Cell>
                      <Badge variant="secondary">{k.uniqueId}</Badge>
                    </Table.Cell>
                    <Table.Cell>
                      <Text variant="secondary" size="xs">
                        {k.secret}
                      </Text>
                    </Table.Cell>
                    <Table.Cell>{k.description || '-'}</Table.Cell>
                    <Table.Cell>
                      <IconActionButton label="删除 AccessKey" icon={TrashIcon} onClick={() => deleteAccessKey(k.id)} />
                    </Table.Cell>
                  </Table.Row>
                ))}
              </Table.Body>
            </Table>
          )}
        </section>
      )}

      <FormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        title={editing ? '修改系统管理员' : '创建系统管理员'}
        loading={saving}
        onSubmit={save}
      >
        <Input label="用户名 *" value={username} onChange={(e) => setUsername(e.target.value)} />
        <Input
          label={editing ? '密码（留空不修改）' : '密码 *'}
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <Input label="全名" value={fullname} onChange={(e) => setFullname(e.target.value)} />
        <Switch label="超级管理员（拥有全部权限）" checked={isSuper} onCheckedChange={setIsSuper} />
        {!isSuper && (
          <div className="flex flex-col gap-2">
            <Text size="sm">模块权限</Text>
            <div className="grid grid-cols-2 gap-2">
              {ALL_MODULES.map((m) => (
                <Checkbox
                  key={m.code}
                  label={m.label}
                  checked={modules.includes(m.code)}
                  onCheckedChange={(checked) => toggleModule(m.code, checked === true)}
                />
              ))}
            </div>
          </div>
        )}
        <Switch label="允许登录控制台" checked={canLogin} onCheckedChange={setCanLogin} />
        {editing && <Switch label="启用账号" checked={isOn} onCheckedChange={setIsOn} />}
      </FormDialog>

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="删除管理员"
        description={`确定要删除系统管理员「${deleteTarget?.username ?? ''}」吗？`}
        confirmText="删除"
        loading={saving}
        onConfirm={handleDelete}
      />
    </div>
  )
}
