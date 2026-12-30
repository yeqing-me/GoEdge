import { Badge } from '@cloudflare/kumo/components/badge'
import { Button } from '@cloudflare/kumo/components/button'
import { Input, Textarea } from '@cloudflare/kumo/components/input'
import { Select } from '@cloudflare/kumo/components/select'
import { Switch } from '@cloudflare/kumo/components/switch'
import { Table } from '@/components/common/Table'
import { Text } from '@cloudflare/kumo/components/text'
import { Pencil as PencilSimpleIcon, Plus as PlusIcon, Trash2 as TrashIcon } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { ApiError, api } from '@/api/client'
import {
  ConfirmDialog,
  ErrorBanner,
  FormDialog,
  IconActionButton,
  LoadingState,
  SuccessBanner,
} from '@/components/common'

type JsonObject = Record<string, unknown>

interface AuthTypeOption {
  code: string
  name: string
  description?: string
}

interface AuthUser {
  username: string
  password: string
}

interface AuthPolicyForm {
  id: number
  name: string
  type: string
  isOn: boolean
  users: AuthUser[]
  realm: string
  charset: string
  url: string
  method: string
  extsText: string
  domainsText: string
}

interface PageForm {
  id: number
  status: string
  bodyType: string
  url: string
  body: string
  newStatus: string
  exceptText: string
  onlyText: string
}

const EMPTY_AUTH_FORM: AuthPolicyForm = {
  id: 0,
  name: '',
  type: 'basicAuth',
  isOn: true,
  users: [{ username: '', password: '' }],
  realm: '',
  charset: '',
  url: '',
  method: '',
  extsText: '',
  domainsText: '',
}

const EMPTY_PAGE_FORM: PageForm = {
  id: 0,
  status: '',
  bodyType: 'html',
  url: '',
  body: '',
  newStatus: '',
  exceptText: '',
  onlyText: '',
}

const PAGE_BODY_TYPE_OPTIONS = [
  { value: 'html', label: 'HTML' },
  { value: 'url', label: '读取 URL' },
  { value: 'redirectURL', label: '跳转 URL' },
]

function patternsToText(value: unknown): string {
  if (!Array.isArray(value)) return ''
  return value
    .map((item) => {
      if (typeof item === 'string') return `wildcard: ${item}`
      if (item && typeof item === 'object') {
        const obj = item as JsonObject
        return `${String(obj.type || 'wildcard')}: ${String(obj.pattern || '')}`
      }
      return ''
    })
    .filter(Boolean)
    .join('\n')
}

function textToPatterns(text: string): { type: string; pattern: string }[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const idx = line.indexOf(':')
      if (idx > 0) {
        const type = line.slice(0, idx).trim()
        const pattern = line.slice(idx + 1).trim()
        if (['wildcard', 'regexp', 'images', 'audios', 'videos'].includes(type)) {
          return { type, pattern }
        }
      }
      return { type: 'wildcard', pattern: line }
    })
}

function authTypeName(code: string, options: AuthTypeOption[]): string {
  return options.find((item) => item.code === code)?.name || code
}

export function WebAccessSection({
  baseUrl,
  isLocation = false,
}: {
  baseUrl: string
  isLocation?: boolean
}) {
  const [auth, setAuth] = useState<JsonObject>({ isOn: false, isPrior: false, policyRefs: [] })
  const [typeOptions, setTypeOptions] = useState<AuthTypeOption[]>([
    { code: 'basicAuth', name: '基本认证' },
    { code: 'subRequest', name: '子请求' },
  ])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [dialogOpen, setDialogOpen] = useState(false)
  const [form, setForm] = useState<AuthPolicyForm>(EMPTY_AUTH_FORM)
  const [deletePolicyId, setDeletePolicyId] = useState<number | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const data = await api.get<JsonObject>(`${baseUrl}/settings/access`)
      const raw = data.access && typeof data.access === 'object' ? (data.access as JsonObject) : {}
      setAuth({
        isPrior: Boolean(raw.isPrior),
        isOn: Boolean(raw.isOn),
        policyRefs: Array.isArray(raw.policyRefs) ? raw.policyRefs : [],
      })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载访问认证设置失败')
    } finally {
      setLoading(false)
    }
  }, [baseUrl])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    api
      .get<{ items?: AuthTypeOption[]; types?: AuthTypeOption[] }>('/servers/auth-policy-options')
      .then((res) => {
        const items = res.items ?? res.types ?? []
        if (items.length > 0) setTypeOptions(items)
      })
      .catch(() => {})
  }, [])

  const policyRefs = Array.isArray(auth.policyRefs) ? (auth.policyRefs as JsonObject[]) : []

  async function saveConfig() {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.put(`${baseUrl}/settings/access`, { value: auth })
      setNotice('保存成功')
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }

  function openCreate() {
    setForm({ ...EMPTY_AUTH_FORM, users: [{ username: '', password: '' }] })
    setDialogOpen(true)
  }

  function openEdit(ref: JsonObject) {
    const policy = (ref.authPolicy && typeof ref.authPolicy === 'object' ? ref.authPolicy : {}) as JsonObject
    const params = (policy.params && typeof policy.params === 'object' ? policy.params : {}) as JsonObject
    const users = Array.isArray(params.users)
      ? (params.users as JsonObject[]).map((u) => ({
          username: String(u.username ?? ''),
          password: String(u.password ?? ''),
        }))
      : []
    setForm({
      id: Number(policy.id ?? ref.authPolicyId ?? 0),
      name: String(policy.name ?? ''),
      type: String(policy.type ?? 'basicAuth'),
      isOn: ref.isOn !== false && policy.isOn !== false,
      users: users.length > 0 ? users : [{ username: '', password: '' }],
      realm: String(params.realm ?? ''),
      charset: String(params.charset ?? ''),
      url: String(params.url ?? ''),
      method: String(params.method ?? ''),
      extsText: Array.isArray(params.exts) ? (params.exts as string[]).join('\n') : '',
      domainsText: Array.isArray(params.domains) ? (params.domains as string[]).join('\n') : '',
    })
    setDialogOpen(true)
  }

  async function savePolicy() {
    setSaving(true)
    setError('')
    setNotice('')
    const params: JsonObject = {
      exts: form.extsText.split(/[\s,]+/).map((v) => v.trim()).filter(Boolean),
      domains: form.domainsText.split(/[\s,]+/).map((v) => v.trim()).filter(Boolean),
    }
    if (form.type === 'basicAuth') {
      params.users = form.users
        .filter((u) => u.username.trim() !== '')
        .map((u) => ({
          username: u.username.trim(),
          password: u.password,
        }))
      params.realm = form.realm.trim()
      params.charset = form.charset.trim()
    } else {
      params.url = form.url.trim()
      params.method = form.method.trim()
    }
    const payload = {
      name: form.name.trim(),
      type: form.type,
      isOn: form.isOn,
      params,
    }
    try {
      if (form.id > 0) {
        await api.put(`${baseUrl}/settings/access/policies/${form.id}`, payload)
        setNotice('鉴权策略已更新')
      } else {
        await api.post(`${baseUrl}/settings/access/policies`, payload)
        setNotice('鉴权策略已创建')
      }
      setDialogOpen(false)
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存鉴权策略失败')
    } finally {
      setSaving(false)
    }
  }

  async function deletePolicy() {
    if (deletePolicyId === null) return
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.delete(`${baseUrl}/settings/access/policies/${deletePolicyId}`)
      setDeletePolicyId(null)
      setNotice('鉴权策略已移除')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '删除鉴权策略失败')
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <LoadingState />

  return (
    <div className="flex flex-col gap-5">
      <Text variant="heading" size="lg" as="h2">
        访问认证
      </Text>
      {error && <ErrorBanner message={error} onRetry={load} />}
      {notice && <SuccessBanner message={notice} />}
      <div className="flex max-w-xl flex-col gap-4 border-t border-kumo-line pt-5">
        {isLocation && (
          <div className="flex flex-col gap-1">
            <Switch
              label="优先使用当前路由规则配置"
              checked={Boolean(auth.isPrior)}
              onCheckedChange={(v) => setAuth({ ...auth, isPrior: v })}
            />
            <Text variant="secondary" size="xs">打开后可以覆盖父级或子级配置。</Text>
          </div>
        )}
        <Switch
          label="启用访问认证"
          checked={Boolean(auth.isOn)}
          onCheckedChange={(v) => setAuth({ ...auth, isOn: v })}
        />
        <div>
          <Button variant="primary" loading={saving} onClick={() => void saveConfig()}>
            保存开关
          </Button>
        </div>
      </div>

      <section className="flex flex-col gap-3 border-t border-kumo-line pt-5">
        <div className="flex items-center justify-between">
          <Text variant="heading" as="h3">
            鉴权方式
          </Text>
          <Button variant="secondary" size="sm" icon={PlusIcon} onClick={openCreate}>
            添加鉴权方式
          </Button>
        </div>
        {policyRefs.length === 0 ? (
          <Text variant="secondary" size="sm">
            尚未配置鉴权方式
          </Text>
        ) : (
          <Table>
            <Table.Header>
              <Table.Row>
                <Table.Head>名称</Table.Head>
                <Table.Head>鉴权方法</Table.Head>
                <Table.Head>参数</Table.Head>
                <Table.Head>状态</Table.Head>
                <Table.Head className="w-24">操作</Table.Head>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {policyRefs.map((ref, index) => {
                const policy = (ref.authPolicy && typeof ref.authPolicy === 'object' ? ref.authPolicy : {}) as JsonObject
                const params = (policy.params && typeof policy.params === 'object' ? policy.params : {}) as JsonObject
                const type = String(policy.type ?? '')
                const id = Number(policy.id ?? ref.authPolicyId ?? 0)
                let summary = ''
                if (type === 'basicAuth') {
                  const users = Array.isArray(params.users) ? params.users : []
                  summary = `${users.length} 个用户${params.realm ? ` / Realm: ${String(params.realm)}` : ''}`
                } else if (type === 'subRequest') {
                  summary = `${params.method ? `[${String(params.method)}] ` : ''}${String(params.url ?? '')}`
                }
                const exts = Array.isArray(params.exts) ? (params.exts as string[]) : []
                const domains = Array.isArray(params.domains) ? (params.domains as string[]) : []
                return (
                  <Table.Row key={id || index}>
                    <Table.Cell>{String(policy.name || '-')}</Table.Cell>
                    <Table.Cell>{authTypeName(type, typeOptions)}</Table.Cell>
                    <Table.Cell>
                      <div className="flex flex-col gap-1">
                        <Text size="sm">{summary || '-'}</Text>
                        {(exts.length > 0 || domains.length > 0) && (
                          <div className="flex flex-wrap gap-1">
                            {exts.map((ext) => (
                              <Badge key={`ext-${ext}`} variant="secondary">
                                扩展名 {ext}
                              </Badge>
                            ))}
                            {domains.map((domain) => (
                              <Badge key={`domain-${domain}`} variant="secondary">
                                域名 {domain}
                              </Badge>
                            ))}
                          </div>
                        )}
                      </div>
                    </Table.Cell>
                    <Table.Cell>
                      <Badge variant={ref.isOn !== false && policy.isOn !== false ? 'success' : 'secondary'}>
                        {ref.isOn !== false && policy.isOn !== false ? '启用' : '停用'}
                      </Badge>
                    </Table.Cell>
                    <Table.Cell>
                      <div className="flex items-center gap-1">
                        <IconActionButton label="修改鉴权方式" icon={PencilSimpleIcon} onClick={() => openEdit(ref)} />
                        <IconActionButton
                          label="删除鉴权方式"
                          icon={TrashIcon}
                          onClick={() => setDeletePolicyId(id || null)}
                        />
                      </div>
                    </Table.Cell>
                  </Table.Row>
                )
              })}
            </Table.Body>
          </Table>
        )}
      </section>

      <FormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        title={form.id > 0 ? '修改鉴权方式' : '创建鉴权方式'}
        loading={saving}
        onSubmit={savePolicy}
      >
        <Input label="名称 *" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        <div className="flex flex-col gap-1">
          <Select
            label="鉴权类型 *"
            value={form.type}
            onValueChange={(v) => setForm({ ...form, type: String(v ?? 'basicAuth') })}
            items={typeOptions.map((item) => ({ value: item.code, label: item.name }))}
          />
          <Text variant="secondary" size="xs">
            {typeOptions.find((item) => item.code === form.type)?.description ||
              (form.type === 'basicAuth'
                ? 'BasicAuth，最简单的HTTP请求认证方式，通过传递 Authorization: Basic xxx Header认证。'
                : '通过自定义的URL子请求来认证请求。')}
          </Text>
        </div>
        {form.type === 'basicAuth' ? (
          <>
            <div className="flex flex-col gap-2">
              <Text size="sm">用户 *</Text>
              {form.users.map((user, index) => (
                <div key={index} className="flex items-end gap-2">
                  <Input
                    label="用户名"
                    className="flex-1"
                    value={user.username}
                    onChange={(e) => {
                      const users = [...form.users]
                      users[index] = { ...user, username: e.target.value }
                      setForm({ ...form, users })
                    }}
                  />
                  <Input
                    label="密码"
                    className="flex-1"
                    value={user.password}
                    onChange={(e) => {
                      const users = [...form.users]
                      users[index] = { ...user, password: e.target.value }
                      setForm({ ...form, users })
                    }}
                  />
                  <Button
                    variant="ghost"
                    size="sm"
                    icon={TrashIcon}
                    disabled={form.users.length <= 1}
                    onClick={() => setForm({ ...form, users: form.users.filter((_, i) => i !== index) })}
                  />
                </div>
              ))}
              <div>
                <Button
                  variant="secondary"
                  size="sm"
                  icon={PlusIcon}
                  onClick={() => setForm({ ...form, users: [...form.users, { username: '', password: '' }] })}
                >
                  添加用户
                </Button>
              </div>
            </div>
            <Input label="认证领域名 (Realm)" value={form.realm} onChange={(e) => setForm({ ...form, realm: e.target.value })} />
            <div className="flex flex-col gap-1">
              <Input label="字符集" value={form.charset} onChange={(e) => setForm({ ...form, charset: e.target.value })} />
              <Text variant="secondary" size="xs">类似于UTF-8。</Text>
            </div>
          </>
        ) : (
          <>
            <div className="flex flex-col gap-1">
              <Input label="子请求 URL *" value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} />
              <Text variant="secondary" size="xs">可以是一个完整的URL，也可以是一个路径。</Text>
            </div>
            <Select
              label="请求方法"
              value={form.method}
              onValueChange={(v) => setForm({ ...form, method: String(v ?? '') })}
              items={[
                { value: '', label: '同当前请求一致' },
                { value: 'GET', label: 'GET' },
                { value: 'POST', label: 'POST' },
                { value: 'PUT', label: 'PUT' },
                { value: 'HEAD', label: 'HEAD' },
              ]}
            />
          </>
        )}
        <div className="flex flex-col gap-1">
          <Textarea
            label="限定文件扩展名（每行一个，例如 .png）"
            rows={3}
            value={form.extsText}
            onChange={(e) => setForm({ ...form, extsText: e.target.value })}
          />
          <Text variant="secondary" size="xs">如果不为空，则表示只有这些扩展名的文件才需要鉴权；扩展名需要包含点符号（.），比如.png。</Text>
        </div>
        <div className="flex flex-col gap-1">
          <Textarea
            label="限定域名（每行一个）"
            rows={3}
            value={form.domainsText}
            onChange={(e) => setForm({ ...form, domainsText: e.target.value })}
          />
          <Text variant="secondary" size="xs">如果不为空，则表示只有这些域名的文件才需要鉴权。</Text>
        </div>
        {form.id > 0 && (
          <Switch label="启用当前鉴权" checked={form.isOn} onCheckedChange={(v) => setForm({ ...form, isOn: v })} />
        )}
      </FormDialog>

      <ConfirmDialog
        open={deletePolicyId !== null}
        onOpenChange={(open) => !open && setDeletePolicyId(null)}
        title="删除鉴权方式"
        description="确定要移除该鉴权方式吗？"
        confirmText="删除"
        loading={saving}
        onConfirm={deletePolicy}
      />
    </div>
  )
}

export function WebPagesSection({
  baseUrl,
  isLocation = false,
}: {
  baseUrl: string
  isLocation?: boolean
}) {
  const [pages, setPages] = useState<JsonObject[]>([])
  const [enableGlobalPages, setEnableGlobalPages] = useState(false)
  const [shutdown, setShutdown] = useState<JsonObject>({
    isPrior: false,
    isOn: false,
    bodyType: 'html',
    url: '',
    body: '',
    status: 0,
  })
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [dialogOpen, setDialogOpen] = useState(false)
  const [form, setForm] = useState<PageForm>(EMPTY_PAGE_FORM)
  const [deletePageId, setDeletePageId] = useState<number | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const data = await api.get<JsonObject>(`${baseUrl}/settings/pages`)
      setPages(Array.isArray(data.pages) ? (data.pages as JsonObject[]) : [])
      setEnableGlobalPages(Boolean(data.enableGlobalPages))
      const rawShutdown = data.shutdown && typeof data.shutdown === 'object' ? (data.shutdown as JsonObject) : {}
      setShutdown({
        isPrior: Boolean(rawShutdown.isPrior),
        isOn: Boolean(rawShutdown.isOn),
        bodyType: String(rawShutdown.bodyType || 'html'),
        url: String(rawShutdown.url || ''),
        body: String(rawShutdown.body || ''),
        status: Number(rawShutdown.status) || 0,
      })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载页面设置失败')
    } finally {
      setLoading(false)
    }
  }, [baseUrl])

  useEffect(() => {
    void load()
  }, [load])

  async function saveConfig() {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.put(`${baseUrl}/settings/pages`, { enableGlobalPages, shutdown })
      setNotice('保存成功')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }

  function openCreate() {
    setForm(EMPTY_PAGE_FORM)
    setDialogOpen(true)
  }

  function openEdit(page: JsonObject) {
    const statusValue = Array.isArray(page.status) ? (page.status as string[]).join(',') : String(page.status ?? '')
    setForm({
      id: Number(page.id) || 0,
      status: statusValue,
      bodyType: String(page.bodyType || 'html'),
      url: String(page.url || ''),
      body: String(page.body || ''),
      newStatus: Number(page.newStatus) > 0 ? String(page.newStatus) : '',
      exceptText: patternsToText(page.exceptURLPatterns),
      onlyText: patternsToText(page.onlyURLPatterns),
    })
    setDialogOpen(true)
  }

  async function savePage() {
    setSaving(true)
    setError('')
    setNotice('')
    const payload = {
      status: form.status.trim(),
      bodyType: form.bodyType,
      url: form.url.trim(),
      body: form.body,
      newStatus: Number(form.newStatus) || 0,
      exceptURLPatterns: textToPatterns(form.exceptText),
      onlyURLPatterns: textToPatterns(form.onlyText),
    }
    try {
      if (form.id > 0) {
        await api.put(`${baseUrl}/settings/pages/items/${form.id}`, payload)
        setNotice('自定义页面已更新')
      } else {
        await api.post(`${baseUrl}/settings/pages/items`, payload)
        setNotice('自定义页面已创建')
      }
      setDialogOpen(false)
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存自定义页面失败')
    } finally {
      setSaving(false)
    }
  }

  async function deletePage() {
    if (deletePageId === null) return
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.delete(`${baseUrl}/settings/pages/items/${deletePageId}`)
      setDeletePageId(null)
      setNotice('自定义页面已删除')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '删除自定义页面失败')
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <LoadingState />

  return (
    <div className="flex flex-col gap-5">
      <Text variant="heading" size="lg" as="h2">
        页面
      </Text>
      {error && <ErrorBanner message={error} onRetry={load} />}
      {notice && <SuccessBanner message={notice} />}

      <section className="flex flex-col gap-3 border-t border-kumo-line pt-5">
        <div className="flex items-center justify-between">
          <Text variant="heading" as="h3">
            自定义页面
          </Text>
          <Button variant="secondary" size="sm" icon={PlusIcon} onClick={openCreate}>
            添加自定义页面
          </Button>
        </div>
        <Text variant="secondary" size="xs">根据响应状态码返回一些自定义页面，比如404，500等错误页面。</Text>
        {pages.length === 0 ? (
          <Text variant="secondary" size="sm">
            尚未配置自定义页面
          </Text>
        ) : (
          <Table>
            <Table.Header>
              <Table.Row>
                <Table.Head>响应状态码</Table.Head>
                <Table.Head>页面类型</Table.Head>
                <Table.Head>新状态码</Table.Head>
                <Table.Head>例外 URL</Table.Head>
                <Table.Head>限制 URL</Table.Head>
                <Table.Head className="w-24">操作</Table.Head>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {pages.map((page) => {
                const id = Number(page.id) || 0
                const statusList = Array.isArray(page.status) ? (page.status as string[]) : []
                const except = Array.isArray(page.exceptURLPatterns) ? (page.exceptURLPatterns as JsonObject[]) : []
                const only = Array.isArray(page.onlyURLPatterns) ? (page.onlyURLPatterns as JsonObject[]) : []
                return (
                  <Table.Row key={id}>
                    <Table.Cell>{statusList.join(', ') || '-'}</Table.Cell>
                    <Table.Cell>
                      {String(page.bodyType || 'html') === 'html'
                        ? 'HTML'
                        : String(page.bodyType) === 'url'
                          ? `读取 URL: ${String(page.url || '')}`
                          : `跳转 URL: ${String(page.url || '')}`}
                    </Table.Cell>
                    <Table.Cell>{Number(page.newStatus) > 0 ? Number(page.newStatus) : '-'}</Table.Cell>
                    <Table.Cell>
                      <Text variant="secondary" size="xs">
                        {except.map((p) => `${String(p.type || 'wildcard')}:${String(p.pattern || '')}`).join('; ') || '-'}
                      </Text>
                    </Table.Cell>
                    <Table.Cell>
                      <Text variant="secondary" size="xs">
                        {only.map((p) => `${String(p.type || 'wildcard')}:${String(p.pattern || '')}`).join('; ') || '-'}
                      </Text>
                    </Table.Cell>
                    <Table.Cell>
                      <div className="flex items-center gap-1">
                        <IconActionButton label="修改自定义页面" icon={PencilSimpleIcon} onClick={() => openEdit(page)} />
                        <IconActionButton label="删除自定义页面" icon={TrashIcon} onClick={() => setDeletePageId(id || null)} />
                      </div>
                    </Table.Cell>
                  </Table.Row>
                )
              })}
            </Table.Body>
          </Table>
        )}
      </section>

      <section className="flex max-w-xl flex-col gap-4 border-t border-kumo-line pt-5">
        <Text variant="heading" as="h3">
          临时关闭网站与全局页面
        </Text>
        <Text variant="secondary" size="xs">开启临时关闭页面时，所有请求都会直接显示此页面。可用于临时升级网站或者禁止用户访问某个网页。</Text>
        <div className="flex flex-col gap-1">
          <Switch
            label="启用系统全局页面"
            checked={enableGlobalPages}
            onCheckedChange={setEnableGlobalPages}
          />
          <Text variant="secondary" size="xs">选中后，表示如果当前网站没有自定义页面，则尝试使用系统对应的自定义页面。</Text>
        </div>
        {isLocation && (
          <div className="flex flex-col gap-1">
            <Switch
              label="优先使用当前路由规则配置"
              checked={Boolean(shutdown.isPrior)}
              onCheckedChange={(v) => setShutdown({ ...shutdown, isPrior: v })}
            />
            <Text variant="secondary" size="xs">打开后可以覆盖父级或子级配置。</Text>
          </div>
        )}
        <div className="flex flex-col gap-1">
          <Switch
            label="临时关闭网站"
            checked={Boolean(shutdown.isOn)}
            onCheckedChange={(v) => setShutdown({ ...shutdown, isOn: v })}
          />
          <Text variant="secondary" size="xs">选中后，表示临时关闭当前网站，并显示自定义内容。</Text>
        </div>
        <Select
          label="页面类型"
          value={String(shutdown.bodyType || 'html')}
          onValueChange={(v) => setShutdown({ ...shutdown, bodyType: String(v ?? 'html') })}
          items={PAGE_BODY_TYPE_OPTIONS}
        />
        {String(shutdown.bodyType) === 'html' ? (
          <div className="flex flex-col gap-1">
            <Textarea
              label="页面 HTML"
              rows={5}
              value={String(shutdown.body || '')}
              onChange={(e) => setShutdown({ ...shutdown, body: e.target.value })}
            />
            <Text variant="secondary" size="xs">填写页面的HTML内容，支持请求变量。</Text>
          </div>
        ) : (
          <div className="flex flex-col gap-1">
            <Input
              label={String(shutdown.bodyType) === 'url' ? '读取 URL' : '跳转 URL'}
              value={String(shutdown.url || '')}
              onChange={(e) => setShutdown({ ...shutdown, url: e.target.value })}
            />
            <Text variant="secondary" size="xs">
              {String(shutdown.bodyType) === 'url' ? '将从此URL中读取内容。' : '将会跳转到此URL。'}
            </Text>
          </div>
        )}
        <Input
          label="关闭状态码"
          type="number"
          value={Number(shutdown.status) > 0 ? String(shutdown.status) : ''}
          onChange={(e) => setShutdown({ ...shutdown, status: Number(e.target.value) || 0 })}
        />
        <div>
          <Button variant="primary" loading={saving} onClick={() => void saveConfig()}>
            保存
          </Button>
        </div>
      </section>

      <FormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        title={form.id > 0 ? '修改自定义页面' : '添加自定义页面'}
        loading={saving}
        onSubmit={savePage}
      >
        <div className="flex flex-col gap-1">
          <Input label="响应状态码 *" placeholder="例如 404 或 50x" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} />
          <Text variant="secondary" size="xs">匹配的响应状态码，比如404，或者50x。</Text>
        </div>
        <Select
          label="内容类型 *"
          value={form.bodyType}
          onValueChange={(v) => setForm({ ...form, bodyType: String(v ?? 'html') })}
          items={PAGE_BODY_TYPE_OPTIONS}
        />
        {form.bodyType === 'html' ? (
          <div className="flex flex-col gap-1">
            <Textarea label="显示页面 HTML *" rows={8} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} />
            <Text variant="secondary" size="xs">填写页面的HTML内容，支持请求变量。</Text>
          </div>
        ) : (
          <div className="flex flex-col gap-1">
            <Input
              label={form.bodyType === 'url' ? '显示页面 URL *' : '跳转到 URL *'}
              value={form.url}
              onChange={(e) => setForm({ ...form, url: e.target.value })}
            />
            <Text variant="secondary" size="xs">
              {form.bodyType === 'url' ? '将从此URL中读取内容。' : '将会跳转到此URL，支持使用变量。'}
            </Text>
          </div>
        )}
        <div className="flex flex-col gap-1">
          <Input label="新状态码（可选）" type="number" value={form.newStatus} onChange={(e) => setForm({ ...form, newStatus: e.target.value })} />
          <Text variant="secondary" size="xs">可以用来修改响应的状态码，不填表示不改变原有状态码。</Text>
        </div>
        <div className="flex flex-col gap-1">
          <Textarea
            label="例外 URL（每行一个，可写 wildcard: /path/* 或 regexp: ^/api）"
            rows={3}
            value={form.exceptText}
            onChange={(e) => setForm({ ...form, exceptText: e.target.value })}
          />
          <Text variant="secondary" size="xs">对这些URL将不做任何限制。</Text>
        </div>
        <div className="flex flex-col gap-1">
          <Textarea
            label="限制 URL（每行一个，可写 wildcard: /path/* 或 regexp: ^/api）"
            rows={3}
            value={form.onlyText}
            onChange={(e) => setForm({ ...form, onlyText: e.target.value })}
          />
          <Text variant="secondary" size="xs">只对这些URL做限制。</Text>
        </div>
      </FormDialog>

      <ConfirmDialog
        open={deletePageId !== null}
        onOpenChange={(open) => !open && setDeletePageId(null)}
        title="删除自定义页面"
        description="确定要删除此自定义页面吗？"
        confirmText="删除"
        loading={saving}
        onConfirm={deletePage}
      />
    </div>
  )
}
