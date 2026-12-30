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
import { CondsEditor, type RequestCondsConfig } from '@/components/CondsEditor'
import { parseObject } from '@/components/ConfigForm'
import {
  ConfirmDialog,
  ErrorBanner,
  FormDialog,
  IconActionButton,
  LoadingState,
  SuccessBanner,
} from '@/components/common'

type JsonObject = Record<string, unknown>

interface RewriteForm {
  index: number
  id: number
  pattern: string
  replace: string
  mode: string
  redirectStatus: string
  proxyHost: string
  withQuery: boolean
  isBreak: boolean
  isOn: boolean
  conds: RequestCondsConfig
}

interface RedirectForm {
  index: number
  type: string
  status: string
  isOn: boolean
  mode: string
  beforeURL: string
  afterURL: string
  keepRequestURI: boolean
  keepArgs: boolean
  domainsAll: boolean
  domainsBeforeText: string
  domainBeforeIgnorePorts: boolean
  domainAfter: string
  domainAfterScheme: string
  portsAll: boolean
  portsBeforeText: string
  portAfter: string
  portAfterScheme: string
  onlyDomainsText: string
  exceptDomainsText: string
  conds: RequestCondsConfig
}

const EMPTY_REWRITE: RewriteForm = {
  index: -1,
  id: 0,
  pattern: '',
  replace: '',
  mode: 'proxy',
  redirectStatus: '307',
  proxyHost: '',
  withQuery: true,
  isBreak: false,
  isOn: true,
  conds: {},
}

const EMPTY_REDIRECT: RedirectForm = {
  index: -1,
  type: 'url',
  status: '0',
  isOn: true,
  mode: 'equal',
  beforeURL: '',
  afterURL: '',
  keepRequestURI: false,
  keepArgs: false,
  domainsAll: false,
  domainsBeforeText: '',
  domainBeforeIgnorePorts: false,
  domainAfter: '',
  domainAfterScheme: '',
  portsAll: false,
  portsBeforeText: '',
  portAfter: '80',
  portAfterScheme: '',
  onlyDomainsText: '',
  exceptDomainsText: '',
  conds: {},
}

function textList(text: string): string[] {
  return text
    .split(/[\n,]+/)
    .map((s) => s.trim())
    .filter(Boolean)
}

export function RewriteSection({ baseUrl }: { baseUrl: string }) {
  const [rules, setRules] = useState<JsonObject[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [dialogOpen, setDialogOpen] = useState(false)
  const [form, setForm] = useState<RewriteForm>(EMPTY_REWRITE)
  const [deleteIndex, setDeleteIndex] = useState<number | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const data = await api.get<JsonObject>(`${baseUrl}/settings/rewrite`)
      setRules(Array.isArray(data.rewrite) ? (data.rewrite as JsonObject[]) : [])
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载重写规则失败')
    } finally {
      setLoading(false)
    }
  }, [baseUrl])

  useEffect(() => {
    void load()
  }, [load])

  async function saveRules(nextRules: JsonObject[], message: string) {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.put(`${baseUrl}/settings/rewrite`, { value: nextRules })
      setRules(nextRules)
      setNotice(message)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存重写规则失败')
      void load()
    } finally {
      setSaving(false)
    }
  }

  function openCreate() {
    setForm({ ...EMPTY_REWRITE })
    setDialogOpen(true)
  }

  function openEdit(index: number) {
    const rule = rules[index]
    setForm({
      index,
      id: Number(rule.id) || 0,
      pattern: String(rule.pattern || ''),
      replace: String(rule.replace || ''),
      mode: String(rule.mode || 'proxy'),
      redirectStatus: String(Number(rule.redirectStatus) || 307),
      proxyHost: String(rule.proxyHost || ''),
      withQuery: rule.withQuery !== false,
      isBreak: Boolean(rule.isBreak),
      isOn: rule.isOn !== false,
      conds: parseObject(rule.conds) as RequestCondsConfig,
    })
    setDialogOpen(true)
  }

  async function saveForm() {
    const rule: JsonObject = {
      ...(form.id > 0 ? { id: form.id } : {}),
      pattern: form.pattern.trim(),
      replace: form.replace.trim(),
      mode: form.mode,
      redirectStatus: Number(form.redirectStatus) || 307,
      proxyHost: form.proxyHost.trim(),
      withQuery: form.withQuery,
      isBreak: form.isBreak,
      isOn: form.isOn,
      conds: form.conds && Object.keys(form.conds).length > 0 ? form.conds : null,
    }
    const nextRules = [...rules]
    if (form.index >= 0) {
      nextRules[form.index] = { ...rules[form.index], ...rule }
    } else {
      nextRules.push(rule)
    }
    await saveRules(nextRules, form.index >= 0 ? '重写规则已更新' : '重写规则已创建')
    setDialogOpen(false)
    void load()
  }

  async function confirmDelete() {
    if (deleteIndex === null) return
    const nextRules = rules.filter((_, index) => index !== deleteIndex)
    setDeleteIndex(null)
    await saveRules(nextRules, '重写规则已删除')
    void load()
  }

  async function move(index: number, delta: number) {
    const target = index + delta
    if (target < 0 || target >= rules.length) return
    const nextRules = [...rules]
    const [item] = nextRules.splice(index, 1)
    nextRules.splice(target, 0, item)
    await saveRules(nextRules, '重写规则顺序已更新')
  }

  if (loading) return <LoadingState />
  return (
    <div className="flex flex-col gap-5">
      <Text variant="heading" size="lg" as="h2">
        重写规则
      </Text>
      {error && <ErrorBanner message={error} onRetry={load} />}
      {notice && <SuccessBanner message={notice} />}
      <div className="flex items-center justify-between border-t border-kumo-line pt-5">
        <Text variant="secondary" size="sm">
          共 {rules.length} 条规则
        </Text>
        <Button variant="secondary" size="sm" icon={PlusIcon} onClick={openCreate}>
          添加重写规则
        </Button>
      </div>
      {rules.length === 0 ? (
        <Text variant="secondary" size="sm">
          尚未配置重写规则
        </Text>
      ) : (
        <Table>
          <Table.Header>
            <Table.Row>
              <Table.Head>匹配规则</Table.Head>
              <Table.Head>目标 URL</Table.Head>
              <Table.Head>模式</Table.Head>
              <Table.Head>状态</Table.Head>
              <Table.Head className="w-36">操作</Table.Head>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {rules.map((rule, index) => (
              <Table.Row key={`${String(rule.id || 'new')}-${index}`}>
                <Table.Cell>
                  <Text size="sm">{String(rule.pattern || '-')}</Text>
                </Table.Cell>
                <Table.Cell>
                  <Text size="sm">{String(rule.replace || '-')}</Text>
                </Table.Cell>
                <Table.Cell>
                  <Badge variant={String(rule.mode) === 'redirect' ? 'beta' : 'secondary'}>
                    {String(rule.mode) === 'redirect'
                      ? `跳转 ${Number(rule.redirectStatus) || 307}`
                      : '代理'}
                  </Badge>
                </Table.Cell>
                <Table.Cell>
                  <Badge variant={rule.isOn === false ? 'secondary' : 'success'}>
                    {rule.isOn === false ? '停用' : '启用'}
                  </Badge>
                </Table.Cell>
                <Table.Cell>
                  <div className="flex items-center gap-1">
                    <Button variant="ghost" size="sm" disabled={saving || index === 0} onClick={() => void move(index, -1)}>
                      上移
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={saving || index === rules.length - 1}
                      onClick={() => void move(index, 1)}
                    >
                      下移
                    </Button>
                    <IconActionButton label="修改重写规则" icon={PencilSimpleIcon} onClick={() => openEdit(index)} />
                    <IconActionButton label="删除重写规则" icon={TrashIcon} onClick={() => setDeleteIndex(index)} />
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
        title={form.index >= 0 ? '修改重写规则' : '添加重写规则'}
        loading={saving}
        size="lg"
        onSubmit={saveForm}
      >
        <Input label="匹配规则（正则） *" value={form.pattern} onChange={(e) => setForm({ ...form, pattern: e.target.value })} />
        <Input label="目标 URL *" value={form.replace} onChange={(e) => setForm({ ...form, replace: e.target.value })} />
        <Select
          label="模式"
          value={form.mode}
          onValueChange={(v) => setForm({ ...form, mode: String(v ?? 'proxy') })}
          items={[
            { value: 'proxy', label: '代理' },
            { value: 'redirect', label: '跳转' },
          ]}
        />
        {form.mode === 'redirect' ? (
          <Select
            label="跳转状态码"
            value={form.redirectStatus}
            onValueChange={(v) => setForm({ ...form, redirectStatus: String(v ?? '307') })}
            items={[
              { value: '301', label: '301' },
              { value: '302', label: '302' },
              { value: '303', label: '303' },
              { value: '307', label: '307' },
              { value: '308', label: '308' },
            ]}
          />
        ) : (
          <Input label="代理 Host" value={form.proxyHost} onChange={(e) => setForm({ ...form, proxyHost: e.target.value })} />
        )}
        <Switch label="保留 QueryString" checked={form.withQuery} onCheckedChange={(v) => setForm({ ...form, withQuery: v })} />
        <Switch label="终止向下解析" checked={form.isBreak} onCheckedChange={(v) => setForm({ ...form, isBreak: v })} />
        <Switch label="启用规则" checked={form.isOn} onCheckedChange={(v) => setForm({ ...form, isOn: v })} />
        <div className="flex flex-col gap-2">
          <Text size="sm">匹配条件</Text>
          <CondsEditor value={form.conds} onChange={(next) => setForm({ ...form, conds: next })} />
        </div>
      </FormDialog>

      <ConfirmDialog
        open={deleteIndex !== null}
        onOpenChange={(open) => !open && setDeleteIndex(null)}
        title="删除重写规则"
        description="确定要删除该重写规则吗？"
        confirmText="删除"
        loading={saving}
        onConfirm={confirmDelete}
      />
    </div>
  )
}

export function RedirectsSection({ baseUrl }: { baseUrl: string }) {
  const [rules, setRules] = useState<JsonObject[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [dialogOpen, setDialogOpen] = useState(false)
  const [form, setForm] = useState<RedirectForm>(EMPTY_REDIRECT)
  const [deleteIndex, setDeleteIndex] = useState<number | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const data = await api.get<JsonObject>(`${baseUrl}/settings/redirects`)
      setRules(Array.isArray(data.redirects) ? (data.redirects as JsonObject[]) : [])
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载URL跳转失败')
    } finally {
      setLoading(false)
    }
  }, [baseUrl])

  useEffect(() => {
    void load()
  }, [load])

  async function saveRules(nextRules: JsonObject[], message: string) {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.put(`${baseUrl}/settings/redirects`, { value: nextRules })
      setRules(nextRules)
      setNotice(message)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存URL跳转失败')
      void load()
    } finally {
      setSaving(false)
    }
  }

  function openCreate() {
    setForm({ ...EMPTY_REDIRECT })
    setDialogOpen(true)
  }

  function openEdit(index: number) {
    const rule = rules[index]
    setForm({
      index,
      type: String(rule.type || 'url'),
      status: String(Number(rule.status) || 0),
      isOn: rule.isOn !== false,
      mode: rule.matchRegexp ? 'matchRegexp' : rule.matchPrefix ? 'matchPrefix' : 'equal',
      beforeURL: String(rule.beforeURL || ''),
      afterURL: String(rule.afterURL || ''),
      keepRequestURI: Boolean(rule.keepRequestURI),
      keepArgs: Boolean(rule.keepArgs),
      domainsAll: Boolean(rule.domainsAll),
      domainsBeforeText: Array.isArray(rule.domainsBefore) ? (rule.domainsBefore as string[]).join('\n') : '',
      domainBeforeIgnorePorts: Boolean(rule.domainBeforeIgnorePorts),
      domainAfter: String(rule.domainAfter || ''),
      domainAfterScheme: String(rule.domainAfterScheme || ''),
      portsAll: Boolean(rule.portsAll),
      portsBeforeText: Array.isArray(rule.portsBefore) ? (rule.portsBefore as string[]).join('\n') : '',
      portAfter: String(Number(rule.portAfter) || 80),
      portAfterScheme: String(rule.portAfterScheme || ''),
      onlyDomainsText: Array.isArray(rule.onlyDomains) ? (rule.onlyDomains as string[]).join('\n') : '',
      exceptDomainsText: Array.isArray(rule.exceptDomains) ? (rule.exceptDomains as string[]).join('\n') : '',
      conds: parseObject(rule.conds) as RequestCondsConfig,
    })
    setDialogOpen(true)
  }

  async function saveForm() {
    const rule: JsonObject = {
      type: form.type,
      status: Number(form.status) || 0,
      isOn: form.isOn,
      mode: form.type === 'url' ? form.mode : '',
      beforeURL: form.type === 'url' ? form.beforeURL.trim() : '',
      afterURL: form.type === 'url' ? form.afterURL.trim() : '',
      matchPrefix: form.type === 'url' && form.mode === 'matchPrefix',
      matchRegexp: form.type === 'url' && form.mode === 'matchRegexp',
      keepRequestURI: form.keepRequestURI,
      keepArgs: form.keepArgs,
      domainsAll: form.domainsAll,
      domainsBefore: textList(form.domainsBeforeText),
      domainBeforeIgnorePorts: form.domainBeforeIgnorePorts,
      domainAfter: form.domainAfter.trim(),
      domainAfterScheme: form.domainAfterScheme,
      portsAll: form.portsAll,
      portsBefore: textList(form.portsBeforeText),
      portAfter: Number(form.portAfter) || 0,
      portAfterScheme: form.portAfterScheme,
      onlyDomains: textList(form.onlyDomainsText),
      exceptDomains: textList(form.exceptDomainsText),
      conds: form.conds && Object.keys(form.conds).length > 0 ? form.conds : null,
    }
    const nextRules = [...rules]
    if (form.index >= 0) {
      nextRules[form.index] = rule
    } else {
      nextRules.push(rule)
    }
    await saveRules(nextRules, form.index >= 0 ? 'URL跳转已更新' : 'URL跳转已创建')
    setDialogOpen(false)
    void load()
  }

  async function confirmDelete() {
    if (deleteIndex === null) return
    const nextRules = rules.filter((_, index) => index !== deleteIndex)
    setDeleteIndex(null)
    await saveRules(nextRules, 'URL跳转已删除')
    void load()
  }

  if (loading) return <LoadingState />
  return (
    <div className="flex flex-col gap-5">
      <Text variant="heading" size="lg" as="h2">
        URL跳转
      </Text>
      {error && <ErrorBanner message={error} onRetry={load} />}
      {notice && <SuccessBanner message={notice} />}
      <div className="flex items-center justify-between border-t border-kumo-line pt-5">
        <Text variant="secondary" size="sm">
          共 {rules.length} 条URL跳转
        </Text>
        <Button variant="secondary" size="sm" icon={PlusIcon} onClick={openCreate}>
          添加URL跳转
        </Button>
      </div>
      {rules.length === 0 ? (
        <Text variant="secondary" size="sm">
          尚未配置URL跳转
        </Text>
      ) : (
        <Table>
          <Table.Header>
            <Table.Row>
              <Table.Head>类型</Table.Head>
              <Table.Head>源 / 目标</Table.Head>
              <Table.Head>状态码</Table.Head>
              <Table.Head>状态</Table.Head>
              <Table.Head className="w-28">操作</Table.Head>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {rules.map((rule, index) => {
              const type = String(rule.type || 'url')
              let summary = ''
              if (type === 'url') summary = `${String(rule.beforeURL || '')} -> ${String(rule.afterURL || '')}`
              else if (type === 'domain')
                summary = `${Array.isArray(rule.domainsBefore) && (rule.domainsBefore as string[]).length > 0 ? (rule.domainsBefore as string[]).join(',') : '全部域名'} -> ${String(rule.domainAfter || '')}`
              else summary = `${Array.isArray(rule.portsBefore) && (rule.portsBefore as string[]).length > 0 ? (rule.portsBefore as string[]).join(',') : '全部端口'} -> ${String(rule.portAfter || '')}`
              return (
                <Table.Row key={index}>
                  <Table.Cell>
                    <Badge variant="secondary">
                      {type === 'url' ? 'URL 跳转' : type === 'domain' ? '域名跳转' : '端口跳转'}
                    </Badge>
                  </Table.Cell>
                  <Table.Cell>
                    <Text size="sm">{summary}</Text>
                  </Table.Cell>
                  <Table.Cell>{Number(rule.status) || 0}</Table.Cell>
                  <Table.Cell>
                    <Badge variant={rule.isOn === false ? 'secondary' : 'success'}>
                      {rule.isOn === false ? '停用' : '启用'}
                    </Badge>
                  </Table.Cell>
                  <Table.Cell>
                    <div className="flex items-center gap-1">
                      <IconActionButton label="修改URL跳转" icon={PencilSimpleIcon} onClick={() => openEdit(index)} />
                      <IconActionButton label="删除URL跳转" icon={TrashIcon} onClick={() => setDeleteIndex(index)} />
                    </div>
                  </Table.Cell>
                </Table.Row>
              )
            })}
          </Table.Body>
        </Table>
      )}

      <FormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        title={form.index >= 0 ? '修改URL跳转' : '添加URL跳转'}
        loading={saving}
        size="lg"
        onSubmit={saveForm}
      >
        <Select
          label="跳转类型"
          value={form.type}
          onValueChange={(v) => setForm({ ...form, type: String(v ?? 'url') })}
          items={[
            { value: 'url', label: 'URL 跳转' },
            { value: 'domain', label: '域名跳转' },
            { value: 'port', label: '端口跳转' },
          ]}
        />
        <Select
          label="跳转状态码"
          value={form.status}
          onValueChange={(v) => setForm({ ...form, status: String(v ?? '0') })}
          items={[
            { value: '0', label: '默认（302）' },
            { value: '301', label: '301' },
            { value: '302', label: '302' },
            { value: '303', label: '303' },
            { value: '307', label: '307' },
            { value: '308', label: '308' },
          ]}
        />
        {form.type === 'url' && (
          <>
            <Input label="跳转前 URL *" value={form.beforeURL} onChange={(e) => setForm({ ...form, beforeURL: e.target.value })} />
            <Select
              label="匹配模式 *"
              value={form.mode}
              onValueChange={(v) => setForm({ ...form, mode: String(v ?? 'equal') })}
              items={[
                { value: 'equal', label: '精准匹配' },
                { value: 'matchPrefix', label: '匹配前缀' },
                { value: 'matchRegexp', label: '正则匹配' },
              ]}
            />
            <Input label="跳转后 URL *" value={form.afterURL} onChange={(e) => setForm({ ...form, afterURL: e.target.value })} />
            <Switch
              label="保留 URL 路径参数"
              checked={form.keepRequestURI}
              onCheckedChange={(v) => setForm({ ...form, keepRequestURI: v })}
            />
            <Switch label="保留请求参数" checked={form.keepArgs} onCheckedChange={(v) => setForm({ ...form, keepArgs: v })} />
          </>
        )}
        {form.type === 'domain' && (
          <>
            <Switch label="所有域名都跳转" checked={form.domainsAll} onCheckedChange={(v) => setForm({ ...form, domainsAll: v })} />
            {!form.domainsAll && (
              <Textarea
                label="跳转前域名（每行一个）"
                rows={3}
                value={form.domainsBeforeText}
                onChange={(e) => setForm({ ...form, domainsBeforeText: e.target.value })}
              />
            )}
            <Switch
              label="忽略跳转前端口"
              checked={form.domainBeforeIgnorePorts}
              onCheckedChange={(v) => setForm({ ...form, domainBeforeIgnorePorts: v })}
            />
            <Input label="跳转后域名 *" value={form.domainAfter} onChange={(e) => setForm({ ...form, domainAfter: e.target.value })} />
            <Select
              label="跳转后协议"
              value={form.domainAfterScheme}
              onValueChange={(v) => setForm({ ...form, domainAfterScheme: String(v ?? '') })}
              items={[
                { value: '', label: '保持' },
                { value: 'https', label: 'HTTPS' },
                { value: 'http', label: 'HTTP' },
              ]}
            />
          </>
        )}
        {form.type === 'port' && (
          <>
            <Switch label="所有端口都跳转" checked={form.portsAll} onCheckedChange={(v) => setForm({ ...form, portsAll: v })} />
            {!form.portsAll && (
              <Textarea
                label="跳转前端口（每行一个或范围，例如 8080-8090）"
                rows={3}
                value={form.portsBeforeText}
                onChange={(e) => setForm({ ...form, portsBeforeText: e.target.value })}
              />
            )}
            <Input label="跳转后端口 *" type="number" value={form.portAfter} onChange={(e) => setForm({ ...form, portAfter: e.target.value })} />
            <Select
              label="跳转后协议"
              value={form.portAfterScheme}
              onValueChange={(v) => setForm({ ...form, portAfterScheme: String(v ?? '') })}
              items={[
                { value: '', label: '保持' },
                { value: 'https', label: 'HTTPS' },
                { value: 'http', label: 'HTTP' },
              ]}
            />
          </>
        )}
        <Textarea
          label="限制域名（每行一个，可选）"
          rows={2}
          value={form.onlyDomainsText}
          onChange={(e) => setForm({ ...form, onlyDomainsText: e.target.value })}
        />
        <Textarea
          label="排除域名（每行一个，可选）"
          rows={2}
          value={form.exceptDomainsText}
          onChange={(e) => setForm({ ...form, exceptDomainsText: e.target.value })}
        />
        <Switch label="启用URL跳转" checked={form.isOn} onCheckedChange={(v) => setForm({ ...form, isOn: v })} />
        <div className="flex flex-col gap-2">
          <Text size="sm">匹配条件</Text>
          <CondsEditor value={form.conds} onChange={(next) => setForm({ ...form, conds: next })} />
        </div>
      </FormDialog>

      <ConfirmDialog
        open={deleteIndex !== null}
        onOpenChange={(open) => !open && setDeleteIndex(null)}
        title="删除URL跳转"
        description="确定要删除该URL跳转吗？"
        confirmText="删除"
        loading={saving}
        onConfirm={confirmDelete}
      />
    </div>
  )
}
