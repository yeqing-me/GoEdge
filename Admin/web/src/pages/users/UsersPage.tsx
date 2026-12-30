import { Badge } from '@cloudflare/kumo/components/badge'
import { Button } from '@cloudflare/kumo/components/button'
import { Input } from '@cloudflare/kumo/components/input'
import { LayerCard } from '@cloudflare/kumo/components/layer-card'
import { Switch } from '@cloudflare/kumo/components/switch'
import { Table } from '@cloudflare/kumo/components/table'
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

interface UserItem {
  id: number
  username: string
  fullname: string
  mobile: string
  email: string
  remark: string
  isOn: boolean
  isVerified: boolean
  clusterName: string
  createdTime: string
}

interface AccessKeyItem {
  id: number
  uniqueId: string
  secret: string
  description: string
  isOn: boolean
}

export function UsersPage() {
  const navigate = useNavigate()
  const [data, setData] = useState<PagedResult<UserItem> | null>(null)
  const [page, setPage] = useState(1)
  const [keyword, setKeyword] = useState('')
  const [searchInput, setSearchInput] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<UserItem | null>(null)
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [fullname, setFullname] = useState('')
  const [mobile, setMobile] = useState('')
  const [email, setEmail] = useState('')
  const [remark, setRemark] = useState('')
  const [isOn, setIsOn] = useState(true)
  const [saving, setSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<UserItem | null>(null)

  const [akUser, setAkUser] = useState<UserItem | null>(null)
  const [accessKeys, setAccessKeys] = useState<AccessKeyItem[]>([])
  const [akDesc, setAkDesc] = useState('')

  const load = useCallback(
    (p = page) => {
      setLoading(true)
      setError('')
      api
        .get<PagedResult<UserItem>>('/users', { page: p, size: 20, keyword })
        .then(setData)
        .catch((err) => setError(err instanceof ApiError ? err.message : '加载平台用户失败'))
        .finally(() => setLoading(false))
    },
    [page, keyword],
  )

  useEffect(() => {
    load(page)
  }, [page, load])

  function openCreate() {
    setEditing(null)
    setUsername('')
    setPassword('')
    setFullname('')
    setMobile('')
    setEmail('')
    setRemark('')
    setIsOn(true)
    setDialogOpen(true)
  }

  function openEdit(u: UserItem) {
    setEditing(u)
    setUsername(u.username)
    setPassword('')
    setFullname(u.fullname)
    setMobile(u.mobile)
    setEmail(u.email)
    setRemark(u.remark)
    setIsOn(u.isOn)
    setDialogOpen(true)
  }

  async function save() {
    setSaving(true)
    setError('')
    try {
      const payload = { username, password, fullname, mobile, email, remark, isOn }
      if (editing) {
        await api.put(`/users/${editing.id}`, payload)
      } else {
        await api.post('/users', payload)
      }
      setDialogOpen(false)
      load(page)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存用户失败')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return
    setSaving(true)
    try {
      await api.delete(`/users/${deleteTarget.id}`)
      setDeleteTarget(null)
      load(page)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '删除用户失败')
    } finally {
      setSaving(false)
    }
  }

  async function openAccessKeys(u: UserItem) {
    setAkUser(u)
    try {
      const detail = await api.get<{ accessKeys: AccessKeyItem[] }>(`/users/${u.id}`)
      setAccessKeys(detail.accessKeys ?? [])
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载 AccessKey 失败')
    }
  }

  async function createAccessKey() {
    if (!akUser) return
    try {
      await api.post(`/users/${akUser.id}/access-keys`, { description: akDesc })
      setAkDesc('')
      void openAccessKeys(akUser)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '创建 AccessKey 失败')
    }
  }

  async function deleteAccessKey(keyId: number) {
    if (!akUser) return
    try {
      await api.delete(`/users/${akUser.id}/access-keys/${keyId}`)
      void openAccessKeys(akUser)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '删除 AccessKey 失败')
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <PageHeader
        title="平台用户"
        description="管理租户/终端用户账号、状态与 API AccessKey"
        actions={
          <Button variant="primary" icon={PlusIcon} onClick={openCreate}>
            创建用户
          </Button>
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
          placeholder="搜索用户名、姓名、邮箱、手机..."
          aria-label="搜索平台用户"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          className="w-64"
        />
        <Button type="submit" variant="secondary">
          搜索
        </Button>
      </form>

      {error && <ErrorBanner message={error} onRetry={() => load(page)} />}

      {loading ? (
        <LoadingState />
      ) : !data || data.items.length === 0 ? (
        <EmptyState title="暂无平台用户" />
      ) : (
        <LayerCard className="p-4">
          <div className="overflow-x-auto">
            <Table>
              <Table.Header>
                <Table.Row>
                  <Table.Head>用户名 / 姓名</Table.Head>
                  <Table.Head>联系方式</Table.Head>
                  <Table.Head>所属集群</Table.Head>
                  <Table.Head>状态</Table.Head>
                  <Table.Head>创建时间</Table.Head>
                  <Table.Head className="w-36">操作</Table.Head>
                </Table.Row>
              </Table.Header>
              <Table.Body>
                {data.items.map((u) => (
                  <Table.Row key={u.id}>
                    <Table.Cell>
                      <div className="flex flex-col">
                        <button type="button" className="text-left hover:underline" onClick={() => navigate(`/users/${u.id}`)}>
                          <Text size="sm">{u.username}</Text>
                        </button>
                        <Text variant="secondary" size="xs">
                          {u.fullname}
                        </Text>
                      </div>
                    </Table.Cell>
                    <Table.Cell>
                      <Text variant="secondary" size="xs">
                        {[u.mobile, u.email].filter(Boolean).join(' / ') || '-'}
                      </Text>
                    </Table.Cell>
                    <Table.Cell>{u.clusterName || '-'}</Table.Cell>
                    <Table.Cell>
                      <StatusBadge active={u.isOn} />
                    </Table.Cell>
                    <Table.Cell>
                      <Text variant="secondary" size="xs">
                        {u.createdTime}
                      </Text>
                    </Table.Cell>
                    <Table.Cell>
                      <div className="flex items-center gap-1">
                        <IconActionButton label="管理 AccessKey" icon={KeyIcon} onClick={() => void openAccessKeys(u)} />
                        <IconActionButton label="修改用户" icon={PencilSimpleIcon} onClick={() => openEdit(u)} />
                        <IconActionButton label="删除用户" icon={TrashIcon} onClick={() => setDeleteTarget(u)} />
                      </div>
                    </Table.Cell>
                  </Table.Row>
                ))}
              </Table.Body>
            </Table>
          </div>
          <PaginationBar page={data.page} perPage={data.size} total={data.total} onPageChange={setPage} />
        </LayerCard>
      )}

      {akUser && (
        <LayerCard className="p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <Text variant="heading" as="h2">
              {akUser.username} — AccessKey 管理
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
        </LayerCard>
      )}

      <FormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        title={editing ? '修改平台用户' : '创建平台用户'}
        loading={saving}
        onSubmit={save}
      >
        <Input label="用户名 *" value={username} onChange={(e) => setUsername(e.target.value)} />
        <Input
          label={editing ? '登录密码（留空不修改）' : '登录密码 *'}
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <Input label="全名" value={fullname} onChange={(e) => setFullname(e.target.value)} />
        <Input label="手机号" value={mobile} onChange={(e) => setMobile(e.target.value)} />
        <Input label="电子邮箱" value={email} onChange={(e) => setEmail(e.target.value)} />
        <Input label="备注" value={remark} onChange={(e) => setRemark(e.target.value)} />
        {editing && <Switch label="启用账号" checked={isOn} onCheckedChange={setIsOn} />}
      </FormDialog>

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="删除平台用户"
        description={`确定要删除用户「${deleteTarget?.username ?? ''}」吗？`}
        confirmText="删除"
        loading={saving}
        onConfirm={handleDelete}
      />
    </div>
  )
}
