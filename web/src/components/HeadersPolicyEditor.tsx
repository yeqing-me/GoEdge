import { Badge } from '@cloudflare/kumo/components/badge'
import { Button } from '@cloudflare/kumo/components/button'
import { Input, Textarea } from '@cloudflare/kumo/components/input'
import { Switch } from '@cloudflare/kumo/components/switch'
import { Table } from '@/components/common/Table'
import { Text } from '@cloudflare/kumo/components/text'
import { Pencil as PencilIcon, Plus as PlusIcon, Trash2 as TrashIcon } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { ApiError, api } from '@/api/client'
import { ConfigForm, parseObject } from '@/components/ConfigForm'
import {
  ConfirmDialog,
  ErrorBanner,
  FormDialog,
  IconActionButton,
  LoadingState,
  SuccessBanner,
} from '@/components/common'

type JsonObject = Record<string, unknown>

interface HeaderEntry {
  ref?: JsonObject
  config?: JsonObject
}

interface HeaderPolicySide {
  ref?: JsonObject
  policy?: JsonObject
  headers?: HeaderEntry[]
}

interface HeaderForm {
  name: string
  value: string
  statusText: string
  methodsText: string
  domainsText: string
  shouldAppend: boolean
  shouldReplace: boolean
  disableRedirect: boolean
  replaceValuesText: string
}

const EMPTY_FORM: HeaderForm = {
  name: '',
  value: '',
  statusText: '',
  methodsText: '',
  domainsText: '',
  shouldAppend: false,
  shouldReplace: false,
  disableRedirect: false,
  replaceValuesText: '[]',
}

function parseList(value: string) {
  return value
    .split(/[\s,]+/)
    .map((item) => item.trim())
    .filter(Boolean)
}

export function HeadersPolicyEditor({ baseUrl }: { baseUrl: string }) {
  const settingsUrl = `${baseUrl}/settings/headers`
  const headersUrl = `${baseUrl}/headers`
  const [payload, setPayload] = useState<{ request?: HeaderPolicySide; response?: HeaderPolicySide }>({})
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [dialogKind, setDialogKind] = useState<'request' | 'response' | null>(null)
  const [editingHeaderId, setEditingHeaderId] = useState<number | null>(null)
  const [form, setForm] = useState<HeaderForm>(EMPTY_FORM)
  const [deleteRuleKind, setDeleteRuleKind] = useState<'request' | 'response'>('request')
  const [deleteRuleName, setDeleteRuleName] = useState('')
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false)
  const [nonStandardInput, setNonStandardInput] = useState<Record<'request' | 'response', string>>({ request: '', response: '' })

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const data = await api.get<{ request?: HeaderPolicySide; response?: HeaderPolicySide }>(settingsUrl)
      setPayload(data)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载 HTTP Headers 失败')
    } finally {
      setLoading(false)
    }
  }, [settingsUrl])

  useEffect(() => {
    void load()
  }, [load])

  async function saveRefs(kind: 'request' | 'response', nextRef: JsonObject) {
    const current = payload[kind] ?? {}
    const nextPayload = { ...payload, [kind]: { ...current, ref: nextRef } }
    setSaving(true)
    setError('')
    try {
      await api.put(settingsUrl, nextPayload)
      setNotice('Header 启用状态已保存')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }

  function openCreate(kind: 'request' | 'response') {
    setDialogKind(kind)
    setEditingHeaderId(null)
    setForm(EMPTY_FORM)
  }

  function openEdit(kind: 'request' | 'response', entry: HeaderEntry) {
    const config = parseObject(entry.config)
    setDialogKind(kind)
    setEditingHeaderId(Number(entry.ref?.headerId ?? config.id ?? 0))
    const status = parseObject(config.status)
    const codes = Array.isArray(status.codes) ? (status.codes as unknown[]).map(String) : []
    setForm({
      name: String(config.name ?? ''),
      value: String(config.value ?? ''),
      statusText: status.always ? '*' : codes.join(', '),
      methodsText: Array.isArray(config.methods) ? (config.methods as string[]).join(', ') : '',
      domainsText: Array.isArray(config.domains) ? (config.domains as string[]).join('\n') : '',
      shouldAppend: Boolean(config.shouldAppend),
      shouldReplace: Boolean(config.shouldReplace),
      disableRedirect: Boolean(config.disableRedirect),
      replaceValuesText: JSON.stringify(config.replaceValues ?? [], null, 2),
    })
  }

  async function saveHeader() {
    if (!dialogKind) return
    let replaceValues: unknown = []
    try {
      replaceValues = JSON.parse(form.replaceValuesText || '[]')
    } catch {
      setError('替换值 JSON 格式错误')
      return
    }
    const status = form.statusText.trim() === '*' ? undefined : parseList(form.statusText).map(Number).filter((n) => Number.isFinite(n))
    const body = {
      name: form.name,
      value: form.value,
      status: status ?? [200, 201, 204, 206, 301, 302, 303, 304, 307, 308, 400, 401, 403, 404, 405, 500, 501, 502, 503, 504],
      methods: parseList(form.methodsText),
      domains: form.domainsText
        .split(/[\n,]+/)
        .map((s) => s.trim())
        .filter(Boolean),
      shouldAppend: form.shouldAppend,
      shouldReplace: form.shouldReplace,
      disableRedirect: form.disableRedirect,
      replaceValues,
    }
    setSaving(true)
    setError('')
    try {
      if (editingHeaderId) {
        await api.put(`${headersUrl}/${dialogKind}/set/${editingHeaderId}`, body)
        setNotice('Header 已更新')
      } else {
        await api.post(`${headersUrl}/${dialogKind}/set`, body)
        setNotice('Header 已添加')
      }
      setDialogKind(null)
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存 Header 失败')
    } finally {
      setSaving(false)
    }
  }

  async function deleteSetHeader(kind: 'request' | 'response', headerId: number) {
    try {
      await api.delete(`${headersUrl}/${kind}/set/${headerId}`)
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '删除 Header 失败')
    }
  }

  async function addDeleteHeader() {
    if (!deleteRuleName.trim()) {
      setDeleteConfirmOpen(false)
      return
    }
    setSaving(true)
    setError('')
    try {
      await api.post(`${headersUrl}/${deleteRuleKind}/delete`, { name: deleteRuleName.trim() })
      setDeleteConfirmOpen(false)
      setDeleteRuleName('')
      setNotice('删除 Header 规则已添加')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '操作失败')
    } finally {
      setSaving(false)
    }
  }

  async function removeDeleteHeader(kind: 'request' | 'response', name: string) {
    try {
      await api.delete(`${headersUrl}/${kind}/delete`, { name })
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '操作失败')
    }
  }

  async function saveCors(kind: 'request' | 'response', cors: JsonObject) {
    setSaving(true)
    setError('')
    try {
      await api.put(`${headersUrl}/${kind}/cors`, { cors })
      setNotice('CORS 配置已保存')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }

  async function addNonStandard(kind: 'request' | 'response') {
    const name = nonStandardInput[kind].trim()
    if (!name) return
    const policy = parseObject(payload[kind]?.policy)
    const existing = Array.isArray(policy.nonStandardHeaders) ? (policy.nonStandardHeaders as string[]) : []
    if (existing.includes(name)) return
    setSaving(true)
    try {
      await api.put(`${headersUrl}/${kind}/non-standard`, { headerNames: [...existing, name] })
      setNonStandardInput((prev) => ({ ...prev, [kind]: '' }))
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存非标 Header 失败')
    } finally {
      setSaving(false)
    }
  }

  async function removeNonStandard(kind: 'request' | 'response', name: string) {
    const policy = parseObject(payload[kind]?.policy)
    const existing = Array.isArray(policy.nonStandardHeaders) ? (policy.nonStandardHeaders as string[]) : []
    setSaving(true)
    try {
      await api.put(`${headersUrl}/${kind}/non-standard`, { headerNames: existing.filter((item) => item !== name) })
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存非标 Header 失败')
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <LoadingState />

  const renderSide = (kind: 'request' | 'response', title: string) => {
    const side = payload[kind] ?? {}
    const ref = parseObject(side.ref)
    const headers = side.headers ?? []
    const policy = parseObject(side.policy)
    const deleteHeaders = Array.isArray(policy.deleteHeaders) ? (policy.deleteHeaders as string[]) : []
    const nonStandard = Array.isArray(policy.nonStandardHeaders) ? (policy.nonStandardHeaders as string[]) : []
    return (
      <section className="flex flex-col gap-4 border-t border-kumo-line pt-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Text variant="heading" as="h3">
            {title}
          </Text>
          <Button variant="secondary" size="sm" icon={PlusIcon} onClick={() => openCreate(kind)}>
            添加 Header
          </Button>
        </div>
        <Switch
          label="启用该组 Header 策略"
          checked={Boolean(ref.isOn)}
          onCheckedChange={(v) => void saveRefs(kind, { ...ref, isOn: v })}
        />
        {kind === 'response' && <Text variant="secondary" size="xs">将会覆盖已有的同名报头。</Text>}
        {headers.length === 0 ? (
          <Text variant="secondary" size="sm">
            暂无设置 Header
          </Text>
        ) : (
          <Table>
            <Table.Header>
              <Table.Row>
                <Table.Head>名称</Table.Head>
                <Table.Head>值</Table.Head>
                <Table.Head>条件</Table.Head>
                <Table.Head className="w-20">操作</Table.Head>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {headers.map((h, index) => {
                const id = Number(h.ref?.headerId ?? h.config?.id)
                const config = parseObject(h.config)
                const status = parseObject(config.status)
                const conditions: string[] = []
                if (status.always) conditions.push('全部状态码')
                else if (Array.isArray(status.codes) && status.codes.length > 0) conditions.push(`状态码 ${(status.codes as unknown[]).join(',')}`)
                if (Array.isArray(config.methods) && config.methods.length > 0) conditions.push(`方法 ${(config.methods as string[]).join(',')}`)
                if (Array.isArray(config.domains) && config.domains.length > 0) conditions.push(`域名 ${(config.domains as string[]).join(',')}`)
                if (config.shouldAppend) conditions.push('仅附加')
                if (config.shouldReplace) conditions.push('替换值')
                if (config.disableRedirect) conditions.push('跳转禁用')
                return (
                  <Table.Row key={`${id}-${index}`}>
                    <Table.Cell>{String(config.name ?? '-')}</Table.Cell>
                    <Table.Cell>{String(config.value ?? '')}</Table.Cell>
                    <Table.Cell>
                      <Text variant="secondary" size="xs">
                        {conditions.join(' / ') || '-'}
                      </Text>
                    </Table.Cell>
                    <Table.Cell>
                      <div className="flex gap-1">
                        <IconActionButton label="修改 Header" icon={PencilIcon} onClick={() => openEdit(kind, h)} />
                        <IconActionButton label="删除 Header" icon={TrashIcon} onClick={() => void deleteSetHeader(kind, id)} />
                      </div>
                    </Table.Cell>
                  </Table.Row>
                )
              })}
            </Table.Body>
          </Table>
        )}

        <div className="flex flex-col gap-2">
          <Text size="sm">删除 Header 规则</Text>
          <Text variant="secondary" size="xs">
            {kind === 'request'
              ? '可以通过此功能删除转发到源站的请求报文中不需要的报头。'
              : '可以通过此功能删除响应报文中不需要的报头。'}
          </Text>
          {deleteHeaders.length === 0 ? (
            <Text variant="secondary" size="xs">
              暂无删除规则
            </Text>
          ) : (
            <div className="flex flex-wrap gap-2">
              {deleteHeaders.map((name) => (
                <Badge key={name} variant="secondary">
                  <button type="button" onClick={() => void removeDeleteHeader(kind, name)}>
                    {name} ×
                  </button>
                </Badge>
              ))}
            </div>
          )}
          <div className="flex flex-wrap items-end gap-2">
            <div className="flex flex-col gap-1">
              <Input
                aria-label="要删除的 Header 名称"
                placeholder="Header 名称"
                value={deleteRuleKind === kind ? deleteRuleName : ''}
                onChange={(e) => {
                  setDeleteRuleKind(kind)
                  setDeleteRuleName(e.target.value)
                }}
                className="w-52"
              />
              <Text variant="secondary" size="xs">请注意报头名称的大小写，如无特殊需求，报头名称的格式通常为Xxx或者Xxx-Yyy。</Text>
            </div>
            <Button
              variant="secondary"
              size="sm"
              loading={saving}
              onClick={() => {
                setDeleteRuleKind(kind)
                setDeleteConfirmOpen(true)
              }}
            >
              添加删除规则
            </Button>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <Text size="sm">非标 Header</Text>
          <Text variant="secondary" size="xs">
            {kind === 'request'
              ? '可以通过此功能设置转发到源站的请求报文中非标准的报头，比如hello_world。'
              : '可以通过此功能设置响应报文中非标准的报头，比如hello_world。'}
          </Text>
          {nonStandard.length === 0 ? (
            <Text variant="secondary" size="xs">
              暂无非标 Header
            </Text>
          ) : (
            <div className="flex flex-wrap gap-2">
              {nonStandard.map((name) => (
                <Badge key={name} variant="secondary">
                  <button type="button" onClick={() => void removeNonStandard(kind, name)}>
                    {name} ×
                  </button>
                </Badge>
              ))}
            </div>
          )}
          <div className="flex flex-wrap items-end gap-2">
            <div className="flex flex-col gap-1">
              <Input
                aria-label="非标 Header 名称"
                placeholder="例如 hello_world"
                value={nonStandardInput[kind]}
                onChange={(e) => setNonStandardInput((prev) => ({ ...prev, [kind]: e.target.value }))}
                className="w-52"
              />
              <Text variant="secondary" size="xs">比如hello_world。</Text>
            </div>
            <Button variant="secondary" size="sm" loading={saving} onClick={() => void addNonStandard(kind)}>
              添加非标 Header
            </Button>
          </div>
        </div>

        <details className="border-t border-kumo-line pt-4">
          <summary className="cursor-pointer text-sm text-kumo-subtle">CORS 配置</summary>
          <div className="mt-3 max-w-xl">
            <ConfigForm
              value={parseObject(policy.cors)}
              onChange={(next) => void saveCors(kind, next)}
              fields={[
                { path: 'isOn', label: '启用 CORS', type: 'switch', description: '启用后，自动在响应报头中增加对应的Access-Control-*相关内容。' },
                { path: 'allowOrigin', label: '允许的 Origin' },
                { path: 'allowMethods', label: '允许的方法', type: 'stringList', description: 'Access-Control-Allow-Methods值设置。所访问资源允许使用的方法列表，不设置则表示默认为PUT、GET、POST、DELETE、HEAD、OPTIONS、PATCH。' },
                { path: 'requestHeaders', label: '允许的请求头', type: 'stringList' },
                { path: 'exposeHeaders', label: '暴露的响应头', type: 'stringList', description: 'Access-Control-Expose-Headers值设置。允许服务器暴露的报头，请注意报头的大小写。' },
                { path: 'allowCredentials', label: '允许凭据', type: 'switch' },
                { path: 'maxAge', label: '预检缓存秒数', type: 'number', description: 'Access-Control-Max-Age值设置。预检结果缓存时间，0或者不填表示使用浏览器默认设置。注意每个浏览器有不同的缓存时间上限。' },
                { path: 'requestMethod', label: '请求方法（可指定）', placeholder: 'GET', description: 'Access-Control-Request-Method值设置。实际请求服务器时使用的方法，比如POST。' },
                { path: 'optionsMethodOnly', label: '仅支持 OPTIONS 方法', type: 'switch', description: '选中后，表示当前CORS设置仅在OPTIONS方法请求时有效。' },
              ]}
              jsonRows={5}
            />
          </div>
        </details>
      </section>
    )
  }

  return (
    <div className="flex flex-col gap-5">
      <Text variant="heading" size="lg" as="h2">
        HTTP Headers
      </Text>
      {error && <ErrorBanner message={error} onRetry={load} />}
      {notice && <SuccessBanner message={notice} />}
      {renderSide('request', '请求 Header')}
      {renderSide('response', '响应 Header')}

      <FormDialog
        open={dialogKind !== null}
        onOpenChange={(open) => !open && setDialogKind(null)}
        title={editingHeaderId ? `修改${dialogKind === 'request' ? '请求' : '响应'} Header` : `添加${dialogKind === 'request' ? '请求' : '响应'} Header`}
        size="lg"
        loading={saving}
        onSubmit={saveHeader}
      >
        <div className="flex flex-col gap-1">
          <Input label="名称 *" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <Text variant="secondary" size="xs">请注意报头名称的大小写，如无特殊需求，报头名称的格式通常为Xxx或者Xxx-Yyy。</Text>
        </div>
        <div className="flex flex-col gap-1">
          <Textarea label="值" rows={2} value={form.value} onChange={(e) => setForm({ ...form, value: e.target.value })} />
          <Text variant="secondary" size="xs">可以包含请求变量。</Text>
        </div>
        <div className="flex flex-col gap-1">
          <Input
            label="状态码（逗号分隔，* 表示全部）"
            placeholder="200, 301, 404"
            value={form.statusText}
            onChange={(e) => setForm({ ...form, statusText: e.target.value })}
          />
          <Text variant="secondary" size="xs">不填表示支持所有的状态码。</Text>
        </div>
        <div className="flex flex-col gap-1">
          <Input label="请求方法（逗号分隔，留空全部）" placeholder="GET, POST" value={form.methodsText} onChange={(e) => setForm({ ...form, methodsText: e.target.value })} />
          <Text variant="secondary" size="xs">格式为大写，比如GET、POST等。</Text>
        </div>
        <div className="flex flex-col gap-1">
          <Textarea label="限定域名（每行一个）" rows={2} value={form.domainsText} onChange={(e) => setForm({ ...form, domainsText: e.target.value })} />
          <Text variant="secondary" size="xs">支持普通域名（example.com）、泛域名（*.example.com）、域名后缀（以点号开头，如.example.com）和正则表达式（以波浪号开头，如~.*.example.com）；如果域名后有端口，请加上端口号。</Text>
        </div>
        <div className="flex flex-col gap-1">
          <Switch label="仅附加（不覆盖已有 Header）" checked={form.shouldAppend} onCheckedChange={(v) => setForm({ ...form, shouldAppend: v })} />
          <Text variant="secondary" size="xs">选中后表示如果已经存在同名的报头，则只会附加在原有的报头之后，不会覆盖。</Text>
        </div>
        <div className="flex flex-col gap-1">
          <Switch label="替换已有值" checked={form.shouldReplace} onCheckedChange={(v) => setForm({ ...form, shouldReplace: v })} />
          <Text variant="secondary" size="xs">可以替换原有报头中的内容。</Text>
        </div>
        <div className="flex flex-col gap-1">
          <Switch label="跳转时禁用" checked={form.disableRedirect} onCheckedChange={(v) => setForm({ ...form, disableRedirect: v })} />
          <Text variant="secondary" size="xs">选中后表示在30X跳转时不启用当前报头。</Text>
        </div>
        <Textarea
          label="替换值配置（JSON 数组）"
          rows={4}
          className="font-mono"
          value={form.replaceValuesText}
          onChange={(e) => setForm({ ...form, replaceValuesText: e.target.value })}
        />
      </FormDialog>
      <ConfirmDialog
        open={deleteConfirmOpen}
        onOpenChange={setDeleteConfirmOpen}
        title="添加删除 Header 规则"
        description={`确定要删除 Header「${deleteRuleName}」吗？`}
        confirmText="添加"
        loading={saving}
        onConfirm={addDeleteHeader}
      />
    </div>
  )
}
