import { Badge } from '@cloudflare/kumo/components/badge'
import { Button } from '@cloudflare/kumo/components/button'
import { Input } from '@cloudflare/kumo/components/input'
import { Select } from '@cloudflare/kumo/components/select'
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

interface UserItem {
  id: number
  username: string
  fullname: string
  mobile: string
  tel?: string
  email: string
  verifiedMobile?: string
  verifiedEmail?: string
  remark: string
  isOn: boolean
  isVerified: boolean
  isRejected?: boolean
  identityIsSubmitted?: boolean
  clusterId?: number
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
  const [pageSize, setPageSize] = useState(20)
  const [keyword, setKeyword] = useState('')
  const [searchInput, setSearchInput] = useState('')
  const [verifying, setVerifying] = useState(false)
  const [mobileIsVerified, setMobileIsVerified] = useState('-1')
  const [clusters, setClusters] = useState<{ id: number; name: string }[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<UserItem | null>(null)
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [password2, setPassword2] = useState('')
  const [fullname, setFullname] = useState('')
  const [mobile, setMobile] = useState('')
  const [tel, setTel] = useState('')
  const [email, setEmail] = useState('')
  const [remark, setRemark] = useState('')
  const [clusterId, setClusterId] = useState('0')
  const [otpOn, setOtpOn] = useState(false)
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
        .get<PagedResult<UserItem>>('/users', {
          page: p,
          size: pageSize,
          keyword,
          isVerifying: verifying || undefined,
          mobileIsVerified: mobileIsVerified === '-1' ? undefined : Number(mobileIsVerified),
        })
        .then(setData)
        .catch((err) => setError(err instanceof ApiError ? err.message : '加载平台用户失败'))
        .finally(() => setLoading(false))
    },
    [page, pageSize, keyword, verifying, mobileIsVerified],
  )

  useEffect(() => {
    load(page)
  }, [page, load])

  useEffect(() => {
    api
      .get<PagedResult<{ id: number; name: string }>>('/clusters/options', { page: 1, size: 200 })
      .then((res) => setClusters(res.items ?? []))
      .catch(() => {})
  }, [])

  function openCreate() {
    setEditing(null)
    setUsername('')
    setPassword('')
    setPassword2('')
    setFullname('')
    setMobile('')
    setTel('')
    setEmail('')
    setRemark('')
    setClusterId('0')
    setOtpOn(false)
    setIsOn(true)
    setDialogOpen(true)
  }

  function openEdit(u: UserItem) {
    setEditing(u)
    setUsername(u.username)
    setPassword('')
    setFullname(u.fullname)
    setMobile(u.mobile)
    setTel(u.tel || '')
    setEmail(u.email)
    setRemark(u.remark)
    setClusterId(String(u.clusterId || 0))
    setOtpOn(false)
    setIsOn(u.isOn)
    setDialogOpen(true)
  }

  async function save() {
    setSaving(true)
    setError('')
    try {
      if (!editing && password !== password2) {
        setError('两次输入的密码不一致')
        setSaving(false)
        return
      }
      const payload = { username, password, fullname, mobile, tel, email, remark, clusterId: Number(clusterId) || 0, otpOn, isOn }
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
        title="用户列表"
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
          placeholder="用户名、全名、手机号..."
          aria-label="搜索平台用户"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          className="w-64"
        />
        <Select
          aria-label="审核状态"
          value={verifying ? '1' : '0'}
          onValueChange={(v) => {
            setVerifying(String(v) === '1')
            setPage(1)
          }}
          items={[
            { value: '0', label: '全部用户' },
            { value: '1', label: '待审核' },
          ]}
        />
        <Select
          aria-label="手机号绑定状态"
          value={mobileIsVerified}
          onValueChange={(v) => {
            setMobileIsVerified(String(v ?? '-1'))
            setPage(1)
          }}
          items={[
            { value: '-1', label: '手机号绑定状态' },
            { value: '1', label: '已绑定' },
            { value: '0', label: '未绑定' },
          ]}
        />
        <Button type="submit" variant="secondary">
          搜索
        </Button>
      </form>

      {error && <ErrorBanner message={error} onRetry={() => load(page)} />}

      {loading ? (
        <LoadingState />
      ) : !data || data.items.length === 0 ? (
        <EmptyState title="暂无用户" />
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
              <Table.Head>关联集群</Table.Head>
              <Table.Head>绑定手机号</Table.Head>
              <Table.Head>联系手机号</Table.Head>
              <Table.Head>注册时间</Table.Head>
              <Table.Head>状态</Table.Head>
              <Table.Head className="w-36">操作</Table.Head>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {data.items.map((u) => (
              <Table.Row
                key={u.id}
                className="cursor-pointer"
                onClick={() => navigate(`/users/${u.id}`)}
              >
                <Table.Cell>
                  <div className="flex flex-col gap-1">
                    <Text size="sm">{u.username}</Text>
                    <div className="flex flex-wrap gap-1">
                      {!u.isVerified && <Badge variant="error">信息未审核</Badge>}
                      {u.isRejected && <Badge variant="error">信息已拒绝</Badge>}
                      {u.identityIsSubmitted && <Badge variant="beta">实名未审核</Badge>}
                    </div>
                  </div>
                </Table.Cell>
                <Table.Cell>{u.fullname || '-'}</Table.Cell>
                <Table.Cell>{u.clusterName || '-'}</Table.Cell>
                <Table.Cell>{u.verifiedMobile || '-'}</Table.Cell>
                <Table.Cell>{u.mobile || '-'}</Table.Cell>
                <Table.Cell>
                  <Text variant="secondary" size="xs">
                    {u.createdTime}
                  </Text>
                </Table.Cell>
                <Table.Cell>
                  <StatusBadge active={u.isOn} />
                </Table.Cell>
                <Table.Cell onClick={(e) => e.stopPropagation()}>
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
      )}

      {akUser && (
        <section className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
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
        title={editing ? '修改用户' : '创建用户'}
        loading={saving}
        onSubmit={save}
      >
        <div className="flex flex-col gap-1">
          <Input label="用户名 *" value={username} onChange={(e) => setUsername(e.target.value)} />
          <Text variant="secondary" size="xs">用户名只能是英文、数字、下划线的组合。</Text>
        </div>
        <div className="flex flex-col gap-1">
          <Input
            label={editing ? '密码（留空不修改）' : '密码 *'}
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          {editing && <Text variant="secondary" size="xs">留空表示不修改。</Text>}
        </div>
        {!editing && <Input label="确认密码 *" type="password" value={password2} onChange={(e) => setPassword2(e.target.value)} />}
        <div className="flex flex-col gap-1">
          <Input label="全名" value={fullname} onChange={(e) => setFullname(e.target.value)} />
          <Text variant="secondary" size="xs">用户姓名或者公司名称等等。</Text>
        </div>
        <div className="flex flex-col gap-1">
          <Select
            label="关联集群"
            value={clusterId}
            onValueChange={(v) => setClusterId(String(v ?? '0'))}
            items={[{ value: '0', label: '不指定' }, ...clusters.map((c) => ({ value: String(c.id), label: c.name }))]}
          />
          <Text variant="secondary" size="xs">
            {editing
              ? '用户发布的网站会自动部署到此集群，修改此选项会同步修改当前用户下的所有网站，但不影响和套餐绑定的服务。'
              : '用户发布的网站会自动部署到此集群。'}
          </Text>
        </div>
        <Input label="手机号" value={mobile} onChange={(e) => setMobile(e.target.value)} />
        <Input label="联系电话" value={tel} onChange={(e) => setTel(e.target.value)} />
        <Input label="电子邮箱" value={email} onChange={(e) => setEmail(e.target.value)} />
        <div className="flex flex-col gap-1">
          <Switch label="启用OTP" checked={otpOn} onCheckedChange={setOtpOn} />
          <Text variant="secondary" size="xs">启用OTP认证后，在用户登录的时候需要同时填写OTP动态密码。</Text>
        </div>
        <Input label="备注" value={remark} onChange={(e) => setRemark(e.target.value)} />
        {editing && <Switch label="启用当前用户" checked={isOn} onCheckedChange={setIsOn} />}
      </FormDialog>

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="删除用户"
        description={`确定要删除用户「${deleteTarget?.username ?? ''}」吗？`}
        confirmText="删除"
        loading={saving}
        onConfirm={handleDelete}
      />
    </div>
  )
}
