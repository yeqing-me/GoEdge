import { Badge } from '@cloudflare/kumo/components/badge'
import { Button } from '@cloudflare/kumo/components/button'
import { Checkbox } from '@cloudflare/kumo/components/checkbox'
import { Input, Textarea } from '@cloudflare/kumo/components/input'
import { Select } from '@cloudflare/kumo/components/select'
import { Switch } from '@cloudflare/kumo/components/switch'
import { Table } from '@/components/common/Table'
import { Tabs } from '@cloudflare/kumo/components/tabs'
import { Text } from '@cloudflare/kumo/components/text'
import { ArrowLeft as ArrowLeftIcon, Pencil as PencilSimpleIcon, Play as PlayIcon, Plus as PlusIcon, Trash2 as TrashIcon } from 'lucide-react'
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
  SuccessBanner,
} from '@/components/common'

interface OptionItem {
  id: number
  name?: string
}

interface UserOption {
  id: number
  username: string
  fullname: string
  name: string
}

function CertsSubNav() {
  const navigate = useNavigate()
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button variant="ghost" size="sm" icon={ArrowLeftIcon} onClick={() => navigate('/servers/certs')}>
        返回证书列表
      </Button>
      <Button variant="secondary" size="sm" onClick={() => navigate('/servers/certs/acme')}>
        ACME 任务
      </Button>
      <Button variant="secondary" size="sm" onClick={() => navigate('/servers/certs/acme/users')}>
        ACME 用户
      </Button>
      <Button variant="secondary" size="sm" onClick={() => navigate('/servers/certs/acme/accounts')}>
        ACME 账号
      </Button>
      <Button variant="secondary" size="sm" onClick={() => navigate('/servers/certs/ocsp')}>
        OCSP 监控
      </Button>
    </div>
  )
}

interface AcmeTask {
  id: number
  isOn: boolean
  authType: string
  authURL: string
  dnsDomain: string
  domains: string[]
  autoRenew: boolean
  acmeUserId: number
  acmeUserEmail: string
  dnsProviderId: number
  dnsProviderName: string
  certId: number
  beginTime: string
  endTime: string
  createdTime: string
  userId?: number
  userName?: string
  latestLog?: {
    id: number
    isOk: boolean
    error: string
    createdTime: string
  } | null
}

interface AcmeUser {
  id: number
  email: string
  description: string
  providerCode: string
  providerName: string
  accountId: number
  accountName: string
  createdTime: string
}

interface AcmeAccount {
  id: number
  name: string
  isOn: boolean
  providerCode: string
  providerName: string
  eabKid: string
  error: string
}

interface AcmeProvider {
  code: string
  name: string
  requireEAB: boolean
  description: string
  eabDescription: string
}

function useAcmeOptions() {
  const [providers, setProviders] = useState<AcmeProvider[]>([])
  const [users, setUsers] = useState<AcmeUser[]>([])
  const [accounts, setAccounts] = useState<AcmeAccount[]>([])
  const [dnsProviders, setDnsProviders] = useState<OptionItem[]>([])
  const [platformUsers, setPlatformUsers] = useState<UserOption[]>([])
  useEffect(() => {
    api.get<{ items: AcmeProvider[] }>('/servers/certs/acme/providers').then((r) => setProviders(r.items)).catch(() => {})
    api.get<PagedResult<AcmeUser>>('/servers/certs/acme/users', { page: 1, size: 200 }).then((r) => setUsers(r.items)).catch(() => {})
    api.get<PagedResult<AcmeAccount>>('/servers/certs/acme/accounts', { page: 1, size: 200 }).then((r) => setAccounts(r.items)).catch(() => {})
    api.get<PagedResult<OptionItem>>('/dns/providers', { page: 1, size: 200 }).then((r) => setDnsProviders(r.items)).catch(() => {})
    api.get<{ items: UserOption[] }>('/servers/users/options').then((r) => setPlatformUsers(r.items ?? [])).catch(() => {})
  }, [])
  return { providers, users, accounts, dnsProviders, platformUsers }
}

export function AcmeTasksPage() {
  const navigate = useNavigate()
  const { users, dnsProviders, platformUsers } = useAcmeOptions()
  const [data, setData] = useState<PagedResult<AcmeTask> | null>(null)
  const [type, setType] = useState('')
  const [userType, setUserType] = useState('')
  const [userId, setUserId] = useState('0')
  const [keyword, setKeyword] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [runningId, setRunningId] = useState(0)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<AcmeTask | null>(null)
  const [acmeUserId, setAcmeUserId] = useState('0')
  const [authType, setAuthType] = useState('http')
  const [dnsProviderId, setDnsProviderId] = useState('0')
  const [dnsDomain, setDnsDomain] = useState('')
  const [domains, setDomains] = useState('')
  const [autoRenew, setAutoRenew] = useState(true)
  const [authURL, setAuthURL] = useState('')
  const [platformUserId, setPlatformUserId] = useState('0')
  const [deleteTarget, setDeleteTarget] = useState<AcmeTask | null>(null)

  const load = useCallback(
    (p = page) => {
      setLoading(true)
      setError('')
      api
        .get<PagedResult<AcmeTask>>('/servers/certs/acme/tasks', {
          page: p,
          size: pageSize,
          type,
          keyword,
          userType: userType || undefined,
          userId: Number(userId) || undefined,
        })
        .then(setData)
        .catch((err) => setError(err instanceof ApiError ? err.message : '加载 ACME 任务失败'))
        .finally(() => setLoading(false))
    },
    [page, pageSize, type, keyword, userType, userId],
  )
  useEffect(() => {
    load(page)
  }, [page, load])

  function openCreate() {
    setEditing(null)
    setAcmeUserId(users[0] ? String(users[0].id) : '0')
    setAuthType('http')
    setDnsProviderId('0')
    setDnsDomain('')
    setDomains('')
    setAutoRenew(true)
    setAuthURL('')
    setPlatformUserId('0')
    setDialogOpen(true)
  }
  function openEdit(t: AcmeTask) {
    setEditing(t)
    setAcmeUserId(String(t.acmeUserId || users[0]?.id || 0))
    setAuthType(t.authType || 'http')
    setDnsProviderId(String(t.dnsProviderId || 0))
    setDnsDomain(t.dnsDomain || '')
    setDomains((t.domains ?? []).join('\n'))
    setAutoRenew(t.autoRenew)
    setAuthURL(t.authURL || '')
    setPlatformUserId(String(t.userId || 0))
    setDialogOpen(true)
  }
  async function save() {
    setSaving(true)
    setError('')
    try {
      const payload = {
        userId: Number(platformUserId) || 0,
        acmeUserId: Number(acmeUserId) || 0,
        authType,
        dnsProviderId: Number(dnsProviderId) || 0,
        dnsDomain,
        domains: domains.split(/[\n,]+/).map((s) => s.trim()).filter(Boolean),
        autoRenew,
        authURL,
      }
      if (editing) {
        await api.put(`/servers/certs/acme/tasks/${editing.id}`, payload)
      } else {
        await api.post('/servers/certs/acme/tasks', payload)
      }
      setDialogOpen(false)
      setNotice(editing ? 'ACME 任务已更新' : 'ACME 任务已创建')
      load(1)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存 ACME 任务失败')
    } finally {
      setSaving(false)
    }
  }
  async function runTask(id: number) {
    setError('')
    setNotice('')
    setRunningId(id)
    try {
      const res = await api.post<{ isOk: boolean; error: string }>(`/servers/certs/acme/tasks/${id}/run`)
      if (res.isOk) setNotice('ACME 证书申请成功')
      else setError(res.error || 'ACME 证书申请失败')
      load(page)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '运行 ACME 任务失败')
    } finally {
      setRunningId(0)
    }
  }
  async function removeTask() {
    if (!deleteTarget) return
    setSaving(true)
    try {
      await api.delete(`/servers/certs/acme/tasks/${deleteTarget.id}`)
      setDeleteTarget(null)
      load(page)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '删除任务失败')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <CertsSubNav />
      <PageHeader
        title="ACME 证书任务"
        description="通过 ACME 协议自动申请与续期 HTTPS 证书"
        actions={
          <Button variant="primary" icon={PlusIcon} onClick={openCreate}>
            添加任务
          </Button>
        }
      />
      {error && <ErrorBanner message={error} onRetry={() => load(page)} />}
      {notice && <SuccessBanner message={notice} />}
      {runningId > 0 && (
        <Text variant="secondary" size="sm">
          任务执行中，可能需要较长时间，请耐心等待.
        </Text>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Select
          aria-label="任务类型"
          value={type}
          onValueChange={(v) => {
            setType(String(v ?? ''))
            setPage(1)
          }}
          items={[
            { value: '', label: '全部任务' },
            { value: 'available', label: '有效' },
            { value: 'expiring30', label: '30 天内到期' },
            { value: 'expiring7', label: '7 天内到期' },
            { value: 'expired', label: '已过期' },
          ]}
        />
        <Tabs
          className="w-fit max-w-full"
          variant="segmented"
          value={userType}
          onValueChange={(v) => {
            setUserType(v)
            setUserId('0')
            setPage(1)
          }}
          tabs={[
            { value: '', label: '管理员证书' },
            { value: 'user', label: '用户证书' },
          ]}
        />
        <Select
          aria-label="所属用户"
          value={userId}
          onValueChange={(v) => {
            const next = String(v ?? '0')
            setUserId(next)
            if (next !== '0') setUserType('user')
            setPage(1)
          }}
          items={[{ value: '0', label: '全部用户' }, ...platformUsers.map((u) => ({ value: String(u.id), label: u.name }))]}
        />
        <form
          className="flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            setPage(1)
            setKeyword(search.trim())
          }}
        >
          <Input placeholder="搜索域名..." aria-label="搜索域名" value={search} onChange={(e) => setSearch(e.target.value)} className="w-56" />
          <Button type="submit" variant="secondary">
            搜索
          </Button>
        </form>
      </div>
      {loading ? (
        <LoadingState />
      ) : !data || data.items.length === 0 ? (
        <EmptyState title="暂无 ACME 任务" />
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
                <Table.Head>ACME 用户</Table.Head>
                <Table.Head>证书域名</Table.Head>
                <Table.Head>到期时间</Table.Head>
                <Table.Head>最近执行</Table.Head>
                <Table.Head>自动续期</Table.Head>
                <Table.Head>关联证书</Table.Head>
                <Table.Head>所属用户</Table.Head>
                <Table.Head className="w-36">操作</Table.Head>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {data.items.map((task) => (
                <Table.Row key={task.id}>
                  <Table.Cell>
                    <div className="flex flex-col gap-1">
                      <Text size="sm">{task.acmeUserEmail || '-'}</Text>
                      <div className="flex flex-wrap gap-1">
                        <Badge variant="secondary">{task.authType === 'dns' ? 'DNS' : 'HTTP'}</Badge>
                        {task.dnsProviderName && <Badge variant="secondary">{task.dnsProviderName}</Badge>}
                      </div>
                    </div>
                  </Table.Cell>
                  <Table.Cell>
                    <div className="flex flex-wrap gap-1">
                      {(task.domains ?? []).map((d) => (
                        <Badge key={d} variant="secondary">
                          {d}
                        </Badge>
                      ))}
                    </div>
                  </Table.Cell>
                  <Table.Cell>
                    <Text variant="secondary" size="xs">
                      {task.certId ? `${task.endTime || '-'}` : '-'}
                    </Text>
                  </Table.Cell>
                  <Table.Cell>
                    {task.latestLog ? (
                      task.latestLog.isOk ? (
                        <Text variant="secondary" size="xs">
                          {task.latestLog.createdTime}
                        </Text>
                      ) : (
                        <span title={task.latestLog.error}>
                          <Badge variant="error">{task.latestLog.createdTime}</Badge>
                        </span>
                      )
                    ) : (
                      <Text variant="secondary" size="xs">
                        尚未执行
                      </Text>
                    )}
                  </Table.Cell>
                  <Table.Cell>
                    <Badge variant={task.autoRenew ? 'success' : 'secondary'}>{task.autoRenew ? 'Y' : 'N'}</Badge>
                  </Table.Cell>
                  <Table.Cell>
                    {task.certId ? (
                      <Button variant="ghost" size="sm" onClick={() => navigate(`/servers/certs/${task.certId}`)}>
                        查看证书
                      </Button>
                    ) : (
                      '-'
                    )}
                  </Table.Cell>
                  <Table.Cell>
                    <Text variant="secondary" size="xs">
                      {task.userId ? task.userName || `用户 #${task.userId}` : '管理员'}
                    </Text>
                  </Table.Cell>
                  <Table.Cell>
                    <div className="flex items-center gap-1">
                      <IconActionButton
                        label="运行任务"
                        icon={PlayIcon}
                        loading={runningId === task.id}
                        disabled={runningId > 0}
                        onClick={() => void runTask(task.id)}
                      />
                      <IconActionButton label="修改任务" icon={PencilSimpleIcon} onClick={() => openEdit(task)} />
                      <IconActionButton label="删除任务" icon={TrashIcon} onClick={() => setDeleteTarget(task)} />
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
        title={editing ? '修改 ACME 任务' : '添加 ACME 任务'}
        size="lg"
        loading={saving}
        onSubmit={save}
      >
        <div className="flex flex-col gap-1">
          <Select
            label="所属用户"
            value={platformUserId}
            onValueChange={(v) => setPlatformUserId(String(v ?? '0'))}
            items={[{ value: '0', label: '管理员' }, ...platformUsers.map((u) => ({ value: String(u.id), label: u.name }))]}
          />
          <Text variant="secondary" size="xs">可选项，选择证书所属用户，如果没有选择，则视为管理员所有。</Text>
        </div>
        <div className="flex flex-col gap-1">
          <Select
            label="ACME 用户 *"
            value={acmeUserId}
            onValueChange={(v) => setAcmeUserId(String(v ?? '0'))}
            items={users.map((u) => ({ value: String(u.id), label: `${u.email} (${u.providerName || u.providerCode})` }))}
          />
          <Text variant="secondary" size="xs">选择一个作为申请证书的用户。</Text>
        </div>
        <div className="flex flex-col gap-1">
          <Select
            label="认证方式"
            value={authType}
            onValueChange={(v) => setAuthType(String(v ?? 'http'))}
            items={[
              { value: 'http', label: 'HTTP 认证' },
              { value: 'dns', label: 'DNS 认证' },
            ]}
          />
          <Text variant="secondary" size="xs">
            {authType === 'dns'
              ? '我们在申请免费证书的过程中需要自动增加或修改相关域名的TXT记录，请先确保你已经在"域名解析" -- "DNS服务商" 中已经添加了对应的DNS服务商账号。'
              : '使用HTTP认证的方式请求网址/.well-known/acme-challenge/令牌校验，该方式要求需要实现将域名解析到集群上，之后系统会自动生成网址信息；这种方式不支持泛域名证书的申请。'}
          </Text>
        </div>
        {authType === 'dns' && (
          <>
            <div className="flex flex-col gap-1">
              <Select
                label="DNS服务商 *"
                value={dnsProviderId}
                onValueChange={(v) => setDnsProviderId(String(v ?? '0'))}
                items={[{ value: '0', label: '请选择' }, ...dnsProviders.map((p) => ({ value: String(p.id), label: p.name || String(p.id) }))]}
              />
              <Text variant="secondary" size="xs">用于自动创建域名解析记录。</Text>
            </div>
            <div className="flex flex-col gap-1">
              <Input label="顶级域名 *" value={dnsDomain} onChange={(e) => setDnsDomain(e.target.value)} />
              <Text variant="secondary" size="xs">用于在DNS服务商账号中操作解析记录的域名，比如 example.com，不要输入二级或别的多级域名。</Text>
            </div>
          </>
        )}
        <div className="flex flex-col gap-1">
          <Textarea
            label="证书域名（每行一个）*"
            rows={5}
            value={domains}
            onChange={(e) => setDomains(e.target.value)}
          />
          <Text variant="secondary" size="xs">
            {authType === 'dns'
              ? '需要申请的证书中包含的域名列表，所有域名必须是同一个顶级域名。'
              : '需要申请的证书中包含的域名列表使用HTTP认证方式时，域名中不能含有通配符。'}
          </Text>
        </div>
        <div className="flex flex-col gap-1">
          <Switch label="自动续期" checked={autoRenew} onCheckedChange={setAutoRenew} />
          <Text variant="secondary" size="xs">选中后，表示在免费证书临近到期之前尝试自动续期。</Text>
        </div>
        {authType === 'http' && (
          <div className="flex flex-col gap-1">
            <Input label="HTTP 认证 URL（可选）" value={authURL} onChange={(e) => setAuthURL(e.target.value)} />
            <Text variant="secondary" size="xs">将认证数据以JSON的方式POST到此URL上，可以依此生成认证文件或者设置DNS域名解析；仅适用于未绑定当前CDN系统的域名。</Text>
          </div>
        )}
      </FormDialog>
      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="删除 ACME 任务"
        description={`确定要删除 ACME 任务「${(deleteTarget?.domains ?? []).join(', ')}」吗？`}
        confirmText="删除"
        loading={saving}
        onConfirm={removeTask}
      />
    </div>
  )
}

export function AcmeUsersPage() {
  const { providers, accounts, platformUsers } = useAcmeOptions()
  const [data, setData] = useState<PagedResult<AcmeUser> | null>(null)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<AcmeUser | null>(null)
  const [email, setEmail] = useState('')
  const [description, setDescription] = useState('')
  const [providerCode, setProviderCode] = useState('')
  const [accountId, setAccountId] = useState('0')
  const [platformUserId, setPlatformUserId] = useState('0')
  const [deleteTarget, setDeleteTarget] = useState<AcmeUser | null>(null)

  const load = useCallback(async (p = page) => {
    setLoading(true)
    setError('')
    try {
      setData(await api.get<PagedResult<AcmeUser>>('/servers/certs/acme/users', { page: p, size: pageSize }))
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载 ACME 用户失败')
    } finally {
      setLoading(false)
    }
  }, [page, pageSize])
  useEffect(() => {
    void load(page)
  }, [load])

  function openCreate() {
    setEditing(null)
    setEmail('')
    setDescription('')
    setProviderCode(providers[0]?.code || '')
    setAccountId('0')
    setPlatformUserId('0')
    setDialogOpen(true)
  }
  function openEdit(item: AcmeUser) {
    setEditing(item)
    setEmail(item.email)
    setDescription(item.description || '')
    setProviderCode(item.providerCode || '')
    setAccountId(String(item.accountId || 0))
    setDialogOpen(true)
  }
  async function save() {
    setSaving(true)
    setError('')
    try {
      if (editing) {
        await api.put(`/servers/certs/acme/users/${editing.id}`, { description })
      } else {
        await api.post('/servers/certs/acme/users', {
          userId: Number(platformUserId) || 0,
          email,
          description,
          providerCode,
          accountId: Number(accountId) || 0,
        })
      }
      setDialogOpen(false)
      void load(page)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存 ACME 用户失败')
    } finally {
      setSaving(false)
    }
  }
  async function remove() {
    if (!deleteTarget) return
    setSaving(true)
    try {
      await api.delete(`/servers/certs/acme/users/${deleteTarget.id}`)
      setDeleteTarget(null)
      void load(page)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '删除 ACME 用户失败')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <CertsSubNav />
      <PageHeader
        title="ACME 用户"
        description="管理申请 ACME 证书使用的邮箱与服务商"
        actions={
          <Button variant="primary" icon={PlusIcon} onClick={openCreate}>
            添加 ACME 用户
          </Button>
        }
      />
      {error && <ErrorBanner message={error} onRetry={() => load(page)} />}
      {loading ? (
        <LoadingState />
      ) : !data || data.items.length === 0 ? (
        <EmptyState title="暂无 ACME 用户" />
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
                <Table.Head>邮箱</Table.Head>
                <Table.Head>服务商</Table.Head>
                <Table.Head>账号</Table.Head>
                <Table.Head>描述</Table.Head>
                <Table.Head className="w-24">操作</Table.Head>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {data.items.map((u) => (
                <Table.Row key={u.id}>
                  <Table.Cell>{u.email}</Table.Cell>
                  <Table.Cell>{u.providerName || u.providerCode}</Table.Cell>
                  <Table.Cell>{u.accountName || '-'}</Table.Cell>
                  <Table.Cell>{u.description || '-'}</Table.Cell>
                  <Table.Cell>
                    <div className="flex gap-1">
                      <IconActionButton label="修改 ACME 用户" icon={PencilSimpleIcon} onClick={() => openEdit(u)} />
                      <IconActionButton label="删除 ACME 用户" icon={TrashIcon} onClick={() => setDeleteTarget(u)} />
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
        title={editing ? '修改 ACME 用户' : '添加 ACME 用户'}
        loading={saving}
        onSubmit={save}
      >
        {editing ? (
          <>
            <div className="flex flex-col gap-1">
              <Text size="sm">邮箱：{editing.email}</Text>
              <Text variant="secondary" size="xs">用于自动注册用户的邮箱，不允许修改。</Text>
            </div>
            <Input label="描述" value={description} onChange={(e) => setDescription(e.target.value)} />
          </>
        ) : (
          <>
            <Select
              label="所属用户"
              value={platformUserId}
              onValueChange={(v) => setPlatformUserId(String(v ?? '0'))}
              items={[{ value: '0', label: '管理员' }, ...platformUsers.map((u) => ({ value: String(u.id), label: u.name }))]}
            />
            <div className="flex flex-col gap-1">
              <Input label="邮箱 *" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
              <Text variant="secondary" size="xs">用于自动注册用户的邮箱。</Text>
            </div>
            <Select
              label="ACME 服务商 *"
              value={providerCode}
              onValueChange={(v) => setProviderCode(String(v ?? ''))}
              items={providers.map((p) => ({ value: p.code, label: p.name }))}
            />
            <Select
              label="服务商账号"
              value={accountId}
              onValueChange={(v) => setAccountId(String(v ?? '0'))}
              items={[
                { value: '0', label: '不指定' },
                ...accounts
                  .filter((a) => !providerCode || a.providerCode === providerCode)
                  .map((a) => ({ value: String(a.id), label: a.name })),
              ]}
            />
            <Input label="描述" value={description} onChange={(e) => setDescription(e.target.value)} />
          </>
        )}
      </FormDialog>
      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="删除 ACME 用户"
        description={`确定要删除 ACME 用户「${deleteTarget?.email ?? ''}」吗？`}
        confirmText="删除"
        loading={saving}
        onConfirm={remove}
      />
    </div>
  )
}

export function AcmeAccountsPage() {
  const { providers } = useAcmeOptions()
  const [data, setData] = useState<PagedResult<AcmeAccount> | null>(null)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<AcmeAccount | null>(null)
  const [name, setName] = useState('')
  const [providerCode, setProviderCode] = useState('')
  const [eabKid, setEabKid] = useState('')
  const [eabKey, setEabKey] = useState('')
  const [deleteTarget, setDeleteTarget] = useState<AcmeAccount | null>(null)

  const load = useCallback(async (p = page) => {
    setLoading(true)
    setError('')
    try {
      setData(await api.get<PagedResult<AcmeAccount>>('/servers/certs/acme/accounts', { page: p, size: pageSize }))
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载 ACME 账号失败')
    } finally {
      setLoading(false)
    }
  }, [page, pageSize])
  useEffect(() => {
    void load(page)
  }, [load])

  function openCreate() {
    setEditing(null)
    setName('')
    setProviderCode(providers.find((p) => p.requireEAB)?.code || providers[0]?.code || '')
    setEabKid('')
    setEabKey('')
    setDialogOpen(true)
  }
  function openEdit(a: AcmeAccount) {
    setEditing(a)
    setName(a.name)
    setProviderCode(a.providerCode || '')
    setEabKid(a.eabKid || '')
    setEabKey('')
    setDialogOpen(true)
  }
  async function save() {
    setSaving(true)
    setError('')
    try {
      if (editing) {
        await api.put(`/servers/certs/acme/accounts/${editing.id}`, { name, eabKid, eabKey })
      } else {
        await api.post('/servers/certs/acme/accounts', { name, providerCode, eabKid, eabKey })
      }
      setDialogOpen(false)
      void load(page)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存 ACME 账号失败')
    } finally {
      setSaving(false)
    }
  }
  async function remove() {
    if (!deleteTarget) return
    setSaving(true)
    try {
      await api.delete(`/servers/certs/acme/accounts/${deleteTarget.id}`)
      setDeleteTarget(null)
      void load(page)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '删除 ACME 账号失败')
    } finally {
      setSaving(false)
    }
  }
  const selectedProvider = providers.find((p) => p.code === providerCode)

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <CertsSubNav />
      <PageHeader
        title="ACME 服务商账号"
        description="配置需要 EAB 凭证的 ACME 服务商账号"
        actions={
          <Button variant="primary" icon={PlusIcon} onClick={openCreate}>
            添加账号
          </Button>
        }
      />
      {error && <ErrorBanner message={error} onRetry={() => load(page)} />}
      {loading ? (
        <LoadingState />
      ) : !data || data.items.length === 0 ? (
        <EmptyState title="暂无 ACME 账号" />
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
                <Table.Head>账号名称</Table.Head>
                <Table.Head>服务商</Table.Head>
                <Table.Head>EAB Kid</Table.Head>
                <Table.Head>状态</Table.Head>
                <Table.Head className="w-24">操作</Table.Head>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {data.items.map((a) => (
                <Table.Row key={a.id}>
                  <Table.Cell>{a.name}</Table.Cell>
                  <Table.Cell>{a.providerName || a.providerCode}</Table.Cell>
                  <Table.Cell>{a.eabKid || '-'}</Table.Cell>
                  <Table.Cell>
                    {a.error ? <Badge variant="error">{a.error}</Badge> : <Badge variant={a.isOn ? 'success' : 'secondary'}>{a.isOn ? '正常' : '停用'}</Badge>}
                  </Table.Cell>
                  <Table.Cell>
                    <div className="flex gap-1">
                      <IconActionButton label="修改账号" icon={PencilSimpleIcon} onClick={() => openEdit(a)} />
                      <IconActionButton label="删除账号" icon={TrashIcon} onClick={() => setDeleteTarget(a)} />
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
        title={editing ? '修改 ACME 账号' : '添加 ACME 账号'}
        loading={saving}
        onSubmit={save}
      >
        <div className="flex flex-col gap-1">
          <Input label="账号名称 *" value={name} onChange={(e) => setName(e.target.value)} />
          <Text variant="secondary" size="xs">为当前账号起一个容易识别的名称。</Text>
        </div>
        {!editing && (
          <div className="flex flex-col gap-1">
            <Select
              label="服务商 *"
              value={providerCode}
              onValueChange={(v) => setProviderCode(String(v ?? ''))}
              items={providers.map((p) => ({ value: p.code, label: p.name }))}
            />
            {selectedProvider?.description && (
              <Text variant="secondary" size="xs">{selectedProvider.description}</Text>
            )}
          </div>
        )}
        {(selectedProvider?.requireEAB || editing?.eabKid) && (
          <>
            <Input label="EAB Kid" value={eabKid} onChange={(e) => setEabKid(e.target.value)} />
            <Input label="EAB HMAC Key" type="password" value={eabKey} onChange={(e) => setEabKey(e.target.value)} />
            {selectedProvider?.eabDescription && (
              <Text variant="secondary" size="xs">{selectedProvider.eabDescription}</Text>
            )}
          </>
        )}
      </FormDialog>
      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="删除 ACME 账号"
        description={`确定要删除 ACME 账号「${deleteTarget?.name ?? ''}」吗？`}
        confirmText="删除"
        loading={saving}
        onConfirm={remove}
      />
    </div>
  )
}

interface OcspCert {
  id: number
  name: string
  isOn: boolean
  isCA: boolean
  isACME: boolean
  dnsNames: string[]
  ocspError: string
  ocspIsUpdated: boolean
  hasOCSP: boolean
  beginTime: string
  endTime: string
}

export function CertOcspPage() {
  const [data, setData] = useState<PagedResult<OcspCert> | null>(null)
  const [keyword, setKeyword] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [selectedIds, setSelectedIds] = useState<number[]>([])

  const load = useCallback(
    (p = page) => {
      setLoading(true)
      setError('')
      setSelectedIds([])
      api
        .get<PagedResult<OcspCert>>('/servers/certs/ocsp', { page: p, size: pageSize, keyword })
        .then(setData)
        .catch((err) => setError(err instanceof ApiError ? err.message : '加载 OCSP 列表失败'))
        .finally(() => setLoading(false))
    },
    [page, pageSize, keyword],
  )
  useEffect(() => {
    load(page)
  }, [page, load])

  async function action(kind: 'reset' | 'ignore', ids: number[]) {
    if (ids.length === 0) return
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.post(`/servers/certs/ocsp/${kind}`, { ids })
      setNotice(kind === 'reset' ? '已触发重新获取 OCSP' : '已忽略该证书 OCSP 错误')
      setSelectedIds([])
      load(page)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '操作失败')
    } finally {
      setSaving(false)
    }
  }
  async function resetAll() {
    setSaving(true)
    setError('')
    try {
      await api.post('/servers/certs/ocsp/reset-all')
      setNotice('已重置全部 OCSP 证书')
      load(page)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '操作失败')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <CertsSubNav />
      <PageHeader
        title="OCSP 监控"
        description="查看 OCSP 更新异常的证书并重新获取或忽略"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              loading={saving}
              disabled={selectedIds.length === 0}
              onClick={() => void action('reset', selectedIds)}
            >
              批量重新获取
            </Button>
            <Button
              variant="secondary"
              size="sm"
              loading={saving}
              disabled={selectedIds.length === 0}
              onClick={() => void action('ignore', selectedIds)}
            >
              批量忽略
            </Button>
            <Button variant="secondary" size="sm" loading={saving} onClick={resetAll}>
              重置全部
            </Button>
          </div>
        }
      />
      {error && <ErrorBanner message={error} onRetry={() => load(page)} />}
      {notice && <SuccessBanner message={notice} />}
      <form
        className="flex items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          setPage(1)
          setKeyword(search.trim())
        }}
      >
        <Input placeholder="搜索证书名称..." aria-label="搜索证书" value={search} onChange={(e) => setSearch(e.target.value)} className="w-56" />
        <Button type="submit" variant="secondary">
          搜索
        </Button>
      </form>
      {loading ? (
        <LoadingState />
      ) : !data || data.items.length === 0 ? (
        <EmptyState title="暂无 OCSP 异常证书" />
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
                <Table.Head className="w-10">
                  <Checkbox
                    aria-label="全选 OCSP 证书"
                    checked={data.items.length > 0 && selectedIds.length === data.items.length}
                    onCheckedChange={(checked) =>
                      setSelectedIds(checked === true ? data.items.map((cert) => cert.id) : [])
                    }
                  />
                </Table.Head>
                <Table.Head>证书名称</Table.Head>
                <Table.Head>错误信息</Table.Head>
                <Table.Head>有效期</Table.Head>
                <Table.Head className="w-40">操作</Table.Head>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {data.items.map((cert) => (
                <Table.Row key={cert.id}>
                  <Table.Cell>
                    <Checkbox
                      aria-label={`选择 ${cert.name}`}
                      checked={selectedIds.includes(cert.id)}
                      onCheckedChange={(checked) =>
                        setSelectedIds((prev) =>
                          checked === true ? [...new Set([...prev, cert.id])] : prev.filter((id) => id !== cert.id),
                        )
                      }
                    />
                  </Table.Cell>
                  <Table.Cell>{cert.name}</Table.Cell>
                  <Table.Cell>
                    <Text variant="secondary" size="xs">
                      {cert.ocspError || '-'}
                    </Text>
                  </Table.Cell>
                  <Table.Cell>
                    <Text variant="secondary" size="xs">
                      {cert.beginTime} ~ {cert.endTime}
                    </Text>
                  </Table.Cell>
                  <Table.Cell>
                    <div className="flex gap-2">
                      <Button variant="secondary" size="sm" loading={saving} onClick={() => void action('reset', [cert.id])}>
                        重新获取
                      </Button>
                      <Button variant="ghost" size="sm" loading={saving} onClick={() => void action('ignore', [cert.id])}>
                        忽略
                      </Button>
                    </div>
                  </Table.Cell>
                </Table.Row>
              ))}
            </Table.Body>
        </Table>
      )}
    </div>
  )
}
