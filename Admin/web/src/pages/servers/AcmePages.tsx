import { Badge } from '@cloudflare/kumo/components/badge'
import { Button } from '@cloudflare/kumo/components/button'
import { Input, Textarea } from '@cloudflare/kumo/components/input'
import { Select } from '@cloudflare/kumo/components/select'
import { Switch } from '@cloudflare/kumo/components/switch'
import { Table } from '@/components/common/Table'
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
  useEffect(() => {
    api.get<{ items: AcmeProvider[] }>('/servers/certs/acme/providers').then((r) => setProviders(r.items)).catch(() => {})
    api.get<PagedResult<AcmeUser>>('/servers/certs/acme/users', { page: 1, size: 200 }).then((r) => setUsers(r.items)).catch(() => {})
    api.get<PagedResult<AcmeAccount>>('/servers/certs/acme/accounts', { page: 1, size: 200 }).then((r) => setAccounts(r.items)).catch(() => {})
    api.get<PagedResult<OptionItem>>('/dns/providers', { page: 1, size: 200 }).then((r) => setDnsProviders(r.items)).catch(() => {})
  }, [])
  return { providers, users, accounts, dnsProviders }
}

export function AcmeTasksPage() {
  const { users, dnsProviders } = useAcmeOptions()
  const [data, setData] = useState<PagedResult<AcmeTask> | null>(null)
  const [type, setType] = useState('')
  const [keyword, setKeyword] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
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
  const [deleteTarget, setDeleteTarget] = useState<AcmeTask | null>(null)

  const load = useCallback(
    (p = page) => {
      setLoading(true)
      setError('')
      api
        .get<PagedResult<AcmeTask>>('/servers/certs/acme/tasks', { page: p, size: pageSize, type, keyword })
        .then(setData)
        .catch((err) => setError(err instanceof ApiError ? err.message : '加载 ACME 任务失败'))
        .finally(() => setLoading(false))
    },
    [page, pageSize, type, keyword],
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
    setDialogOpen(true)
  }
  async function save() {
    setSaving(true)
    setError('')
    try {
      const payload = {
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
    try {
      const res = await api.post<{ isOk: boolean; error: string }>(`/servers/certs/acme/tasks/${id}/run`)
      if (res.isOk) setNotice('ACME 证书申请成功')
      else setError(res.error || 'ACME 证书申请失败')
      load(page)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '运行 ACME 任务失败')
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
                <Table.Head>域名</Table.Head>
                <Table.Head>认证方式</Table.Head>
                <Table.Head>用户</Table.Head>
                <Table.Head>有效期</Table.Head>
                <Table.Head className="w-36">操作</Table.Head>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {data.items.map((task) => (
                <Table.Row key={task.id}>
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
                    <Badge variant="secondary">{task.authType === 'dns' ? 'DNS' : 'HTTP'}</Badge>
                  </Table.Cell>
                  <Table.Cell>{task.acmeUserEmail || '-'}</Table.Cell>
                  <Table.Cell>
                    <Text variant="secondary" size="xs">
                      {task.beginTime || '-'} ~ {task.endTime || '-'}
                    </Text>
                  </Table.Cell>
                  <Table.Cell>
                    <div className="flex items-center gap-1">
                      <IconActionButton label="运行任务" icon={PlayIcon} onClick={() => void runTask(task.id)} />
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
        <Select
          label="ACME 用户 *"
          value={acmeUserId}
          onValueChange={(v) => setAcmeUserId(String(v ?? '0'))}
          items={users.map((u) => ({ value: String(u.id), label: `${u.email} (${u.providerName || u.providerCode})` }))}
        />
        <Select
          label="认证方式"
          value={authType}
          onValueChange={(v) => setAuthType(String(v ?? 'http'))}
          items={[
            { value: 'http', label: 'HTTP 认证' },
            { value: 'dns', label: 'DNS 认证' },
          ]}
        />
        {authType === 'dns' && (
          <>
            <Select
              label="DNS 服务商 *"
              value={dnsProviderId}
              onValueChange={(v) => setDnsProviderId(String(v ?? '0'))}
              items={[{ value: '0', label: '请选择' }, ...dnsProviders.map((p) => ({ value: String(p.id), label: p.name || String(p.id) }))]}
            />
            <Input label="顶级域名 *" value={dnsDomain} onChange={(e) => setDnsDomain(e.target.value)} />
          </>
        )}
        <Textarea
          label="证书域名（每行一个）*"
          rows={5}
          value={domains}
          onChange={(e) => setDomains(e.target.value)}
        />
        <Switch label="自动续期" checked={autoRenew} onCheckedChange={setAutoRenew} />
        {authType === 'http' && <Input label="HTTP 认证 URL（可选）" value={authURL} onChange={(e) => setAuthURL(e.target.value)} />}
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
  const { providers, accounts } = useAcmeOptions()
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
            <Text size="sm">邮箱：{editing.email}</Text>
            <Input label="描述" value={description} onChange={(e) => setDescription(e.target.value)} />
          </>
        ) : (
          <>
            <Input label="邮箱 *" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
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
        <Input label="账号名称 *" value={name} onChange={(e) => setName(e.target.value)} />
        {!editing && (
          <Select
            label="服务商 *"
            value={providerCode}
            onValueChange={(v) => setProviderCode(String(v ?? ''))}
            items={providers.map((p) => ({ value: p.code, label: p.name }))}
          />
        )}
        {(selectedProvider?.requireEAB || editing?.eabKid) && (
          <>
            <Input label="EAB Kid" value={eabKid} onChange={(e) => setEabKid(e.target.value)} />
            <Input label="EAB HMAC Key" type="password" value={eabKey} onChange={(e) => setEabKey(e.target.value)} />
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

  const load = useCallback(
    (p = page) => {
      setLoading(true)
      setError('')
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

  async function action(kind: 'reset' | 'ignore', id: number) {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.post(`/servers/certs/ocsp/${kind}`, { ids: [id] })
      setNotice(kind === 'reset' ? '已触发重新获取 OCSP' : '已忽略该证书 OCSP 错误')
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
          <Button variant="secondary" loading={saving} onClick={resetAll}>
            重置全部
          </Button>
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
                <Table.Head>证书名称</Table.Head>
                <Table.Head>错误信息</Table.Head>
                <Table.Head>有效期</Table.Head>
                <Table.Head className="w-40">操作</Table.Head>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {data.items.map((cert) => (
                <Table.Row key={cert.id}>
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
                      <Button variant="secondary" size="sm" loading={saving} onClick={() => void action('reset', cert.id)}>
                        重新获取
                      </Button>
                      <Button variant="ghost" size="sm" loading={saving} onClick={() => void action('ignore', cert.id)}>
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
