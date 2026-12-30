import { Badge } from '@cloudflare/kumo/components/badge'
import { Button } from '@cloudflare/kumo/components/button'
import { Checkbox } from '@cloudflare/kumo/components/checkbox'
import { Input, Textarea } from '@cloudflare/kumo/components/input'
import { Select } from '@cloudflare/kumo/components/select'
import { Switch } from '@cloudflare/kumo/components/switch'
import { Table } from '@/components/common/Table'
import { Text } from '@cloudflare/kumo/components/text'
import { Pencil as PencilSimpleIcon, Plus as PlusIcon, Trash2 as TrashIcon } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ApiError, api, type PagedResult } from '@/api/client'
import { ConfigForm, parseObject, type ConfigField } from '@/components/ConfigForm'
import { GenericConfigSection } from '@/components/GenericConfigSection'
import {
  ConfirmDialog,
  ErrorBanner,
  FormDialog,
  IconActionButton,
  LoadingState,
  SuccessBanner,
} from '@/components/common'
import { useServerSite } from './ServerSiteLayout'
import { ServerCacheTaskSection, ServerCondsSection, ServerTrafficSection, ServerUnixSection } from './ServerExtraSections'
import { WebAccessSection, WebPagesSection } from './WebAccessPagesSections'
import { ServerWAFSection } from './ServerWAFPages'
import { RedirectsSection, RewriteSection } from './ServerRuleSections'
import { FastCGISection, WebSocketSection } from './ServerFeatureSections'

type JsonObject = Record<string, unknown>

export interface SectionMeta {
  title: string
  description?: string
  fields: ConfigField[]
  load: (data: JsonObject) => unknown
  build: (config: JsonObject, payload: JsonObject) => unknown
  bodyKey?: string
}

function arrayLoad(section: string) {
  return (data: JsonObject) => data[section] ?? []
}
function valueLoad(section: string) {
  return (data: JsonObject) => data[section] ?? {}
}
function valueBuild(config: JsonObject) {
  return { value: config }
}

export const SERVER_SECTION_META: Record<string, SectionMeta> = {
  dns: {
    title: 'DNS',
    description: '集群 DNS 子域名与 CNAME 支持设置',
    fields: [
      { path: 'dnsName', label: 'DNS 子域名' },
      { path: 'supportCNAME', label: '支持 CNAME 访问', type: 'switch' },
    ],
    load: (data) => ({ dnsName: data.dnsName ?? '', supportCNAME: Boolean(data.supportCNAME) }),
    build: (config) => ({ dnsName: config.dnsName, supportCNAME: config.supportCNAME }),
  },
  cache: {
    title: '缓存',
    fields: [
      { path: 'isOn', label: '启用缓存', type: 'switch' },
      { path: 'addStatusHeader', label: '响应头添加 X-Cache 状态', type: 'switch' },
      { path: 'addAgeHeader', label: '响应头添加 Age', type: 'switch' },
      { path: 'enableCacheControlMaxAge', label: '遵循 Cache-Control max-age', type: 'switch' },
      { path: 'disablePolicyRefs', label: '停用缓存策略条件', type: 'switch' },
      { path: 'purgeIsOn', label: '允许 PURGE 清理', type: 'switch' },
      { path: 'purgeKey', label: 'PURGE 密钥' },
    ],
    load: valueLoad('cache'),
    build: valueBuild,
  },
  compression: {
    title: '内容压缩',
    fields: [
      { path: 'isOn', label: '启用压缩', type: 'switch' },
      { path: 'useDefaultTypes', label: '使用默认压缩类型', type: 'switch' },
      { path: 'level', label: '压缩级别 (1-12)', type: 'number' },
      { path: 'decompressData', label: '解压已压缩内容', type: 'switch' },
      { path: 'gzipRef.isOn', label: '启用 Gzip', type: 'switch' },
      { path: 'deflateRef.isOn', label: '启用 Deflate', type: 'switch' },
      { path: 'brotliRef.isOn', label: '启用 Brotli', type: 'switch' },
    ],
    load: valueLoad('compression'),
    build: valueBuild,
  },
  referers: {
    title: '防盗链',
    fields: [
      { path: 'isOn', label: '启用防盗链', type: 'switch' },
      { path: 'allowEmpty', label: '允许空来源', type: 'switch' },
      { path: 'allowSameDomain', label: '允许同域名来源', type: 'switch' },
      { path: 'checkOrigin', label: '检查 Origin', type: 'switch' },
      { path: 'allowDomains', label: '允许来源域名', type: 'stringList' },
      { path: 'denyDomains', label: '禁止来源域名', type: 'stringList' },
    ],
    load: valueLoad('referers'),
    build: valueBuild,
  },
  userAgent: {
    title: 'User-Agent',
    fields: [
      { path: 'isPrior', label: '优先于上级配置', type: 'switch' },
      { path: 'isOn', label: '启用 User-Agent 过滤', type: 'switch' },
    ],
    load: valueLoad('userAgent'),
    build: valueBuild,
  },
  accessLog: {
    title: '访问日志',
    fields: [
      { path: 'isPrior', label: '优先于上级配置', type: 'switch' },
      { path: 'isOn', label: '记录访问日志', type: 'switch' },
      { path: 'status1', label: '记录 1xx', type: 'switch' },
      { path: 'status2', label: '记录 2xx', type: 'switch' },
      { path: 'status3', label: '记录 3xx', type: 'switch' },
      { path: 'status4', label: '记录 4xx', type: 'switch' },
      { path: 'status5', label: '记录 5xx', type: 'switch' },
      { path: 'firewallOnly', label: '仅记录 WAF 日志', type: 'switch' },
    ],
    load: valueLoad('accessLog'),
    build: valueBuild,
  },
  stat: {
    title: '统计',
    fields: [
      { path: 'isPrior', label: '优先于上级配置', type: 'switch' },
      { path: 'isOn', label: '启用统计', type: 'switch' },
    ],
    load: valueLoad('stat'),
    build: valueBuild,
  },
  remoteAddr: {
    title: '客户端 IP',
    fields: [
      { path: 'isPrior', label: '优先于上级配置', type: 'switch' },
      { path: 'isOn', label: '自定义客户端 IP', type: 'switch' },
      { path: 'type', label: '获取方式' },
      { path: 'value', label: '变量表达式' },
      { path: 'requestHeaderName', label: '请求头名称' },
    ],
    load: valueLoad('remoteAddr'),
    build: valueBuild,
  },
  requestLimit: {
    title: '请求限制',
    fields: [
      { path: 'isPrior', label: '优先于上级配置', type: 'switch' },
      { path: 'isOn', label: '启用请求限制', type: 'switch' },
      { path: 'maxConns', label: '最大并发连接数', type: 'number' },
      { path: 'maxConnsPerIP', label: '单 IP 最大并发连接数', type: 'number' },
    ],
    load: valueLoad('requestLimit'),
    build: valueBuild,
  },
  charset: {
    title: '字符编码',
    fields: [
      { path: 'isPrior', label: '优先于上级配置', type: 'switch' },
      { path: 'isOn', label: '启用字符编码设置', type: 'switch' },
      { path: 'charset', label: '字符集', placeholder: 'utf-8' },
      { path: 'isUpper', label: '大写输出', type: 'switch' },
      { path: 'force', label: '强制覆盖', type: 'switch' },
    ],
    load: valueLoad('charset'),
    build: valueBuild,
  },
  webp: {
    title: 'WebP',
    fields: [
      { path: 'isPrior', label: '优先于上级配置', type: 'switch' },
      { path: 'isOn', label: '启用 WebP 转换', type: 'switch' },
    ],
    load: valueLoad('webp'),
    build: valueBuild,
  },
  waf: {
    title: 'WAF',
    fields: [
      { path: 'isPrior', label: '优先于集群策略', type: 'switch' },
      { path: 'isOn', label: '启用 WAF', type: 'switch' },
      { path: 'firewallPolicyId', label: 'WAF 策略 ID', type: 'number' },
      { path: 'ignoreGlobalRules', label: '忽略系统全局规则', type: 'switch' },
    ],
    load: valueLoad('waf'),
    build: valueBuild,
  },
  access: {
    title: '访问认证',
    fields: [
      { path: 'isPrior', label: '优先于上级配置', type: 'switch' },
      { path: 'isOn', label: '启用访问认证', type: 'switch' },
    ],
    load: valueLoad('access'),
    build: valueBuild,
  },
  websocket: {
    title: 'WebSocket',
    fields: [
      { path: 'isPrior', label: '优先于上级配置', type: 'switch' },
      { path: 'isOn', label: '启用 WebSocket', type: 'switch' },
      { path: 'websocketId', label: 'WebSocket 配置 ID', type: 'number' },
    ],
    load: valueLoad('websocket'),
    build: valueBuild,
  },
  fastcgi: {
    title: 'FastCGI',
    fields: [
      { path: 'isPrior', label: '优先于上级配置', type: 'switch' },
      { path: 'isOn', label: '启用 FastCGI', type: 'switch' },
    ],
    load: valueLoad('fastcgi'),
    build: valueBuild,
  },
  redirects: {
    title: '重定向',
    fields: [],
    load: arrayLoad('redirects'),
    build: (config) => ({ value: Array.isArray(config.items) ? config.items : [] }),
  },
  rewrite: {
    title: '重写规则',
    fields: [],
    load: arrayLoad('rewrite'),
    build: (config) => ({ value: Array.isArray(config.items) ? config.items : [] }),
  },
  pages: {
    title: '错误页面',
    fields: [
      { path: 'enableGlobalPages', label: '启用系统全局页面', type: 'switch' },
      { path: 'shutdown.isOn', label: '临时关闭网站', type: 'switch' },
      { path: 'shutdown.status', label: '关闭状态码', type: 'number' },
      { path: 'shutdown.bodyType', label: '页面类型', placeholder: 'html / url / redirectURL' },
      { path: 'shutdown.url', label: '页面 URL' },
      { path: 'shutdown.body', label: '页面内容', type: 'textarea' },
    ],
    load: (data) => ({
      pages: data.pages ?? [],
      shutdown: data.shutdown ?? {},
      enableGlobalPages: Boolean(data.enableGlobalPages),
    }),
    build: (config) => config,
  },
  web: {
    title: '静态资源',
    fields: [
      { path: 'isPrior', label: '优先于上级配置', type: 'switch' },
      { path: 'isOn', label: '启用静态资源服务', type: 'switch' },
      { path: 'dir', label: '根目录' },
      { path: 'indexes', label: '默认首页文件', type: 'stringList' },
      { path: 'stripPrefix', label: '去除 URL 前缀' },
      { path: 'decodePath', label: '解码请求路径', type: 'switch' },
      { path: 'isBreak', label: '找不到文件时终止', type: 'switch' },
      { path: 'exceptHiddenFiles', label: '排除隐藏文件', type: 'switch' },
    ],
    load: (data) => data.root ?? {},
    build: (config) => ({ root: config }),
  },
  common: {
    title: '其他设置',
    fields: [{ path: 'mergeSlashes', label: '合并路径中的连续斜杠', type: 'switch' }],
    load: (data) => ({ mergeSlashes: Boolean(data.mergeSlashes) }),
    build: (config) => ({ mergeSlashes: Boolean(config.mergeSlashes) }),
  },
  tcp: {
    title: 'TCP',
    fields: [{ path: 'isOn', label: '启用 TCP 监听', type: 'switch' }],
    load: valueLoad('tcp'),
    build: (config) => ({ tcp: config }),
  },
  tls: {
    title: 'TLS',
    fields: [{ path: 'isOn', label: '启用 TLS 监听', type: 'switch' }],
    load: valueLoad('tls'),
    build: (config) => ({ tls: config }),
  },
  udp: {
    title: 'UDP',
    fields: [{ path: 'isOn', label: '启用 UDP 监听', type: 'switch' }],
    load: valueLoad('udp'),
    build: (config) => ({ udp: config }),
  },
}

function SectionsPage({ section }: { section: string }) {
  const { serverId, server, reload } = useServerSite()
  const navigate = useNavigate()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  // basic
  const [name, setName] = useState(server.name)
  const [description, setDescription] = useState(server.description || '')
  const [clusterId, setClusterId] = useState(String(server.clusterId || 0))
  const [isOn, setIsOn] = useState(server.isOn)
  const [clusters, setClusters] = useState<{ id: number; name: string }[]>([])
  const [auditOpen, setAuditOpen] = useState(false)
  const [auditOK, setAuditOK] = useState(true)
  const [auditReason, setAuditReason] = useState('')

  // domains
  const [domainsText, setDomainsText] = useState(server.domains.join('\n'))

  useEffect(() => {
    setName(server.name)
    setDescription(server.description || '')
    setClusterId(String(server.clusterId || 0))
    setIsOn(server.isOn)
    setDomainsText(server.domains.join('\n'))
  }, [server])

  useEffect(() => {
    if (section === 'basic') {
      api
        .get<PagedResult<{ id: number; name: string }>>('/clusters', { page: 1, size: 100 })
        .then((res) => setClusters(res.items))
        .catch(() => {})
    }
  }, [section])

  if (section === 'basic') {
    async function save() {
      setSaving(true)
      setError('')
      setNotice('')
      try {
        await api.put(`/servers/${serverId}/basic`, {
          name,
          description,
          clusterId: Number(clusterId) || server.clusterId,
          groupIds: server.groupIds,
          isOn,
        })
        setNotice('基础设置已保存')
        await reload()
      } catch (err) {
        setError(err instanceof ApiError ? err.message : '保存失败')
      } finally {
        setSaving(false)
      }
    }
    return (
      <div className="flex flex-col gap-5">
        <Text variant="heading" size="lg" as="h2">
          基础设置
        </Text>
        {error && <ErrorBanner message={error} />}
        {notice && <SuccessBanner message={notice} />}
        <div className="flex max-w-xl flex-col gap-4 border-t border-kumo-line pt-5">
          <Input label="网站名称" value={name} onChange={(e) => setName(e.target.value)} />
          <Select
            label="部署集群"
            value={clusterId}
            onValueChange={(v) => setClusterId(String(v ?? '0'))}
            items={clusters.map((c) => ({ value: String(c.id), label: c.name }))}
          />
          <Input label="备注描述" value={description} onChange={(e) => setDescription(e.target.value)} />
          <Switch label="启用网站" checked={isOn} onCheckedChange={setIsOn} />
          <div>
            <Button variant="primary" loading={saving} onClick={save}>
              保存基础设置
            </Button>
          </div>
        </div>
      </div>
    )
  }

  if (section === 'domains') {
    async function save() {
      setSaving(true)
      setError('')
      setNotice('')
      try {
        const domains = domainsText
          .split(/[\n,]+/)
          .map((s) => s.trim())
          .filter(Boolean)
        await api.put(`/servers/${serverId}/domains`, { domains })
        setNotice('域名列表已更新')
        await reload()
      } catch (err) {
        setError(err instanceof ApiError ? err.message : '保存域名失败')
      } finally {
        setSaving(false)
      }
    }
    return (
      <div className="flex flex-col gap-5">
        <Text variant="heading" size="lg" as="h2">
          域名
        </Text>
        <Text variant="secondary" size="sm">
          每行填写一个域名，支持泛域名
        </Text>
        {error && <ErrorBanner message={error} />}
        {notice && <SuccessBanner message={notice} />}
        <div className="flex max-w-xl flex-col gap-4 border-t border-kumo-line pt-5">
          <Textarea label="绑定域名" rows={10} value={domainsText} onChange={(e) => setDomainsText(e.target.value)} />
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" loading={saving} onClick={save}>
              保存域名
            </Button>
            {server.isAuditing && (
              <Button variant="secondary" loading={saving} onClick={() => setAuditOpen(true)}>
                审核域名
              </Button>
            )}
          </div>
        </div>
        <FormDialog
          open={auditOpen}
          onOpenChange={setAuditOpen}
          title="审核域名"
          loading={saving}
          onSubmit={async () => {
            setSaving(true)
            setError('')
            setNotice('')
            try {
              await api.post(`/servers/${serverId}/domains/audit`, {
                auditingOK: auditOK,
                auditingReason: auditReason,
              })
              setAuditOpen(false)
              setNotice('审核结果已提交')
              await reload()
            } catch (err) {
              setError(err instanceof ApiError ? err.message : '提交审核结果失败')
            } finally {
              setSaving(false)
            }
          }}
        >
          <Switch label="审核通过" checked={auditOK} onCheckedChange={setAuditOK} />
          {!auditOK && (
            <Input
              label="审核不通过原因 *"
              value={auditReason}
              onChange={(e) => setAuditReason(e.target.value)}
            />
          )}
        </FormDialog>
      </div>
    )
  }

  if (section === 'http' || section === 'https') {
    return <ProtocolSection isHTTPS={section === 'https'} />
  }
  if (section === 'dns') {
    return <ServerDNSSection />
  }
  if (section === 'access') {
    return <WebAccessSection baseUrl={`/servers/${serverId}`} />
  }
  if (section === 'pages') {
    return <WebPagesSection baseUrl={`/servers/${serverId}`} />
  }
  if (section === 'waf') {
    return <ServerWAFSection serverId={serverId} />
  }
  if (section === 'rewrite') {
    return <RewriteSection baseUrl={`/servers/${serverId}`} />
  }
  if (section === 'redirects') {
    return <RedirectsSection baseUrl={`/servers/${serverId}`} />
  }
  if (section === 'fastcgi') {
    return <FastCGISection baseUrl={`/servers/${serverId}`} />
  }
  if (section === 'websocket') {
    return <WebSocketSection baseUrl={`/servers/${serverId}`} />
  }
  if (section === 'reverseProxy') {
    return <ReverseProxySection />
  }
  if (section === 'locations') {
    return <LocationsSection />
  }
  if (section === 'headers') {
    return <HeadersSection />
  }
  if (section === 'traffic') {
    return <ServerTrafficSection />
  }
  if (section === 'unix') {
    return <ServerUnixSection />
  }
  if (section === 'conds') {
    return <ServerCondsSection />
  }
  if (section === 'cachePurge') {
    return <ServerCacheTaskSection kind="purge" title="刷新缓存" />
  }
  if (section === 'cacheFetch') {
    return <ServerCacheTaskSection kind="fetch" title="预热缓存" />
  }
  if (section === 'delete') {
    return <DeleteSection />
  }

  const meta = SERVER_SECTION_META[section]
  if (!meta) {
    return (
      <div className="flex flex-col gap-3">
        <Text variant="heading" size="lg" as="h2">
          未找到页面
        </Text>
        <Button variant="secondary" onClick={() => navigate(`/servers/${serverId}`)}>
          返回概述
        </Button>
      </div>
    )
  }
  return (
    <GenericConfigSection
      title={meta.title}
      description={meta.description}
      getUrl={`/servers/${serverId}/settings/${section}`}
      putUrl={`/servers/${serverId}/settings/${section}`}
      fields={meta.fields}
      loadConfig={meta.load}
      buildBody={meta.build}
    />
  )
}

function ProtocolSection({ isHTTPS }: { isHTTPS: boolean }) {
  const { serverId } = useServerSite()
  const [config, setConfig] = useState<JsonObject>({})
  const [certs, setCerts] = useState<{ id: number; name: string; dnsNames?: string[] }[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [certRequestOpen, setCertRequestOpen] = useState(false)
  const [certRequestLoading, setCertRequestLoading] = useState(false)
  const [certRequestSubmitting, setCertRequestSubmitting] = useState(false)
  const [certRequestError, setCertRequestError] = useState('')
  const [serverNames, setServerNames] = useState<string[]>([])
  const [selectedNames, setSelectedNames] = useState<string[]>([])
  const [acmeUsers, setAcmeUsers] = useState<{ id: number; email: string; description?: string; providerCode?: string }[]>([])
  const [acmeUserId, setAcmeUserId] = useState('')
  const [userEmail, setUserEmail] = useState('')
  const [asyncCreateCert, setAsyncCreateCert] = useState(false)
  const [providerCode, setProviderCode] = useState('letsencrypt')
  const [providers, setProviders] = useState<{ code: string; name: string }[]>([])

  const reloadCerts = useCallback(() => {
    if (!isHTTPS) return
    api
      .get<PagedResult<{ id: number; name: string; dnsNames?: string[] }>>('/servers/certs', { page: 1, size: 200, type: 'available' })
      .then((res) => setCerts(res.items))
      .catch(() => {})
  }, [isHTTPS])

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const data = await api.get<JsonObject>(`/servers/${serverId}/settings/${isHTTPS ? 'https' : 'http'}`)
      if (isHTTPS) {
        const https = parseObject(data.https)
        const policy = parseObject(data.sslPolicy)
        if (!data.sslPolicy) {
          policy.http2Enabled = true
          policy.minVersion = 'TLS 1.2'
        }
        setConfig({ https, sslPolicy: policy })
      } else {
        const http = parseObject(data.http)
        const redirect = parseObject(data.redirectToHTTPS)
        setConfig({ http, redirectToHTTPS: redirect })
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载协议设置失败')
    } finally {
      setLoading(false)
    }
  }, [serverId, isHTTPS])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    reloadCerts()
  }, [reloadCerts])

  async function openCertRequest() {
    setCertRequestOpen(true)
    setCertRequestLoading(true)
    setCertRequestError('')
    try {
      const data = await api.get<{
        serverNames: string[]
        users: { id: number; email: string; description?: string; providerCode?: string }[]
        providers: { code: string; name: string }[]
      }>(`/servers/${serverId}/https/cert-request`)
      setServerNames(data.serverNames ?? [])
      setSelectedNames(data.serverNames ?? [])
      setAcmeUsers(data.users ?? [])
      setProviders(data.providers ?? [])
      setAcmeUserId(data.users?.[0] ? String(data.users[0].id) : '')
      setUserEmail(data.users?.length ? '' : '')
      setProviderCode(data.providers?.[0]?.code || 'letsencrypt')
    } catch (err) {
      setCertRequestError(err instanceof ApiError ? err.message : '加载证书申请选项失败')
    } finally {
      setCertRequestLoading(false)
    }
  }

  async function submitCertRequest() {
    setCertRequestSubmitting(true)
    setCertRequestError('')
    try {
      const res = await api.post<{ ok: boolean; async: boolean; certRef?: { isOn: boolean; certId: number } }>(
        `/servers/${serverId}/https/cert-request`,
        {
          serverNames: selectedNames,
          userId: Number(acmeUserId) || 0,
          userEmail,
          asyncCreateCert,
          providerCode,
        },
      )
      if (!res.async && res.certRef) {
        setConfig((prev) => {
          const policy = parseObject(prev.sslPolicy)
          const certRefs = Array.isArray(policy.certRefs) ? (policy.certRefs as JsonObject[]) : []
          return { ...prev, sslPolicy: { ...policy, certRefs: [...certRefs, res.certRef] } }
        })
        setNotice('免费证书申请成功，已自动选中，保存 HTTPS 设置后生效')
      } else {
        setNotice('已创建异步证书申请任务，可在 ACME 任务中查看进度')
      }
      setCertRequestOpen(false)
      reloadCerts()
    } catch (err) {
      setCertRequestError(err instanceof ApiError ? err.message : '申请证书失败')
    } finally {
      setCertRequestSubmitting(false)
    }
  }

  if (loading) return <LoadingState />

  if (!isHTTPS) {
    const http = parseObject(config.http)
    const redirect = parseObject(config.redirectToHTTPS)
    const listen = Array.isArray(http.listen) ? (http.listen as JsonObject[]) : []
    const ports = listen.map((l) => String(l.portRange ?? '')).filter(Boolean).join(', ')
    function changeHttp(nextHttp: JsonObject) {
      setConfig((prev) => ({ ...prev, http: nextHttp }))
    }
    function changeRedirect(nextRedirect: JsonObject) {
      setConfig((prev) => ({ ...prev, redirectToHTTPS: nextRedirect }))
    }
    async function save() {
      setSaving(true)
      setError('')
      setNotice('')
      try {
        await api.put(`/servers/${serverId}/settings/http`, config)
        setNotice('HTTP 设置已保存')
        void load()
      } catch (err) {
        setError(err instanceof ApiError ? err.message : '保存失败')
      } finally {
        setSaving(false)
      }
    }
    return (
      <div className="flex flex-col gap-5">
        <Text variant="heading" size="lg" as="h2">
          HTTP
        </Text>
        {error && <ErrorBanner message={error} onRetry={load} />}
        {notice && <SuccessBanner message={notice} />}
        <div className="flex max-w-2xl flex-col gap-4 border-t border-kumo-line pt-5">
          <Switch label="启用 HTTP 监听" checked={Boolean(http.isOn)} onCheckedChange={(v) => changeHttp({ ...http, isOn: v, listen })} />
          <Input
            label="监听端口（逗号分隔）"
            value={ports}
            onChange={(e) =>
              changeHttp({
                ...http,
                listen: e.target.value
                  .split(/[,\s]+/)
                  .map((s) => s.trim())
                  .filter(Boolean)
                  .map((portRange) => ({ protocol: 'http', host: '', portRange })),
              })
            }
          />
          <Switch
            label="强制跳转到 HTTPS"
            checked={Boolean(redirect.isOn)}
            onCheckedChange={(v) => changeRedirect({ ...redirect, isOn: v })}
          />
          {Boolean(redirect.isOn) && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Input
                label="跳转状态码"
                type="number"
                value={String(redirect.status ?? 307)}
                onChange={(e) => changeRedirect({ ...redirect, status: Number(e.target.value) || 307 })}
              />
              <Input
                label="目标 Host（可选）"
                value={String(redirect.host ?? '')}
                onChange={(e) => changeRedirect({ ...redirect, host: e.target.value })}
              />
              <Input
                label="目标端口（可选）"
                type="number"
                value={String(redirect.port ?? '')}
                onChange={(e) => changeRedirect({ ...redirect, port: Number(e.target.value) || 0 })}
              />
            </div>
          )}
          <ConfigForm value={config} onChange={setConfig} fields={[]} />
          <div>
            <Button variant="primary" loading={saving} onClick={save}>
              保存设置
            </Button>
          </div>
        </div>
      </div>
    )
  }

  const https = parseObject(config.https)
  const policy = parseObject(config.sslPolicy)
  const listen = Array.isArray(https.listen) ? (https.listen as JsonObject[]) : []
  const ports = listen.map((l) => String(l.portRange ?? '')).filter(Boolean).join(', ')
  const certRefs = Array.isArray(policy.certRefs)
    ? (policy.certRefs as JsonObject[])
    : Array.isArray(policy.certs)
      ? (policy.certs as JsonObject[]).map((c) => ({ isOn: true, certId: c.id ?? 0 }))
      : []
  const selectedCertIds = certRefs
    .filter((r) => r.isOn !== false)
    .map((r) => Number(r.certId ?? 0))
    .filter((id) => id > 0)

  function changeHttps(nextHttps: JsonObject) {
    setConfig((prev) => ({ ...prev, https: nextHttps }))
  }
  function changePolicy(nextPolicy: JsonObject) {
    setConfig((prev) => ({ ...prev, sslPolicy: nextPolicy }))
  }
  function toggleCert(certId: number, checked: boolean) {
    const next = checked ? [...new Set([...selectedCertIds, certId])] : selectedCertIds.filter((id) => id !== certId)
    changePolicy({ ...policy, certRefs: next.map((id) => ({ isOn: true, certId: id })) })
  }
  async function save() {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.put(`/servers/${serverId}/settings/https`, config)
      setNotice('HTTPS 设置已保存')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }
  return (
    <div className="flex flex-col gap-5">
      <Text variant="heading" size="lg" as="h2">
        HTTPS
      </Text>
      {error && <ErrorBanner message={error} onRetry={load} />}
      {notice && <SuccessBanner message={notice} />}
      <div className="flex max-w-2xl flex-col gap-4 border-t border-kumo-line pt-5">
        <Switch label="启用 HTTPS 监听" checked={Boolean(https.isOn)} onCheckedChange={(v) => changeHttps({ ...https, isOn: v, listen })} />
        <Input
          label="监听端口（逗号分隔）"
          value={ports}
          onChange={(e) =>
            changeHttps({
              ...https,
              listen: e.target.value
                .split(/[,\s]+/)
                .map((s) => s.trim())
                .filter(Boolean)
                .map((portRange) => ({ protocol: 'https', host: '', portRange })),
            })
          }
        />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Select
            label="最低 TLS 版本"
            value={String(policy.minVersion || 'TLS 1.2')}
            onValueChange={(v) => changePolicy({ ...policy, minVersion: String(v ?? 'TLS 1.2') })}
            items={[
              { value: 'TLS 1.0', label: 'TLS 1.0' },
              { value: 'TLS 1.1', label: 'TLS 1.1' },
              { value: 'TLS 1.2', label: 'TLS 1.2' },
              { value: 'TLS 1.3', label: 'TLS 1.3' },
            ]}
          />
          <div className="flex flex-col justify-end gap-2">
            <Switch label="启用 HTTP/2" checked={Boolean(policy.http2Enabled)} onCheckedChange={(v) => changePolicy({ ...policy, http2Enabled: v })} />
            <Switch label="启用 HTTP/3" checked={Boolean(policy.http3Enabled)} onCheckedChange={(v) => changePolicy({ ...policy, http3Enabled: v })} />
          </div>
        </div>
        <Switch label="启用 OCSP Stapling" checked={Boolean(policy.ocspIsOn)} onCheckedChange={(v) => changePolicy({ ...policy, ocspIsOn: v })} />
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <Text size="sm">SSL 证书</Text>
            <Button variant="secondary" size="sm" onClick={() => void openCertRequest()}>
              申请免费证书
            </Button>
          </div>
          {certs.length === 0 ? (
            <Text variant="secondary" size="sm">
              暂无可用证书
            </Text>
          ) : (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {certs.map((cert) => (
                <Checkbox
                  key={cert.id}
                  label={cert.name}
                  checked={selectedCertIds.includes(cert.id)}
                  onCheckedChange={(checked) => toggleCert(cert.id, checked === true)}
                />
              ))}
            </div>
          )}
        </div>
        <ConfigForm value={config} onChange={setConfig} fields={[]} />
        <div>
          <Button variant="primary" loading={saving} onClick={save}>
            保存设置
          </Button>
        </div>
      </div>
      <FormDialog
        open={certRequestOpen}
        onOpenChange={setCertRequestOpen}
        title="申请免费证书"
        loading={certRequestSubmitting}
        onSubmit={() => void submitCertRequest()}
      >
        {certRequestError && <ErrorBanner message={certRequestError} />}
        {certRequestLoading ? (
          <LoadingState />
        ) : (
          <>
            <div className="flex flex-col gap-2">
              <Text size="sm">证书包含的域名 *</Text>
              {serverNames.length === 0 ? (
                <Text variant="secondary" size="sm">
                  暂无可申请证书的域名
                </Text>
              ) : (
                <div className="flex max-h-40 flex-col gap-2 overflow-y-auto">
                  {serverNames.map((name) => (
                    <Checkbox
                      key={name}
                      label={name}
                      checked={selectedNames.includes(name)}
                      onCheckedChange={(checked) =>
                        setSelectedNames((prev) =>
                          checked === true ? [...new Set([...prev, name])] : prev.filter((item) => item !== name),
                        )
                      }
                    />
                  ))}
                </div>
              )}
            </div>
            <Select
              label="证书用户"
              value={acmeUserId}
              onValueChange={(v) => setAcmeUserId(String(v ?? ''))}
              items={[
                { value: '', label: '新用户（填写邮箱）' },
                ...acmeUsers.map((user) => ({
                  value: String(user.id),
                  label: `${user.email}${user.description ? ` (${user.description})` : ''}`,
                })),
              ]}
            />
            {!acmeUserId && (
              <Input
                label="用户邮箱 *"
                type="email"
                value={userEmail}
                onChange={(e) => setUserEmail(e.target.value)}
              />
            )}
            <Switch label="异步申请证书" checked={asyncCreateCert} onCheckedChange={setAsyncCreateCert} />
            {asyncCreateCert && (
              <Select
                label="证书类型"
                value={providerCode}
                onValueChange={(v) => setProviderCode(String(v ?? 'letsencrypt'))}
                items={
                  providers.length > 0
                    ? providers.map((provider) => ({ value: provider.code, label: provider.name }))
                    : [{ value: 'letsencrypt', label: "Let's Encrypt" }]
                }
              />
            )}
          </>
        )}
      </FormDialog>
    </div>
  )
}


function ServerDNSSection() {
  const { serverId } = useServerSite()
  const [config, setConfig] = useState<JsonObject>({ dnsName: '', supportCNAME: false })
  const [domainName, setDomainName] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const data = await api.get<JsonObject>(`/servers/${serverId}/settings/dns`)
      setConfig({ dnsName: data.dnsName ?? '', supportCNAME: Boolean(data.supportCNAME) })
      setDomainName(String(data.domainName ?? ''))
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载 DNS 设置失败')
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
      await api.put(`/servers/${serverId}/settings/dns`, config)
      setNotice('DNS 设置已保存')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }

  async function regenerateCNAME() {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.post(`/servers/${serverId}/dns/regenerate-cname`)
      setNotice('CNAME 已重新生成')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '重新生成 CNAME 失败')
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <LoadingState />
  return (
    <div className="flex flex-col gap-5">
      <Text variant="heading" size="lg" as="h2">
        DNS
      </Text>
      {error && <ErrorBanner message={error} onRetry={load} />}
      {notice && <SuccessBanner message={notice} />}
      {domainName && (
        <Text variant="secondary" size="sm">
          DNS 域名: {domainName}
        </Text>
      )}
      <div className="max-w-xl border-t border-kumo-line pt-5">
        <ConfigForm
          value={config}
          onChange={setConfig}
          fields={[
            { path: 'dnsName', label: 'DNS 子域名' },
            { path: 'supportCNAME', label: '支持 CNAME 访问', type: 'switch' },
          ]}
        />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" loading={saving} onClick={save}>
          保存设置
        </Button>
        <Button variant="secondary" loading={saving} onClick={() => void regenerateCNAME()}>
          重新生成 CNAME
        </Button>
      </div>
    </div>
  )
}

function ReverseProxySection() {
  const { serverId, server, reload } = useServerSite()
  const [ref, setRef] = useState<JsonObject>({})
  const [config, setConfig] = useState<JsonObject>({})
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [originOpen, setOriginOpen] = useState(false)
  const [editingOrigin, setEditingOrigin] = useState<{ id: number; addr: string; name: string; weight: number; isOn: boolean } | null>(null)
  const [originAddrValue, setOriginAddrValue] = useState('')
  const [originName, setOriginName] = useState('')
  const [originWeight, setOriginWeight] = useState('10')
  const [originOn, setOriginOn] = useState(true)
  const [originDetectNotice, setOriginDetectNotice] = useState('')
  const [detectingOrigin, setDetectingOrigin] = useState(false)
  const [deleteOriginId, setDeleteOriginId] = useState<number | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await api.get<JsonObject>(`/servers/${serverId}/settings/reverseProxy`)
      setRef(parseObject(res.reverseProxyRef))
      setConfig(parseObject(res.reverseProxy))
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载反向代理设置失败')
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
      await api.put(`/servers/${serverId}/settings/reverseProxy`, { reverseProxyRef: ref, reverseProxy: config })
      setNotice('反向代理设置已保存')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }

  function openAdd() {
    setEditingOrigin(null)
    setOriginAddrValue('')
    setOriginName('')
    setOriginWeight('10')
    setOriginOn(true)
    setOriginDetectNotice('')
    setOriginOpen(true)
  }
  function openEdit(origin: { id: number; addr: string; name: string; weight: number; isOn: boolean }) {
    setEditingOrigin(origin)
    setOriginAddrValue(origin.addr)
    setOriginName(origin.name || '')
    setOriginWeight(String(origin.weight || 10))
    setOriginOn(origin.isOn)
    setOriginDetectNotice('')
    setOriginOpen(true)
  }
  async function detectOriginHTTPS() {
    if (detectingOrigin || !originAddrValue.trim()) return
    setDetectingOrigin(true)
    try {
      const res = await api.post<{ isOk: boolean; addr: string }>(`/servers/${serverId}/origins/detect-https`, {
        addr: originAddrValue,
      })
      if (res.isOk) {
        setOriginAddrValue((value) => {
          if (value.startsWith('http://')) return `https://${value.slice(7).replace(/:80$/, '')}`
          return value.replace(/:80$/, '')
        })
        setOriginDetectNotice('检测到源站 443 端口可用，建议使用 HTTPS 协议')
      } else {
        setOriginDetectNotice('')
      }
    } catch {
      setOriginDetectNotice('')
    } finally {
      setDetectingOrigin(false)
    }
  }
  async function toggleOrigin(originId: number, isOn: boolean) {
    setError('')
    try {
      await api.put(`/servers/${serverId}/origins/${originId}/on`, { isOn })
      void load()
      void reload()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '更新源站状态失败')
    }
  }
  async function saveOrigin() {
    setSaving(true)
    setError('')
    try {
      if (editingOrigin) {
        await api.put(`/servers/${serverId}/origins/${editingOrigin.id}`, {
          addr: originAddrValue,
          name: originName,
          weight: Number(originWeight) || 10,
          isOn: originOn,
          protocol: '',
          description: '',
          host: '',
        })
        setNotice('源站已更新')
      } else {
        await api.post(`/servers/${serverId}/origins`, {
          addr: originAddrValue,
          name: originName,
          weight: Number(originWeight) || 10,
        })
        setNotice('源站已添加')
      }
      setOriginOpen(false)
      void load()
      void reload()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存源站失败')
    } finally {
      setSaving(false)
    }
  }
  async function deleteOrigin() {
    if (deleteOriginId === null) return
    setSaving(true)
    try {
      await api.delete(`/servers/${serverId}/origins/${deleteOriginId}`)
      setDeleteOriginId(null)
      void load()
      void reload()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '删除源站失败')
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <LoadingState />

  const origins = server.origins
  return (
    <div className="flex flex-col gap-6">
      <Text variant="heading" size="lg" as="h2">
        源站
      </Text>
      {error && <ErrorBanner message={error} onRetry={load} />}
      {notice && <SuccessBanner message={notice} />}

      <div className="flex flex-col gap-3 border-t border-kumo-line pt-5">
        <div className="flex items-center justify-between">
          <Text variant="heading" as="h3">
            主要源站
          </Text>
          <Button variant="secondary" size="sm" icon={PlusIcon} onClick={openAdd}>
            添加源站
          </Button>
        </div>
        {origins.length === 0 ? (
          <Text variant="secondary" size="sm">
            尚未配置源站
          </Text>
        ) : (
          <Table>
            <Table.Header>
              <Table.Row>
                <Table.Head>地址</Table.Head>
                <Table.Head>备注</Table.Head>
                <Table.Head>权重</Table.Head>
                <Table.Head>状态</Table.Head>
                <Table.Head className="w-24">操作</Table.Head>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {origins.map((o) => (
                <Table.Row key={o.id}>
                  <Table.Cell>{o.addr}</Table.Cell>
                  <Table.Cell>{o.name || '-'}</Table.Cell>
                  <Table.Cell>{o.weight || 10}</Table.Cell>
                  <Table.Cell>
                    <Switch checked={o.isOn} onCheckedChange={(v) => void toggleOrigin(o.id, v)} />
                  </Table.Cell>
                  <Table.Cell>
                    <div className="flex items-center gap-1">
                      <IconActionButton label="修改源站" icon={PencilSimpleIcon} onClick={() => openEdit(o)} />
                      <IconActionButton label="删除源站" icon={TrashIcon} onClick={() => setDeleteOriginId(o.id)} />
                    </div>
                  </Table.Cell>
                </Table.Row>
              ))}
            </Table.Body>
          </Table>
        )}
      </div>

      <div className="flex flex-col gap-4 border-t border-kumo-line pt-5">
        <Text variant="heading" as="h3">
          反向代理设置
        </Text>
        <Switch
          label="启用反向代理"
          checked={Boolean(ref.isOn)}
          onCheckedChange={(v) => setRef({ ...ref, isOn: v })}
        />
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
            { path: 'requestURI', label: '回源 URI' },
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
            { path: 'stripPrefix', label: '去除路径前缀' },
            { path: 'autoFlush', label: '自动刷新缓冲区', type: 'switch' },
            { path: 'followRedirects', label: '回源跟随重定向', type: 'switch' },
            { path: 'retry50X', label: '50x 重试', type: 'switch' },
            { path: 'retry40X', label: '40x 重试', type: 'switch' },
            { path: 'maxConns', label: '最大并发连接数', type: 'number' },
            { path: 'maxIdleConns', label: '最大空闲连接数', type: 'number' },
            { path: 'addHeaders', label: '附加请求头', type: 'stringList' },
          ]}
        />
        <div>
          <Button variant="primary" loading={saving} onClick={save}>
            保存设置
          </Button>
        </div>
      </div>

      <FormDialog
        open={originOpen}
        onOpenChange={setOriginOpen}
        title={editingOrigin ? '修改源站' : '添加源站'}
        loading={saving}
        onSubmit={saveOrigin}
      >
        <Input
          label="源站地址 *"
          placeholder="http://10.0.0.2:8080"
          value={originAddrValue}
          onChange={(e) => setOriginAddrValue(e.target.value)}
          onBlur={() => void detectOriginHTTPS()}
        />
        {originDetectNotice && (
          <Text variant="secondary" size="xs">
            {originDetectNotice}
          </Text>
        )}
        <Input label="备注名称" value={originName} onChange={(e) => setOriginName(e.target.value)} />
        <Input label="权重" type="number" value={originWeight} onChange={(e) => setOriginWeight(e.target.value)} />
        {editingOrigin && <Switch label="启用源站" checked={originOn} onCheckedChange={setOriginOn} />}
      </FormDialog>
      <ConfirmDialog
        open={deleteOriginId !== null}
        onOpenChange={(open) => !open && setDeleteOriginId(null)}
        title="删除源站"
        description="确定要删除该源站吗？"
        confirmText="删除"
        loading={saving}
        onConfirm={deleteOrigin}
      />
    </div>
  )
}

function LocationsSection() {
  const { serverId } = useServerSite()
  const navigate = useNavigate()
  const [items, setItems] = useState<JsonObject[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [open, setOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [name, setName] = useState('')
  const [pattern, setPattern] = useState('/')
  const [patternType, setPatternType] = useState('1')
  const [description, setDescription] = useState('')
  const [isBreak, setIsBreak] = useState(false)
  const [caseInsensitive, setCaseInsensitive] = useState(false)
  const [reverse, setReverse] = useState(false)
  const [domains, setDomains] = useState('')
  const [deleteTarget, setDeleteTarget] = useState<number | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await api.get<{ locations?: JsonObject[] }>(`/servers/${serverId}/locations`)
      setItems(Array.isArray(res.locations) ? res.locations : [])
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载路由规则失败')
    } finally {
      setLoading(false)
    }
  }, [serverId])

  useEffect(() => {
    void load()
  }, [load])

  async function create() {
    setSaving(true)
    setError('')
    try {
      await api.post(`/servers/${serverId}/locations`, {
        name,
        pattern,
        patternType: Number(patternType) || 1,
        description,
        isBreak,
        isCaseInsensitive: caseInsensitive,
        isReverse: reverse,
        domains: domains
          .split(/[\n,]+/)
          .map((s) => s.trim())
          .filter(Boolean),
      })
      setOpen(false)
      setName('')
      setPattern('/')
      setDescription('')
      setDomains('')
      setNotice('路由规则已创建')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '创建路由规则失败')
    } finally {
      setSaving(false)
    }
  }
  async function remove() {
    if (deleteTarget === null) return
    setSaving(true)
    try {
      await api.delete(`/servers/${serverId}/locations/${deleteTarget}`)
      setDeleteTarget(null)
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '删除路由规则失败')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-between">
        <Text variant="heading" size="lg" as="h2">
          路由规则
        </Text>
        <Button variant="secondary" size="sm" icon={PlusIcon} onClick={() => setOpen(true)}>
          添加规则
        </Button>
      </div>
      {error && <ErrorBanner message={error} onRetry={load} />}
      {notice && <SuccessBanner message={notice} />}
      {loading ? (
        <LoadingState />
      ) : items.length === 0 ? (
        <Text variant="secondary" size="sm">
          尚未配置路由规则
        </Text>
      ) : (
        <div className="border-t border-kumo-line pt-4">
          <Table>
            <Table.Header>
              <Table.Row>
                <Table.Head>名称</Table.Head>
                <Table.Head>匹配规则</Table.Head>
                <Table.Head>状态</Table.Head>
                <Table.Head className="w-28">操作</Table.Head>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {items.map((item) => {
                const id = Number(item.id)
                return (
                  <Table.Row
                    key={id}
                    className="cursor-pointer"
                    onClick={() => navigate(`/servers/${serverId}/locations/${id}/settings/basic`)}
                  >
                    <Table.Cell>{String(item.name || '-')}</Table.Cell>
                    <Table.Cell>
                      <Text size="sm">{String(item.pattern || '-')}</Text>
                    </Table.Cell>
                    <Table.Cell>
                      <Badge variant={item.isOn === false ? 'secondary' : 'success'}>
                        {item.isOn === false ? '停用' : '启用'}
                      </Badge>
                    </Table.Cell>
                    <Table.Cell onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center gap-1">
                        <IconActionButton
                          label="设置路由规则"
                          icon={PencilSimpleIcon}
                          onClick={() => navigate(`/servers/${serverId}/locations/${id}/settings/basic`)}
                        />
                        <IconActionButton label="删除路由规则" icon={TrashIcon} onClick={() => setDeleteTarget(id)} />
                      </div>
                    </Table.Cell>
                  </Table.Row>
                )
              })}
            </Table.Body>
          </Table>
        </div>
      )}

      <FormDialog open={open} onOpenChange={setOpen} title="添加路由规则" loading={saving} onSubmit={create}>
        <Input label="名称" value={name} onChange={(e) => setName(e.target.value)} />
        <Select
          label="匹配类型"
          value={patternType}
          onValueChange={(v) => setPatternType(String(v ?? '1'))}
          items={[
            { value: '1', label: '匹配前缀' },
            { value: '2', label: '精准匹配' },
            { value: '3', label: '正则表达式匹配' },
            { value: '4', label: '匹配后缀' },
          ]}
        />
        <Input label="匹配路径 *" value={pattern} onChange={(e) => setPattern(e.target.value)} />
        <Input label="描述" value={description} onChange={(e) => setDescription(e.target.value)} />
        <Textarea
          label="限定域名（每行一个，可选）"
          rows={3}
          value={domains}
          onChange={(e) => setDomains(e.target.value)}
        />
        <Switch label="忽略大小写" checked={caseInsensitive} onCheckedChange={setCaseInsensitive} />
        <Switch label="反向匹配" checked={reverse} onCheckedChange={setReverse} />
        <Switch label="匹配后终止向下匹配" checked={isBreak} onCheckedChange={setIsBreak} />
      </FormDialog>
      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="删除路由规则"
        description="确定要删除该路由规则吗？"
        confirmText="删除"
        loading={saving}
        onConfirm={remove}
      />
    </div>
  )
}

interface HeaderEntry {
  ref?: JsonObject
  config?: JsonObject
}

interface HeaderPolicySide {
  ref?: JsonObject
  policy?: JsonObject
  headers?: HeaderEntry[]
}

function HeaderCorsEditor({
  cors,
  saving,
  onSave,
}: {
  cors: JsonObject
  saving: boolean
  onSave: (next: JsonObject) => void
}) {
  const [value, setValue] = useState<JsonObject>(cors)
  useEffect(() => setValue(cors), [cors])
  return (
    <details className="border-t border-kumo-line pt-4">
      <summary className="cursor-pointer text-sm text-kumo-subtle">CORS 配置</summary>
      <div className="mt-3 flex max-w-xl flex-col gap-3">
        <ConfigForm
          value={value}
          onChange={setValue}
          fields={[
            { path: 'isOn', label: '启用 CORS', type: 'switch' },
            { path: 'allowOrigin', label: '允许的 Origin' },
            { path: 'allowMethods', label: '允许的方法', type: 'stringList' },
            { path: 'requestHeaders', label: '允许的请求头', type: 'stringList' },
            { path: 'exposeHeaders', label: '暴露的响应头', type: 'stringList' },
            { path: 'allowCredentials', label: '允许凭据', type: 'switch' },
            { path: 'maxAge', label: '预检缓存秒数', type: 'number' },
          ]}
          jsonRows={6}
        />
        <div>
          <Button variant="primary" size="sm" loading={saving} onClick={() => onSave(value)}>
            保存 CORS
          </Button>
        </div>
      </div>
    </details>
  )
}

function HeadersSection() {
  const { serverId } = useServerSite()
  const [payload, setPayload] = useState<{ request?: HeaderPolicySide; response?: HeaderPolicySide }>({})
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [addKind, setAddKind] = useState<'request' | 'response' | null>(null)
  const [headerName, setHeaderName] = useState('')
  const [headerValue, setHeaderValue] = useState('')
  const [deleteName, setDeleteName] = useState('')
  const [deleteKind, setDeleteKind] = useState<'request' | 'response'>('request')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const data = await api.get<{ request?: HeaderPolicySide; response?: HeaderPolicySide }>(`/servers/${serverId}/settings/headers`)
      setPayload(data)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载 HTTP Headers 失败')
    } finally {
      setLoading(false)
    }
  }, [serverId])

  useEffect(() => {
    void load()
  }, [load])

  async function saveRefs(kind: 'request' | 'response', nextRef: JsonObject) {
    const current = payload[kind]
    const nextPayload = { ...payload, [kind]: { ...current, ref: nextRef } }
    setSaving(true)
    setError('')
    try {
      await api.put(`/servers/${serverId}/settings/headers`, nextPayload)
      setNotice('Header 启用状态已保存')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }

  async function addHeader() {
    if (!addKind) return
    setSaving(true)
    setError('')
    try {
      await api.post(`/servers/${serverId}/headers/${addKind}/set`, { name: headerName, value: headerValue })
      setAddKind(null)
      setHeaderName('')
      setHeaderValue('')
      setNotice('Header 已添加')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '添加 Header 失败')
    } finally {
      setSaving(false)
    }
  }
  async function deleteSetHeader(kind: 'request' | 'response', headerId: number) {
    try {
      await api.delete(`/servers/${serverId}/headers/${kind}/set/${headerId}`)
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '删除 Header 失败')
    }
  }
  async function addDeleteHeader() {
    setSaving(true)
    setError('')
    try {
      await api.post(`/servers/${serverId}/headers/${deleteKind}/delete`, { name: deleteName })
      setDeleteName('')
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
      await api.delete(`/servers/${serverId}/headers/${kind}/delete`, { name })
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '操作失败')
    }
  }
  async function saveCors(kind: 'request' | 'response', cors: JsonObject) {
    setSaving(true)
    setError('')
    try {
      await api.put(`/servers/${serverId}/headers/${kind}/cors`, { cors })
      setNotice('CORS 配置已保存')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存失败')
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
    return (
      <section className="flex flex-col gap-4 border-t border-kumo-line pt-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Text variant="heading" as="h3">
            {title}
          </Text>
          <Button variant="secondary" size="sm" icon={PlusIcon} onClick={() => setAddKind(kind)}>
            添加 Header
          </Button>
        </div>
        <Switch
          label="启用该组 Header 策略"
          checked={Boolean(ref.isOn)}
          onCheckedChange={(v) => void saveRefs(kind, { ...ref, isOn: v })}
        />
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
                <Table.Head className="w-20">操作</Table.Head>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {headers.map((h, index) => {
                const id = Number(h.ref?.headerId ?? h.config?.id)
                return (
                  <Table.Row key={`${id}-${index}`}>
                    <Table.Cell>{String(h.config?.name ?? '-')}</Table.Cell>
                    <Table.Cell>{String(h.config?.value ?? '')}</Table.Cell>
                    <Table.Cell>
                      <IconActionButton
                        label="删除 Header"
                        icon={TrashIcon}
                        onClick={() => void deleteSetHeader(kind, id)}
                      />
                    </Table.Cell>
                  </Table.Row>
                )
              })}
            </Table.Body>
          </Table>
        )}
        <div className="flex flex-col gap-2">
          <Text size="sm">删除响应/请求 Header</Text>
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
            <Input
              aria-label="要删除的 Header 名称"
              placeholder="Header 名称"
              value={deleteKind === kind ? deleteName : ''}
              onChange={(e) => {
                setDeleteKind(kind)
                setDeleteName(e.target.value)
              }}
              className="w-52"
            />
            <Button
              variant="secondary"
              size="sm"
              loading={saving}
              onClick={() => {
                setDeleteKind(kind)
                void addDeleteHeader()
              }}
            >
              添加删除规则
            </Button>
          </div>
        </div>
        <HeaderCorsEditor cors={parseObject(policy.cors)} saving={saving} onSave={(next) => void saveCors(kind, next)} />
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
        open={addKind !== null}
        onOpenChange={(open) => !open && setAddKind(null)}
        title={addKind === 'request' ? '添加请求 Header' : '添加响应 Header'}
        loading={saving}
        onSubmit={addHeader}
      >
        <Input label="名称 *" value={headerName} onChange={(e) => setHeaderName(e.target.value)} />
        <Input label="值" value={headerValue} onChange={(e) => setHeaderValue(e.target.value)} />
      </FormDialog>
    </div>
  )
}

function DeleteSection() {
  const { serverId, server } = useServerSite()
  const navigate = useNavigate()
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function remove() {
    setSaving(true)
    setError('')
    try {
      await api.delete(`/servers/${serverId}`)
      navigate('/servers', { replace: true })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '删除网站失败')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <Text variant="heading" size="lg" as="h2">
        删除网站
      </Text>
      {error && <ErrorBanner message={error} />}
      <Text variant="secondary" size="sm">
        删除后该网站的所有配置将被移除，此操作不可恢复
      </Text>
      <div className="border-t border-kumo-line pt-5">
        <Button variant="destructive" onClick={() => setConfirmOpen(true)}>
          删除网站「{server.name}」
        </Button>
      </div>
      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="删除网站"
        description={`确定要删除网站「${server.name}」吗？`}
        confirmText="删除"
        loading={saving}
        onConfirm={remove}
      />
    </div>
  )
}

export function ServerSettingsPage() {
  const { section = 'basic' } = useParams()
  return <SectionsPage section={section} />
}
