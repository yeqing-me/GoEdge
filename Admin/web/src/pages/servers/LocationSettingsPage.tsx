import { Button } from '@cloudflare/kumo/components/button'
import { Input, Textarea } from '@cloudflare/kumo/components/input'
import { Select } from '@cloudflare/kumo/components/select'
import { Switch } from '@cloudflare/kumo/components/switch'
import { Tabs } from '@cloudflare/kumo/components/tabs'
import { Text } from '@cloudflare/kumo/components/text'
import { ArrowLeft as ArrowLeftIcon } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ApiError, api } from '@/api/client'
import { ConfigForm, parseObject } from '@/components/ConfigForm'
import { CondsEditor, type RequestCondsConfig } from '@/components/CondsEditor'
import { GenericConfigSection } from '@/components/GenericConfigSection'
import { HeadersPolicyEditor } from '@/components/HeadersPolicyEditor'
import { ReverseProxyOriginsEditor } from '@/components/ReverseProxyOriginsEditor'
import { ErrorBanner, LoadingState, SuccessBanner } from '@/components/common'
import { SERVER_SECTION_META } from './ServerSettingsPage'
import { WebAccessSection, WebPagesSection } from './WebAccessPagesSections'
import { RedirectsSection, RewriteSection } from './ServerRuleSections'
import { FastCGISection, WebSocketSection } from './ServerFeatureSections'
import { useServerSite } from './ServerSiteLayout'

type JsonObject = Record<string, unknown>

const LOCATION_SECTIONS = [
  { value: 'basic', label: '基础' },
  { value: 'http', label: 'HTTP' },
  { value: 'reverseProxy', label: '源站' },
  { value: 'rewrite', label: '重写' },
  { value: 'waf', label: 'WAF' },
  { value: 'cache', label: '缓存' },
  { value: 'access', label: '认证' },
  { value: 'referers', label: '防盗链' },
  { value: 'userAgent', label: 'User-Agent' },
  { value: 'accessLog', label: '访问日志' },
  { value: 'compression', label: '压缩' },
  { value: 'pages', label: '页面' },
  { value: 'headers', label: 'Headers' },
  { value: 'websocket', label: 'WebSocket' },
  { value: 'webp', label: 'WebP' },
  { value: 'stat', label: '统计' },
  { value: 'charset', label: '编码' },
  { value: 'web', label: '静态资源' },
  { value: 'fastcgi', label: 'FastCGI' },
  { value: 'remoteAddr', label: '客户端 IP' },
  { value: 'requestLimit', label: '请求限制' },
]

function LocationBasic({ serverId, locationId, onSaved }: { serverId: string; locationId: string; onSaved: () => void }) {
  const [data, setData] = useState<JsonObject>({})
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      setData(await api.get<JsonObject>(`/servers/${serverId}/locations/${locationId}`))
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载路由规则失败')
    } finally {
      setLoading(false)
    }
  }, [serverId, locationId])

  useEffect(() => {
    void load()
  }, [load])

  async function save() {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.put(`/servers/${serverId}/locations/${locationId}`, {
        name: data.name,
        description: data.description,
        pattern: data.pattern,
        patternType: Number(data.patternType) || 1,
        isOn: data.isOn !== false,
        isBreak: Boolean(data.isBreak),
        isCaseInsensitive: Boolean(data.isCaseInsensitive),
        isReverse: Boolean(data.isReverse),
        conds: data.conds ?? null,
        domains: data.domains ?? [],
      })
      setNotice('保存成功')
      onSaved()
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <LoadingState />
  return (
    <div className="flex flex-col gap-4">
      {error && <ErrorBanner message={error} onRetry={load} />}
      {notice && <SuccessBanner message={notice} />}
      <div className="flex max-w-xl flex-col gap-4 border-t border-kumo-line pt-5">
        <Input label="名称" value={String(data.name ?? '')} onChange={(e) => setData({ ...data, name: e.target.value })} />
        <Select
          label="匹配类型"
          value={String(Number(data.patternType) || 1)}
          onValueChange={(v) => setData({ ...data, patternType: Number(v) || 1 })}
          items={[
            { value: '1', label: '匹配前缀' },
            { value: '2', label: '精准匹配' },
            { value: '3', label: '正则表达式匹配' },
            { value: '4', label: '匹配后缀' },
          ]}
        />
        <Input label="匹配路径" value={String(data.pattern ?? '')} onChange={(e) => setData({ ...data, pattern: e.target.value })} />
        <Input label="描述" value={String(data.description ?? '')} onChange={(e) => setData({ ...data, description: e.target.value })} />
        <Textarea
          label="限定域名（每行一个）"
          rows={3}
          value={Array.isArray(data.domains) ? (data.domains as string[]).join('\n') : ''}
          onChange={(e) =>
            setData({
              ...data,
              domains: e.target.value
                .split('\n')
                .map((s) => s.trim())
                .filter(Boolean),
            })
          }
        />
        <Switch label="启用规则" checked={data.isOn !== false} onCheckedChange={(v) => setData({ ...data, isOn: v })} />
        <Switch label="忽略大小写" checked={Boolean(data.isCaseInsensitive)} onCheckedChange={(v) => setData({ ...data, isCaseInsensitive: v })} />
        <Switch label="反向匹配" checked={Boolean(data.isReverse)} onCheckedChange={(v) => setData({ ...data, isReverse: v })} />
        <Switch label="匹配后终止向下匹配" checked={Boolean(data.isBreak)} onCheckedChange={(v) => setData({ ...data, isBreak: v })} />
      </div>
      <section className="flex max-w-2xl flex-col gap-3 border-t border-kumo-line pt-5">
        <Text variant="heading" as="h3">
          匹配条件
        </Text>
        <CondsEditor
          value={parseObject(data.conds) as RequestCondsConfig}
          onChange={(next) => setData({ ...data, conds: next })}
        />
      </section>
      <div>
        <Button variant="primary" loading={saving} onClick={save}>
          保存基础设置
        </Button>
      </div>
    </div>
  )
}

function LocationReverseProxy({ serverId, locationId }: { serverId: string; locationId: string }) {
  const [ref, setRef] = useState<JsonObject>({})
  const [config, setConfig] = useState<JsonObject>({})
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const data = await api.get<JsonObject>(`/servers/${serverId}/locations/${locationId}/settings/reverseProxy`)
      setRef(parseObject(data.reverseProxyRef))
      setConfig(parseObject(data.reverseProxy))
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载反向代理设置失败')
    } finally {
      setLoading(false)
    }
  }, [serverId, locationId])

  useEffect(() => {
    void load()
  }, [load])

  async function save() {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.put(`/servers/${serverId}/locations/${locationId}/settings/reverseProxy`, {
        reverseProxyRef: ref,
        reverseProxy: config,
      })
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
    <div className="flex flex-col gap-4">
      {error && <ErrorBanner message={error} onRetry={load} />}
      {notice && <SuccessBanner message={notice} />}
      <ReverseProxyOriginsEditor reverseProxyId={Number(config.id) || 0} protocol="http" />
      <div className="flex max-w-xl flex-col gap-4 border-t border-kumo-line pt-5">
        <Switch label="优先使用此路由的源站配置" checked={Boolean(ref.isPrior)} onCheckedChange={(v) => setRef({ ...ref, isPrior: v })} />
        <Switch label="启用该源站配置" checked={Boolean(ref.isOn)} onCheckedChange={(v) => setRef({ ...ref, isOn: v })} />
        <ConfigForm
          value={config}
          onChange={setConfig}
          fields={[
            {
              path: 'requestHostType',
              label: '回源 Host 类型',
              type: 'select',
              options: [
                { value: '0', label: '使用当前请求 Host' },
                { value: '1', label: '使用源站 Host' },
                { value: '2', label: '自定义 Host' },
              ],
            },
            { path: 'requestHost', label: '自定义回源 Host' },
            { path: 'requestHostExcludingPort', label: '回源 Host 不含端口', type: 'switch' },
            { path: 'requestURI', label: '回源 URI' },
            { path: 'stripPrefix', label: '去除路径前缀' },
            {
              path: 'scheduling.code',
              label: '调度算法',
              type: 'select',
              options: [
                { value: 'random', label: '随机' },
                { value: 'roundRobin', label: '轮询' },
                { value: 'hash', label: 'Hash' },
                { value: 'sticky', label: 'Sticky' },
              ],
            },
            { path: 'scheduling.options.key', label: 'Hash 计算变量', placeholder: '${remoteAddr}' },
            {
              path: 'scheduling.options.type',
              label: 'Sticky 类型',
              type: 'select',
              options: [
                { value: 'cookie', label: 'Cookie' },
                { value: 'argument', label: 'URL 参数' },
                { value: 'header', label: 'Header' },
              ],
            },
            { path: 'scheduling.options.param', label: 'Sticky 参数名' },
            { path: 'autoFlush', label: '自动刷新', type: 'switch' },
            { path: 'followRedirects', label: '回源跟随重定向', type: 'switch' },
            { path: 'retry50X', label: '50x 重试', type: 'switch' },
            { path: 'retry40X', label: '40x 重试', type: 'switch' },
            { path: 'maxFails', label: '最多失败次数', type: 'number' },
            { path: 'maxConns', label: '最大并发连接数', type: 'number' },
            { path: 'maxIdleConns', label: '最大空闲连接数', type: 'number' },
            { path: 'connTimeout.count', label: '连接超时时间', type: 'number' },
            { path: 'readTimeout.count', label: '读取超时时间', type: 'number' },
            { path: 'idleTimeout.count', label: '空闲连接超时时间', type: 'number' },
            { path: 'addHeaders', label: '附加请求头', type: 'stringList' },
          ]}
        />
        <div>
          <Button variant="primary" loading={saving} onClick={save}>
            保存
          </Button>
        </div>
      </div>
    </div>
  )
}

export function LocationSettingsPage() {
  const { serverId = '', locationId = '', section = 'basic' } = useParams()
  const { server } = useServerSite()
  const navigate = useNavigate()
  const base = `/servers/${serverId}/locations/${locationId}/settings`

  if (section === 'basic') {
    return (
      <div className="flex flex-col gap-5">
        <div className="flex flex-col gap-2">
          <Button variant="ghost" size="sm" icon={ArrowLeftIcon} className="w-fit" onClick={() => navigate(`/servers/${serverId}/settings/locations`)}>
            返回路由规则
          </Button>
          <Text variant="heading" size="lg" as="h2">
            路由规则设置 · {server.name}
          </Text>
        </div>
        <Tabs className="w-fit max-w-full" variant="underline" value={section} onValueChange={(v) => navigate(`${base}/${v}`)} tabs={LOCATION_SECTIONS} />
        <LocationBasic serverId={serverId} locationId={locationId} onSaved={() => {}} />
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <Button variant="ghost" size="sm" icon={ArrowLeftIcon} className="w-fit" onClick={() => navigate(`/servers/${serverId}/settings/locations`)}>
          返回路由规则
        </Button>
        <Text variant="heading" size="lg" as="h2">
          路由规则设置 · {server.name}
        </Text>
      </div>
      <Tabs className="w-fit max-w-full" variant="underline" value={section} onValueChange={(v) => navigate(`${base}/${v}`)} tabs={LOCATION_SECTIONS} />
      {section === 'rewrite' ? (
        <RewriteSection baseUrl={`/servers/${serverId}/locations/${locationId}`} />
      ) : section === 'redirects' ? (
        <RedirectsSection baseUrl={`/servers/${serverId}/locations/${locationId}`} />
      ) : section === 'fastcgi' ? (
        <FastCGISection baseUrl={`/servers/${serverId}/locations/${locationId}`} />
      ) : section === 'websocket' ? (
        <WebSocketSection baseUrl={`/servers/${serverId}/locations/${locationId}`} />
      ) : section === 'reverseProxy' ? (
        <LocationReverseProxy serverId={serverId} locationId={locationId} />
      ) : section === 'access' ? (
        <WebAccessSection baseUrl={`/servers/${serverId}/locations/${locationId}`} isLocation />
      ) : section === 'pages' ? (
        <WebPagesSection baseUrl={`/servers/${serverId}/locations/${locationId}`} isLocation />
      ) : section === 'headers' ? (
        <HeadersPolicyEditor baseUrl={`/servers/${serverId}/locations/${locationId}`} />
      ) : section === 'http' ? (
        <GenericConfigSection
          title="HTTP"
          getUrl={`/servers/${serverId}/locations/${locationId}/settings/http`}
          putUrl={`/servers/${serverId}/locations/${locationId}/settings/http`}
          fields={[
            { path: 'isPrior', label: '优先于上级配置', type: 'switch' },
            { path: 'isOn', label: '强制跳转到 HTTPS', type: 'switch' },
            { path: 'status', label: '跳转状态码', type: 'number' },
            { path: 'host', label: '目标 Host' },
            { path: 'port', label: '目标端口', type: 'number' },
          ]}
          loadConfig={(data) => data.redirectToHTTPS ?? {}}
          buildBody={(config) => ({ redirectToHTTPS: config })}
        />
      ) : (
        (() => {
          const meta = SERVER_SECTION_META[section]
          if (!meta) {
            return (
              <Text variant="secondary" size="sm">
                未找到该设置项
              </Text>
            )
          }
          return (
            <GenericConfigSection
              title={meta.title}
              description={meta.description}
              getUrl={`/servers/${serverId}/locations/${locationId}/settings/${section}`}
              putUrl={`/servers/${serverId}/locations/${locationId}/settings/${section}`}
              fields={meta.fields}
              loadConfig={meta.load}
              buildBody={meta.build}
            />
          )
        })()
      )}
    </div>
  )
}
