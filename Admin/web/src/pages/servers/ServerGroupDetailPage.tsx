import { Badge } from '@cloudflare/kumo/components/badge'
import { Button } from '@cloudflare/kumo/components/button'
import { Input } from '@cloudflare/kumo/components/input'
import { Switch } from '@cloudflare/kumo/components/switch'
import { Text } from '@cloudflare/kumo/components/text'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ApiError, api } from '@/api/client'
import { ConfigForm, parseObject } from '@/components/ConfigForm'
import { DetailPageFrame, DetailSidebar, type SideNavGroup } from '@/components/DetailSidebar'
import { GenericConfigSection } from '@/components/GenericConfigSection'
import { ErrorBanner, LoadingState, SuccessBanner } from '@/components/common'
import { SERVER_SECTION_META } from './ServerSettingsPage'
import { GroupCacheTaskSection, GroupWAFSection } from './ServerGroupExtraSections'
import { WebSocketSection } from './ServerFeatureSections'

type JsonObject = Record<string, unknown>

interface GroupDetail {
  id: number
  name: string
  countServers: number
  configInfo: JsonObject
}

function GroupOverview({ groupId, onNameChange }: { groupId: string; onNameChange: (name: string) => void }) {
  const [group, setGroup] = useState<GroupDetail | null>(null)
  const [name, setName] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const data = await api.get<GroupDetail>(`/servers/groups/${groupId}`)
      setGroup(data)
      setName(data.name)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载分组失败')
    } finally {
      setLoading(false)
    }
  }, [groupId])
  useEffect(() => {
    void load()
  }, [load])

  async function save() {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.put(`/servers/groups/${groupId}`, { name })
      setNotice('分组名称已保存')
      onNameChange(name)
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }

  if (loading && !group) return <LoadingState />
  const info = parseObject(group?.configInfo)
  return (
    <div className="flex flex-col gap-5">
      <Text variant="heading" size="lg" as="h2">
        分组概述
      </Text>
      {error && <ErrorBanner message={error} onRetry={load} />}
      {notice && <SuccessBanner message={notice} />}
      {group && (
        <>
          <div className="flex max-w-xl flex-col gap-4 border-t border-kumo-line pt-5">
            <Input label="分组名称" value={name} onChange={(e) => setName(e.target.value)} />
            <Text variant="secondary" size="sm">
              关联网站数：{group.countServers}
            </Text>
            <div>
              <Button variant="primary" loading={saving} onClick={save}>
                保存分组
              </Button>
            </div>
          </div>
          <section className="flex flex-col gap-3 border-t border-kumo-line pt-5">
            <Text variant="heading" as="h3">
              已配置的全局设置
            </Text>
            <div className="flex flex-wrap gap-1.5">
              {Object.entries(info)
                .filter(([, value]) => value === true)
                .map(([key]) => (
                  <Badge key={key} variant="secondary">
                    {key}
                  </Badge>
                ))}
            </div>
          </section>
        </>
      )}
    </div>
  )
}

function GroupReverseProxy({ groupId, protocol }: { groupId: string; protocol: 'http' | 'tcp' | 'udp' }) {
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
      const data = await api.get<JsonObject>(`/servers/groups/${groupId}/reverse-proxy/${protocol}`)
      setRef(parseObject(data.reverseProxyRef))
      setConfig(parseObject(data.reverseProxy))
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载反向代理设置失败')
    } finally {
      setLoading(false)
    }
  }, [groupId, protocol])
  useEffect(() => {
    void load()
  }, [load])

  async function save() {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.put(`/servers/groups/${groupId}/reverse-proxy/${protocol}`, { reverseProxyRef: ref, reverseProxy: config })
      setNotice('分组反向代理设置已保存')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <LoadingState />
  const label = protocol === 'http' ? 'HTTP 反向代理' : protocol === 'tcp' ? 'TCP 反向代理' : 'UDP 反向代理'
  return (
    <div className="flex flex-col gap-5">
      <Text variant="heading" size="lg" as="h2">
        {label}
      </Text>
      {error && <ErrorBanner message={error} onRetry={load} />}
      {notice && <SuccessBanner message={notice} />}
      <div className="flex max-w-xl flex-col gap-4 border-t border-kumo-line pt-5">
        <Switch label="优先使用分组设置" checked={Boolean(ref.isPrior)} onCheckedChange={(v) => setRef({ ...ref, isPrior: v })} />
        <Switch label="启用分组反向代理配置" checked={Boolean(ref.isOn)} onCheckedChange={(v) => setRef({ ...ref, isOn: v })} />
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
            { path: 'autoFlush', label: '自动刷新', type: 'switch' },
            { path: 'followRedirects', label: '回源跟随重定向', type: 'switch' },
          ]}
        />
        <div>
          <Button variant="primary" loading={saving} onClick={save}>
            保存设置
          </Button>
        </div>
      </div>
    </div>
  )
}

export function ServerGroupDetailPage() {
  const { groupId = '', section = 'overview' } = useParams()
  const navigate = useNavigate()
  const [groupName, setGroupName] = useState(`分组 #${groupId}`)

  useEffect(() => {
    if (section === 'overview') {
      api
        .get<GroupDetail>(`/servers/groups/${groupId}`)
        .then((data) => setGroupName(data.name))
        .catch(() => {})
    }
  }, [groupId, section])

  const base = `/servers/groups/${groupId}`
  const groups: SideNavGroup[] = [
    {
      title: '分组',
      items: [
        { label: '概述', to: base, end: true },
        { label: 'HTTP 反向代理', to: `${base}/settings/httpReverseProxy` },
        { label: 'TCP 反向代理', to: `${base}/settings/tcpReverseProxy` },
        { label: 'UDP 反向代理', to: `${base}/settings/udpReverseProxy` },
      ],
    },
    {
      title: '通用设置',
      items: [
        { label: '客户端 IP', to: `${base}/settings/remoteAddr` },
        { label: 'WAF', to: `${base}/settings/waf` },
        { label: 'WAF 规则分组', to: `${base}/waf/groups` },
        { label: 'WAF IP 管理', to: `${base}/waf/ipadmin` },
        { label: '缓存', to: `${base}/settings/cache` },
        { label: '刷新缓存', to: `${base}/settings/cachePurge` },
        { label: '预热缓存', to: `${base}/settings/cacheFetch` },
        { label: '压缩', to: `${base}/settings/compression` },
        { label: '字符编码', to: `${base}/settings/charset` },
        { label: '访问日志', to: `${base}/settings/accessLog` },
        { label: '统计', to: `${base}/settings/stat` },
        { label: '页面', to: `${base}/settings/pages` },
        { label: '请求限制', to: `${base}/settings/requestLimit` },
        { label: 'WebP', to: `${base}/settings/webp` },
        { label: 'WebSocket', to: `${base}/settings/websocket` },
        { label: 'HTTP Headers', to: `${base}/settings/headers` },
        { label: '静态资源', to: `${base}/settings/web` },
      ],
    },
    { title: '其他', items: [{ label: '返回网站分组', to: '/servers/groups' }] },
  ]

  const meta = SERVER_SECTION_META[section]
  const protocol = section === 'httpReverseProxy' ? 'http' : section === 'tcpReverseProxy' ? 'tcp' : section === 'udpReverseProxy' ? 'udp' : null

  return (
    <DetailPageFrame
      sidebar={
        <DetailSidebar
          backTo="/servers/groups"
          backLabel="返回网站分组"
          title={groupName}
          subtitle="分组全局设置"
          groups={groups}
        />
      }
    >
      {section === 'overview' && <GroupOverview groupId={groupId} onNameChange={setGroupName} />}
      {protocol && <GroupReverseProxy groupId={groupId} protocol={protocol} />}
      {section === 'waf' && <GroupWAFSection groupId={groupId} />}
      {section === 'cachePurge' && <GroupCacheTaskSection groupId={groupId} kind="purge" />}
      {section === 'cacheFetch' && <GroupCacheTaskSection groupId={groupId} kind="fetch" />}
      {section === 'websocket' && <WebSocketSection baseUrl={`/servers/groups/${groupId}`} />}
      {section === 'headers' && (
        <GenericConfigSection
          title="HTTP Headers"
          getUrl={`/servers/groups/${groupId}/settings/headers`}
          putUrl={`/servers/groups/${groupId}/settings/headers`}
          fields={[]}
          loadConfig={(data) => ({
            request: parseObject(parseObject(data.request).ref),
            response: parseObject(parseObject(data.response).ref),
          })}
          buildBody={(config) => ({
            request: { ref: parseObject(config.request) },
            response: { ref: parseObject(config.response) },
          })}
        />
      )}
      {!protocol && section !== 'headers' && section !== 'overview' && section !== 'waf' && section !== 'cachePurge' && section !== 'cacheFetch' && section !== 'websocket' && meta && (
        <GenericConfigSection
          title={meta.title}
          description={meta.description}
          getUrl={`/servers/groups/${groupId}/settings/${section}`}
          putUrl={`/servers/groups/${groupId}/settings/${section}`}
          fields={meta.fields}
          loadConfig={meta.load}
          buildBody={meta.build}
        />
      )}
      {!protocol && section !== 'headers' && section !== 'overview' && section !== 'waf' && section !== 'cachePurge' && section !== 'cacheFetch' && section !== 'websocket' && !meta && (
        <div className="flex flex-col gap-3">
          <Text variant="heading" size="lg" as="h2">
            未找到页面
          </Text>
          <Button variant="secondary" onClick={() => navigate(base)}>
            返回概述
          </Button>
        </div>
      )}
    </DetailPageFrame>
  )
}
