import { Button } from '@cloudflare/kumo/components/button'
import { Textarea } from '@cloudflare/kumo/components/input'
import { Select } from '@cloudflare/kumo/components/select'
import { Text } from '@cloudflare/kumo/components/text'
import { useCallback, useEffect, useState } from 'react'
import { ApiError, api } from '@/api/client'
import { ConfigForm, parseObject, type ConfigField } from '@/components/ConfigForm'
import { CondsEditor, type RequestCondsConfig } from '@/components/CondsEditor'
import { ErrorBanner, LoadingState, SuccessBanner } from '@/components/common'
import { useServerSite } from './ServerSiteLayout'

type JsonObject = Record<string, unknown>

const trafficFields: ConfigField[] = [
  { path: 'dailySize.count', label: '日流量限制', type: 'number', description: '0表示不限制。' },
  {
    path: 'dailySize.unit',
    label: '日流量限制单位',
    type: 'select',
    options: [
      { value: 'mb', label: 'MB' },
      { value: 'gb', label: 'GB' },
      { value: 'tb', label: 'TB' },
    ],
  },
  { path: 'monthlySize.count', label: '月流量限制', type: 'number', description: '0表示不限制。' },
  {
    path: 'monthlySize.unit',
    label: '月流量限制单位',
    type: 'select',
    options: [
      { value: 'mb', label: 'MB' },
      { value: 'gb', label: 'GB' },
      { value: 'tb', label: 'TB' },
    ],
  },
  { path: 'totalSize.count', label: '总体限制', type: 'number', description: '0表示不限制。' },
  {
    path: 'totalSize.unit',
    label: '总体限制单位',
    type: 'select',
    options: [
      { value: 'mb', label: 'MB' },
      { value: 'gb', label: 'GB' },
      { value: 'tb', label: 'TB' },
    ],
  },
]

const DEFAULT_TRAFFIC_LIMIT_TEMPLATE = `<!DOCTYPE html>
<html>
<head>
<title>Traffic Limit Exceeded Warning</title>
</head>
<body>

<h1>Traffic Limit Exceeded Warning</h1>
<p>The site traffic has exceeded the limit. Please contact with the site administrator.</p>
<address>Request ID: \${requestId}.</address>

</body>
</html>`

function normalizeTrafficLimit(raw: JsonObject): JsonObject {
  const size = (value: unknown) => {
    const obj = parseObject(value)
    return { count: obj.count ?? -1, unit: obj.unit ?? 'gb' }
  }
  return {
    isOn: Boolean(raw.isOn),
    dailySize: size(raw.dailySize),
    monthlySize: size(raw.monthlySize),
    totalSize: size(raw.totalSize),
    noticePageBody: String(raw.noticePageBody ?? ''),
  }
}

export function ServerTrafficSection() {
  const { serverId } = useServerSite()
  const [config, setConfig] = useState<JsonObject>(normalizeTrafficLimit({}))
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const data = await api.get<JsonObject>(`/servers/${serverId}/settings/traffic`)
      setConfig(normalizeTrafficLimit(parseObject(data.trafficLimit)))
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载流量限制设置失败')
    } finally {
      setLoading(false)
    }
  }, [serverId])
  useEffect(() => {
    void load()
  }, [load])

  async function save() {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.put(`/servers/${serverId}/settings/traffic`, { trafficLimit: config })
      setNotice('保存成功')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <LoadingState />
  return (
    <div className="flex flex-col gap-5">
      <Text variant="heading" size="lg" as="h2">
        流量限制
      </Text>
      {error && <ErrorBanner message={error} onRetry={load} />}
      {notice && <SuccessBanner message={notice} />}
      <div className="flex max-w-xl flex-col gap-4 border-t border-kumo-line pt-5">
        <ConfigForm
          value={config}
          onChange={setConfig}
          fields={[
            {
              path: 'isOn',
              label: '启用流量限制',
              type: 'switch',
              description: '注意：由于流量统计是每5分钟统计一次，所以超出流量限制后，对用户的提醒也会有所延迟。',
            },
            ...trafficFields,
          ]}
          jsonRows={12}
        />
        <div className="flex flex-col gap-2">
          <Textarea
            label="网页提示内容"
            rows={8}
            value={String(config.noticePageBody ?? '')}
            onChange={(e) => setConfig({ ...config, noticePageBody: e.target.value })}
          />
          <Text variant="secondary" size="xs">
            当达到流量限制时网页显示的HTML内容，不填写则显示默认的提示内容，适用于网站类服务。
          </Text>
          <div>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setConfig({ ...config, noticePageBody: DEFAULT_TRAFFIC_LIMIT_TEMPLATE })}
            >
              使用模板
            </Button>
          </div>
        </div>
        <div>
          <Button variant="primary" loading={saving} onClick={() => void save()}>
            保存流量限制
          </Button>
        </div>
      </div>
    </div>
  )
}

export function CacheTaskSection({
  url,
  kind,
  title,
}: {
  url: string
  kind: 'purge' | 'fetch'
  title: string
}) {
  const [keyType, setKeyType] = useState('key')
  const [keys, setKeys] = useState('')
  const [failKeys, setFailKeys] = useState<{ key: string; reason: number }[]>([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  async function submit() {
    const list = keys
      .split('\n')
      .map((item) => item.trim())
      .filter(Boolean)
    if (list.length === 0) {
      setError(kind === 'fetch' ? '请输入要预热的 URL 列表' : '请输入要刷新的 URL 列表')
      return
    }
    setSaving(true)
    setError('')
    setNotice('')
    setFailKeys([])
    try {
      const res = await api.post<{ submitted: boolean; failKeys?: { key: string; reason: number }[] }>(url, {
        keyType: kind === 'purge' ? keyType : 'key',
        keys: list,
      })
      if (res.submitted) {
        setKeys('')
        setNotice(kind === 'purge' ? '刷新任务已提交' : '预热任务已提交')
      } else {
        setFailKeys(res.failKeys ?? [])
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '提交任务失败')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <Text variant="heading" size="lg" as="h2">
        {title}
      </Text>
      {error && <ErrorBanner message={error} />}
      {notice && <SuccessBanner message={notice} />}
      <div className="flex max-w-2xl flex-col gap-4 border-t border-kumo-line pt-5">
        {kind === 'purge' && (
          <Select
            label="URL 类型"
            value={keyType}
            onValueChange={(v) => setKeyType(String(v ?? 'key'))}
            items={[
              { value: 'key', label: '按 URL 刷新' },
              { value: 'prefix', label: '按目录前缀刷新' },
            ]}
          />
        )}
        <div className="flex flex-col gap-1">
          <Textarea
            label={kind === 'fetch' ? '预热 URL 列表（每行一个）' : keyType === 'key' ? '刷新 URL 列表（每行一个）' : '刷新目录列表（每行一个）'}
            rows={10}
            placeholder="https://example.com/static/app.js"
            value={keys}
            onChange={(e) => setKeys(e.target.value)}
          />
          <Text variant="secondary" size="xs">
            {kind === 'fetch'
              ? '每行一个URL。'
              : keyType === 'key'
                ? '每行一个URL，比如https://example.com/hello/world.html。'
                : '每行一个URL目录，比如https://example.com/hello/；如果只填写域名部分，表示清理全站，比如https://example.com/。'}
          </Text>
        </div>
        <div>
          <Button variant="primary" loading={saving} onClick={() => void submit()}>
            {kind === 'fetch' ? '提交预热任务' : '提交刷新任务'}
          </Button>
        </div>
        {failKeys.length > 0 && (
          <div className="flex flex-col gap-1">
            {failKeys.map((item) => (
              <Text key={item.key} variant="error" size="sm">
                {item.key}: 无法处理 (原因代码 {item.reason})
              </Text>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

export function ServerCacheTaskSection({ kind, title }: { kind: 'purge' | 'fetch'; title: string }) {
  const { serverId } = useServerSite()
  return <CacheTaskSection url={`/servers/${serverId}/cache/${kind}`} kind={kind} title={title} />
}

export function ServerUnixSection() {
  return (
    <div className="flex flex-col gap-5">
      <Text variant="heading" size="lg" as="h2">
        Unix 监听
      </Text>
      <div className="border-t border-kumo-line pt-5">
        <Text variant="secondary" size="sm">
          此功能暂未开放, 敬请期待。
        </Text>
      </div>
    </div>
  )
}

interface NamedRule extends JsonObject {
  conds?: RequestCondsConfig | null
}

function ruleName(rule: NamedRule, index: number, fallback: string) {
  const name = String(rule.name ?? '').trim()
  if (name) return name
  const pattern = String(rule.pattern ?? rule.beforeURL ?? '').trim()
  if (pattern) return pattern
  const type = String(rule.type ?? '').trim()
  return `${fallback} ${index + 1}${type ? ` (${type})` : ''}`
}

export function ServerCondsSection() {
  const { serverId } = useServerSite()
  const [redirects, setRedirects] = useState<NamedRule[]>([])
  const [rewrites, setRewrites] = useState<NamedRule[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [redirectData, rewriteData] = await Promise.all([
        api.get<JsonObject>(`/servers/${serverId}/settings/redirects`),
        api.get<JsonObject>(`/servers/${serverId}/settings/rewrite`),
      ])
      setRedirects(Array.isArray(redirectData.redirects) ? (redirectData.redirects as NamedRule[]) : [])
      setRewrites(Array.isArray(rewriteData.rewrite) ? (rewriteData.rewrite as NamedRule[]) : [])
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载条件配置失败')
    } finally {
      setLoading(false)
    }
  }, [serverId])
  useEffect(() => {
    void load()
  }, [load])

  async function validateConds(conds: RequestCondsConfig) {
    const res = await api.post<{ conds: RequestCondsConfig }>('/servers/conds/validate', { conds })
    return res.conds
  }

  async function save() {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const nextRedirects = await Promise.all(
        redirects.map(async (rule) => (rule.conds ? { ...rule, conds: await validateConds(rule.conds) } : rule)),
      )
      const nextRewrites = await Promise.all(
        rewrites.map(async (rule) => (rule.conds ? { ...rule, conds: await validateConds(rule.conds) } : rule)),
      )
      await Promise.all([
        api.put(`/servers/${serverId}/settings/redirects`, { value: nextRedirects }),
        api.put(`/servers/${serverId}/settings/rewrite`, { value: nextRewrites }),
      ])
      setNotice('保存成功')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存条件配置失败')
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <LoadingState />
  return (
    <div className="flex flex-col gap-5">
      <Text variant="heading" size="lg" as="h2">
        条件编辑
      </Text>
      {error && <ErrorBanner message={error} onRetry={load} />}
      {notice && <SuccessBanner message={notice} />}
      <div className="border-t border-kumo-line pt-5">
        <Text variant="secondary" size="sm">
          编辑重定向与重写规则的匹配条件。
        </Text>
      </div>
      <section className="flex flex-col gap-4">
        <Text variant="heading" as="h3">
          重定向规则条件
        </Text>
        {redirects.length === 0 ? (
          <Text variant="secondary" size="sm">
            暂无重定向规则
          </Text>
        ) : (
          redirects.map((rule, index) => (
            <div key={index} className="flex flex-col gap-3 border-t border-kumo-line pt-4">
              <Text size="sm">{ruleName(rule, index, '重定向规则')}</Text>
              <CondsEditor
                value={rule.conds}
                onChange={(next) =>
                  setRedirects((items) => items.map((item, i) => (i === index ? { ...item, conds: next } : item)))
                }
              />
            </div>
          ))
        )}
      </section>
      <section className="flex flex-col gap-4 border-t border-kumo-line pt-5">
        <Text variant="heading" as="h3">
          重写规则条件
        </Text>
        {rewrites.length === 0 ? (
          <Text variant="secondary" size="sm">
            暂无重写规则
          </Text>
        ) : (
          rewrites.map((rule, index) => (
            <div key={index} className="flex flex-col gap-3 border-t border-kumo-line pt-4">
              <Text size="sm">{ruleName(rule, index, '重写规则')}</Text>
              <CondsEditor
                value={rule.conds}
                onChange={(next) =>
                  setRewrites((items) => items.map((item, i) => (i === index ? { ...item, conds: next } : item)))
                }
              />
            </div>
          ))
        )}
      </section>
      <div>
        <Button variant="primary" loading={saving} onClick={() => void save()}>
          保存条件配置
        </Button>
      </div>
    </div>
  )
}
