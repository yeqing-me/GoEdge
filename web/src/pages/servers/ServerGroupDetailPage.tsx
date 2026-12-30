import { Badge } from '@cloudflare/kumo/components/badge'
import { Button } from '@cloudflare/kumo/components/button'
import { Input } from '@cloudflare/kumo/components/input'
import { Switch } from '@cloudflare/kumo/components/switch'
import { Table } from '@/components/common/Table'
import { Text } from '@cloudflare/kumo/components/text'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ApiError, api, type PagedResult } from '@/api/client'
import { ConfigForm, parseObject } from '@/components/ConfigForm'
import { DetailPageFrame, DetailSidebar, type SideNavGroup } from '@/components/DetailSidebar'
import { GenericConfigSection } from '@/components/GenericConfigSection'
import { HeadersPolicyEditor } from '@/components/HeadersPolicyEditor'
import { ReverseProxyOriginsEditor } from '@/components/ReverseProxyOriginsEditor'
import { ErrorBanner, LoadingState, PaginationBar, SuccessBanner } from '@/components/common'
import { SERVER_SECTION_META } from './ServerSettingsPage'
import { GroupCacheTaskSection, GroupWAFSection } from './ServerGroupExtraSections'
import { WebSocketSection } from './ServerFeatureSections'
import { WebPagesSection } from './WebAccessPagesSections'

type JsonObject = Record<string, unknown>

interface GroupServerItem {
  id: number
  name: string
  isOn?: boolean
  type?: string
  clusterName?: string
  domains?: string[]
  isAuditing?: boolean
}

interface GroupDetail {
  id: number
  name: string
  countServers: number
  configInfo: JsonObject
}

function GroupOverview({ groupId, onNameChange }: { groupId: string; onNameChange: (name: string) => void }) {
  const [group, setGroup] = useState<GroupDetail | null>(null)
  const [name, setName] = useState('')
  const navigate = useNavigate()
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [servers, setServers] = useState<PagedResult<GroupServerItem> | null>(null)
  const [serverKeyword, setServerKeyword] = useState('')
  const [serverSearch, setServerSearch] = useState('')
  const [serverPage, setServerPage] = useState(1)
  const [serverPageSize, setServerPageSize] = useState(10)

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

  useEffect(() => {
    api
      .get<PagedResult<GroupServerItem>>('/servers', {
        groupId,
        keyword: serverKeyword,
        page: serverPage,
        size: serverPageSize,
      })
      .then(setServers)
      .catch(() => {})
  }, [groupId, serverKeyword, serverPage, serverPageSize])

  async function save() {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.put(`/servers/groups/${groupId}`, { name })
      setNotice('保存成功')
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
          <section className="flex flex-col gap-3 border-t border-kumo-line pt-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Text variant="heading" as="h3">
                关联网站
              </Text>
              <form
                className="flex items-center gap-2"
                onSubmit={(e) => {
                  e.preventDefault()
                  setServerPage(1)
                  setServerKeyword(serverSearch.trim())
                }}
              >
                <Input
                  placeholder="搜索网站名称或域名..."
                  aria-label="搜索网站"
                  value={serverSearch}
                  onChange={(e) => setServerSearch(e.target.value)}
                  className="w-52"
                />
                <Button type="submit" variant="secondary" size="sm">
                  搜索
                </Button>
              </form>
            </div>
            {!servers || servers.items.length === 0 ? (
              <Text variant="secondary" size="sm">
                暂无关联网站
              </Text>
            ) : (
              <Table
                footer={
                  <PaginationBar
                    page={servers.page}
                    perPage={servers.size}
                    total={servers.total}
                    onPageChange={setServerPage}
                    onPerPageChange={(size) => {
                      setServerPageSize(size)
                      setServerPage(1)
                    }}
                  />
                }
              >
                <Table.Header>
                  <Table.Row>
                    <Table.Head>网站名称</Table.Head>
                    <Table.Head>域名</Table.Head>
                    <Table.Head>集群</Table.Head>
                    <Table.Head>状态</Table.Head>
                  </Table.Row>
                </Table.Header>
                <Table.Body>
                  {servers.items.map((server) => (
                    <Table.Row
                      key={server.id}
                      className="cursor-pointer"
                      onClick={() => navigate(`/servers/${server.id}`)}
                    >
                      <Table.Cell>
                        <Text size="sm">{server.name}</Text>
                      </Table.Cell>
                      <Table.Cell>
                        <div className="flex flex-wrap gap-1">
                          {(server.domains ?? []).slice(0, 3).map((domain) => (
                            <Badge key={domain} variant="secondary">
                              {domain}
                            </Badge>
                          ))}
                          {(server.domains?.length ?? 0) > 3 && (
                            <Badge variant="secondary">+{(server.domains?.length ?? 0) - 3}</Badge>
                          )}
                        </div>
                      </Table.Cell>
                      <Table.Cell>{server.clusterName || '-'}</Table.Cell>
                      <Table.Cell>
                        {server.isAuditing ? (
                          <Badge variant="beta">审核中</Badge>
                        ) : (
                          <Badge variant={server.isOn === false ? 'secondary' : 'success'}>
                            {server.isOn === false ? '停用' : '启用'}
                          </Badge>
                        )}
                      </Table.Cell>
                    </Table.Row>
                  ))}
                </Table.Body>
              </Table>
            )}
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
      setNotice('保存成功')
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
      {protocol === 'http' && <ReverseProxyOriginsEditor reverseProxyId={Number(config.id) || 0} protocol="http" />}
      {protocol !== 'http' && <ReverseProxyOriginsEditor reverseProxyId={Number(config.id) || 0} protocol={protocol} />}
      <div className="flex max-w-xl flex-col gap-4 border-t border-kumo-line pt-5">
        <div className="flex flex-col gap-1">
          <Switch label="优先使用分组设置" checked={Boolean(ref.isPrior)} onCheckedChange={(v) => setRef({ ...ref, isPrior: v })} />
          <Text variant="secondary" size="xs">打开后可以覆盖父级或子级配置。</Text>
        </div>
        <div className="flex flex-col gap-1">
          <Switch label="启用分组反向代理配置" checked={Boolean(ref.isOn)} onCheckedChange={(v) => setRef({ ...ref, isOn: v })} />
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
        { label: 'WAF IP管理', to: `${base}/waf/ipadmin` },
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
      {section === 'headers' && <HeadersPolicyEditor baseUrl={`/servers/groups/${groupId}`} />}
      {section === 'pages' && <WebPagesSection baseUrl={`/servers/groups/${groupId}`} />}
      {!protocol && section !== 'headers' && section !== 'overview' && section !== 'waf' && section !== 'cachePurge' && section !== 'cacheFetch' && section !== 'websocket' && section !== 'pages' && meta && (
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
      {!protocol && section !== 'headers' && section !== 'overview' && section !== 'waf' && section !== 'cachePurge' && section !== 'cacheFetch' && section !== 'websocket' && section !== 'pages' && !meta && (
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
