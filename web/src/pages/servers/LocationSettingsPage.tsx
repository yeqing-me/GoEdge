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
        <div className="flex flex-col gap-1">
          <Input label="名称" value={String(data.name ?? '')} onChange={(e) => setData({ ...data, name: e.target.value })} />
          <Text variant="secondary" size="xs">可以用来说明此规则用途。</Text>
        </div>
        <div className="flex flex-col gap-1">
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
          <Text variant="secondary" size="xs">
            {Number(data.patternType) === 2
              ? '带此路径完全一样的路径才会被匹配。'
              : Number(data.patternType) === 3
                ? '通过正则表达式来匹配路径。'
                : Number(data.patternType) === 4
                  ? '带有此后缀的路径才会被匹配。'
                  : '带有此前缀的路径才会被匹配。'}
          </Text>
        </div>
        <div className="flex flex-col gap-1">
          <Input label="匹配路径" value={String(data.pattern ?? '')} onChange={(e) => setData({ ...data, pattern: e.target.value })} />
          <Text variant="secondary" size="xs">路径通常以斜杠(/)开头，比如/hello。如果匹配类型是正则表达式匹配，则可以是一个正则表达式。</Text>
        </div>
        <Input label="描述" value={String(data.description ?? '')} onChange={(e) => setData({ ...data, description: e.target.value })} />
        <div className="flex flex-col gap-1">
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
          <Text variant="secondary" size="xs">默认不需要填写，表示支持所有域名。如果填写了专属域名，表示当前路由规则只会在所列的专属域名被访问时才生效。支持普通域名（example.com）、泛域名（*.example.com）、域名后缀（以点号开头，如.example.com）和正则表达式（以波浪号开头，如~.*.example.com）；如果域名后有端口，请加上端口号。</Text>
        </div>
        <Switch label="启用规则" checked={data.isOn !== false} onCheckedChange={(v) => setData({ ...data, isOn: v })} />
        <div className="flex flex-col gap-1">
          <Switch label="忽略大小写" checked={Boolean(data.isCaseInsensitive)} onCheckedChange={(v) => setData({ ...data, isCaseInsensitive: v })} />
          <Text variant="secondary" size="xs">选中表示匹配规则中的路径中的英文字母不区分大小写。</Text>
        </div>
        <div className="flex flex-col gap-1">
          <Switch label="反向匹配" checked={Boolean(data.isReverse)} onCheckedChange={(v) => setData({ ...data, isReverse: v })} />
          <Text variant="secondary" size="xs">选中表示匹配所有不符合规则的路径。</Text>
        </div>
        <div className="flex flex-col gap-1">
          <Switch label="匹配后终止向下匹配" checked={Boolean(data.isBreak)} onCheckedChange={(v) => setData({ ...data, isBreak: v })} />
          <Text variant="secondary" size="xs">如果选中了此选项，一旦匹配成功，不会继续匹配其他的路由规则。</Text>
        </div>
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
        <div className="flex flex-col gap-1">
          <Switch label="优先使用此路由的源站配置" checked={Boolean(ref.isPrior)} onCheckedChange={(v) => setRef({ ...ref, isPrior: v })} />
          <Text variant="secondary" size="xs">打开后可以覆盖父级或子级配置。</Text>
        </div>
        <div className="flex flex-col gap-1">
          <Switch label="启用该源站配置" checked={Boolean(ref.isOn)} onCheckedChange={(v) => setRef({ ...ref, isOn: v })} />
          <Text variant="secondary" size="xs">选中后，所有源站设置才会生效。</Text>
        </div>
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
              description: (value) =>
                value === '1'
                  ? '请求源站时的主机名（Host），用于修改源站接收到的域名，"跟随源站"是指源站接收到的域名仍然是填写的源站地址中的信息，不随代理服务域名改变而改变。'
                  : value === '2'
                    ? '请求源站时的主机名（Host），用于修改源站接收到的域名，自定义Host内容中支持请求变量。'
                    : '请求源站时的主机名（Host），用于修改源站接收到的域名，"跟随CDN域名"是指源站接收到的域名和当前CDN访问域名保持一致。',
            },
            { path: 'requestHost', label: '自定义回源 Host', description: '自定义Host内容中支持请求变量。' },
            { path: 'requestHostExcludingPort', label: '回源 Host 不含端口', type: 'switch', description: '选中后表示移除回源主机名中的端口部分。' },
            { path: 'requestURI', label: '回源 URI', description: '${requestURI}为完整的请求URI，可以使用类似于"${requestURI}?arg1=value1&arg2=value2"的形式添加你的参数。' },
            { path: 'stripPrefix', label: '去除路径前缀', description: '可以把请求的路径部分前缀去除后再查找文件，比如把 /web/app/index.html 去除前缀 /web 后就变成 /app/index.html。' },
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
              description: (value) =>
                value === 'roundRobin'
                  ? '根据权重，依次分配源站。'
                  : value === 'hash'
                    ? '根据自定义的键值的Hash值分配源站。'
                    : value === 'sticky'
                      ? '利用Cookie、URL参数或者HTTP Header来指定源站。'
                      : '根据权重设置随机分配源站。',
            },
            { path: 'scheduling.options.key', label: 'Hash 计算变量', placeholder: '${remoteAddr}', description: '用来计算Hash的字符串，其中可以使用变量。' },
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
            { path: 'scheduling.options.param', label: 'Sticky 参数名', description: '记录或指定源站的参数名，只能是英文字母和数字的组合，不允许有下划线（因为在HTTP Header中下划线是不标准的）。' },
            { path: 'autoFlush', label: '自动刷新', type: 'switch', description: '开启后将自动刷新缓冲区数据到客户端，在类似于SSE（server-sent events）等场景下很有用。' },
            { path: 'followRedirects', label: '回源跟随重定向', type: 'switch', description: '选中后，自动读取源站跳转后的网页内容。' },
            { path: 'retry50X', label: '50x 重试', type: 'switch', description: '选中后，表示当源站返回状态码为50X（比如502、504等）时，自动重试其他源站。' },
            { path: 'retry40X', label: '40x 重试', type: 'switch', description: '选中后，表示当源站返回状态码为40X（403或404）时，自动重试其他源站。' },
            { path: 'maxFails', label: '最多失败次数', type: 'number' },
            { path: 'maxConns', label: '最大并发连接数', type: 'number', description: '源站可以接受到的最大并发连接数，0表示使用系统默认。' },
            { path: 'maxIdleConns', label: '最大空闲连接数', type: 'number', description: '当没有请求时，源站保持等待的最大空闲连接数量，0表示使用系统默认。' },
            { path: 'connTimeout.count', label: '连接超时时间', type: 'number', description: '连接源站失败的最大超时时间，0表示不限制。' },
            { path: 'readTimeout.count', label: '读取超时时间', type: 'number', description: '读取内容时的最大超时时间，0表示不限制。' },
            { path: 'idleTimeout.count', label: '空闲连接超时时间', type: 'number', description: '源站保持等待的空闲超时时间，0表示使用默认时间。' },
            { path: 'addHeaders', label: '附加请求头', type: 'stringList', description: '选中后，会自动向源站请求添加这些报头，以便于源站获取客户端信息。' },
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
            { path: 'isPrior', label: '优先于上级配置', type: 'switch', description: '打开后可以覆盖父级或子级配置。' },
            { path: 'isOn', label: '强制跳转到 HTTPS', type: 'switch', description: '开启后，所有HTTP的请求都会自动跳转到对应的HTTPS URL上。' },
            { path: 'status', label: '跳转状态码', type: 'number' },
            { path: 'host', label: '目标 Host', description: '默认和用户正在访问的域名或IP地址一致。' },
            { path: 'port', label: '目标端口', type: 'number', description: '默认端口为443。' },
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
