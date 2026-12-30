import { Badge } from '@cloudflare/kumo/components/badge'
import { Button } from '@cloudflare/kumo/components/button'
import { Checkbox } from '@cloudflare/kumo/components/checkbox'
import { Input } from '@cloudflare/kumo/components/input'
import { Switch } from '@cloudflare/kumo/components/switch'
import { Table } from '@/components/common/Table'
import { Text } from '@cloudflare/kumo/components/text'
import { KeyRound as KeyIcon, Pencil as PencilSimpleIcon, Plus as PlusIcon, Trash2 as TrashIcon } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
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
  { code: 'server', label: '网站列表' },
  { code: 'node', label: '边缘节点' },
  { code: 'dns', label: '域名解析' },
  { code: 'user', label: '平台用户' },
  { code: 'admin', label: '系统用户' },
  { code: 'finance', label: '财务管理' },
  { code: 'log', label: '日志审计' },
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
  otpIsOn?: boolean
  hasWeakPassword?: boolean
  createdTime: string
}

interface AccessKeyItem {
  id: number
  uniqueId: string
  secret: string
  description: string
  accessedTime?: string
}

export function AdminsPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const [data, setData] = useState<PagedResult<AdminItem> | null>(null)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [keyword, setKeyword] = useState('')
  const [searchInput, setSearchInput] = useState('')
  const [hasWeakPassword, setHasWeakPassword] = useState(searchParams.get('hasWeakPassword') === '1')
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
  const [otpOn, setOtpOn] = useState(false)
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
        .get<PagedResult<AdminItem>>('/admins', { page: p, size: pageSize, keyword, hasWeakPassword: hasWeakPassword || undefined })
        .then(setData)
        .catch((err) => setError(err instanceof ApiError ? err.message : '加载管理员失败'))
        .finally(() => setLoading(false))
    },
    [page, pageSize, keyword, hasWeakPassword],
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
    setOtpOn(false)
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
    setOtpOn(Boolean(a.otpIsOn))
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
      const payload = { username, password, fullname, isSuper, isOn, canLogin, otpOn, modules }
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

      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          setPage(1)
          setKeyword(searchInput.trim())
        }}
      >
        <Input
          placeholder="用户名、全名 ..."
          aria-label="搜索系统用户"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          className="w-56"
        />
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={hasWeakPassword} onChange={(e) => { setHasWeakPassword(e.target.checked); setPage(1) }} />
          仅显示弱密码账号
        </label>
        <Button type="submit" variant="secondary">
          搜索
        </Button>
      </form>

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
              <Table.Head>用户名</Table.Head>
              <Table.Head>全名</Table.Head>
              <Table.Head>允许登录</Table.Head>
              <Table.Head>OTP认证</Table.Head>
              <Table.Head>状态</Table.Head>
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
                  <div className="flex flex-col gap-1">
                    <Text size="sm">{a.username}</Text>
                    <div className="flex flex-wrap gap-1">
                      {a.isSuper && <Badge variant="primary">超级管理员</Badge>}
                      {a.hasWeakPassword && <Badge variant="error">弱密码</Badge>}
                    </div>
                  </div>
                </Table.Cell>
                <Table.Cell>{a.fullname || '-'}</Table.Cell>
                <Table.Cell>
                  <Badge variant={a.canLogin ? 'success' : 'secondary'}>{a.canLogin ? 'Y' : 'N'}</Badge>
                </Table.Cell>
                <Table.Cell>
                  <Badge variant={a.otpIsOn ? 'success' : 'secondary'}>{a.otpIsOn ? 'Y' : 'N'}</Badge>
                </Table.Cell>
                <Table.Cell>
                  <StatusBadge active={a.isOn} />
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
          <Text variant="secondary" size="xs">描述AccessKey的用途等。</Text>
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
                  <Table.Head>最后访问时间</Table.Head>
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
                      <Text variant="secondary" size="xs">
                        {k.accessedTime && k.accessedTime !== '1970-01-01 08:00:00' ? k.accessedTime : '-'}
                      </Text>
                    </Table.Cell>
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
        title={editing ? '修改系统用户' : '创建系统用户'}
        loading={saving}
        onSubmit={save}
      >
        <div className="flex flex-col gap-1">
          <Input label="全名" value={fullname} onChange={(e) => setFullname(e.target.value)} />
          <Text variant="secondary" size="xs">可以输入姓名、公司名等容易识别的名称。</Text>
        </div>
        <div className="flex flex-col gap-1">
          <Input label="登录用户名 *" value={username} onChange={(e) => setUsername(e.target.value)} />
          <Text variant="secondary" size="xs">用户名只能英文、数字、下划线的组合。</Text>
        </div>
        <div className="flex flex-col gap-1">
          <Input
            label={editing ? '登录密码（留空不修改）' : '登录密码 *'}
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          {editing && <Text variant="secondary" size="xs">留空表示不修改。</Text>}
        </div>
        <div className="flex flex-col gap-1">
          <Switch label="允许登录" checked={canLogin} onCheckedChange={setCanLogin} />
          <Text variant="secondary" size="xs">选中后，当前管理员才可以登录当前的管理平台。</Text>
        </div>
        <div className="flex flex-col gap-1">
          <Switch label="超级管理员" checked={isSuper} onCheckedChange={setIsSuper} />
          <Text variant="secondary" size="xs">选中后，表示当前管理员为超级管理员；超级管理员自动拥有所有的管理权限。</Text>
        </div>
        {!isSuper && (
          <div className="flex flex-col gap-2">
            <Text size="sm">权限</Text>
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
        <div className="flex flex-col gap-1">
          <Switch label="启用OTP" checked={otpOn} onCheckedChange={setOtpOn} />
          <Text variant="secondary" size="xs">启用OTP认证后，在用户登录的时候需要同时填写OTP动态密码。</Text>
        </div>
        {editing && <Switch label="启用当前管理员" checked={isOn} onCheckedChange={setIsOn} />}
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
