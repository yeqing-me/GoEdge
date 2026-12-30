import { Button } from '@cloudflare/kumo/components/button'
import { Checkbox } from '@cloudflare/kumo/components/checkbox'
import { Input, Textarea } from '@cloudflare/kumo/components/input'
import { Label } from '@cloudflare/kumo/components/label'
import { LayerCard } from '@cloudflare/kumo/components/layer-card'
import { Select } from '@cloudflare/kumo/components/select'
import { Switch } from '@cloudflare/kumo/components/switch'
import { Text } from '@cloudflare/kumo/components/text'
import { ArrowLeft as ArrowLeftIcon, Plus as PlusIcon, Trash2 as TrashIcon } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { ApiError, api, type PagedResult } from '@/api/client'
import { ErrorBanner, IconActionButton, PageHeader } from '@/components/common'

interface OptionItem {
  id: number
  name: string
}

interface CertItem {
  id: number
  name: string
}

interface OriginInput {
  proto: 'http' | 'https'
  host: string
  port: string
}

export function ServerCreatePage() {
  const navigate = useNavigate()
  const [clusters, setClusters] = useState<OptionItem[]>([])
  const [groups, setGroups] = useState<OptionItem[]>([])
  const [users, setUsers] = useState<OptionItem[]>([])
  const [certs, setCerts] = useState<CertItem[]>([])
  const [name, setName] = useState('')
  const [clusterId, setClusterId] = useState('')
  const [userId, setUserId] = useState('0')
  const [groupIds, setGroupIds] = useState<number[]>([])
  const [type, setType] = useState('httpProxy')
  const [domainsText, setDomainsText] = useState('')
  const [origins, setOrigins] = useState<OriginInput[]>([{ proto: 'http', host: '', port: '80' }])
  const [description, setDescription] = useState('')
  const [webRoot, setWebRoot] = useState('')
  const [enableHttp, setEnableHttp] = useState(true)
  const [httpHost, setHttpHost] = useState('')
  const [httpPort, setHttpPort] = useState('80')
  const [enableHttps, setEnableHttps] = useState(false)
  const [httpsHost, setHttpsHost] = useState('')
  const [httpsPort, setHttpsPort] = useState('443')
  const [certIds, setCertIds] = useState<number[]>([])
  const [enableTcp, setEnableTcp] = useState(true)
  const [tcpHost, setTcpHost] = useState('')
  const [tcpPort, setTcpPort] = useState('80')
  const [enableTls, setEnableTls] = useState(false)
  const [tlsHost, setTlsHost] = useState('')
  const [tlsPort, setTlsPort] = useState('443')
  const [tlsCertIds, setTlsCertIds] = useState<number[]>([])
  const [enableUdp, setEnableUdp] = useState(true)
  const [udpHost, setUdpHost] = useState('')
  const [udpPort, setUdpPort] = useState('80')
  const [accessLogIsOn, setAccessLogIsOn] = useState(true)
  const [websocketIsOn, setWebsocketIsOn] = useState(true)
  const [cacheIsOn, setCacheIsOn] = useState(true)
  const [wafIsOn, setWafIsOn] = useState(false)
  const [remoteAddrIsOn, setRemoteAddrIsOn] = useState(false)
  const [statIsOn, setStatIsOn] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    api
      .get<PagedResult<OptionItem>>('/clusters', { page: 1, size: 100 })
      .then((res) => {
        setClusters(res.items)
        if (res.items.length > 0) {
          setClusterId(String(res.items[0].id))
        }
      })
      .catch(() => {})
    api
      .get<PagedResult<CertItem>>('/servers/certs', { page: 1, size: 200, type: 'available' })
      .then((res) => setCerts(res.items))
      .catch(() => {})
    api
      .get<{ items: OptionItem[] }>('/servers/groups')
      .then((res) => setGroups(res.items ?? []))
      .catch(() => {})
    api
      .get<{ items: OptionItem[] }>('/servers/users/options')
      .then((res) => setUsers(res.items ?? []))
      .catch(() => {})
  }, [])

  useEffect(() => {
    if (type === 'tcpProxy') {
      setEnableTcp(true)
      setEnableUdp(false)
    } else if (type === 'udpProxy') {
      setEnableUdp(true)
      setEnableTcp(false)
    } else {
      setEnableHttp(true)
      setEnableTcp(false)
      setEnableUdp(false)
    }
  }, [type])

  function toggleCert(list: number[], setList: (next: number[]) => void, id: number, checked: boolean) {
    setList(checked ? [...new Set([...list, id])] : list.filter((item) => item !== id))
  }

  function updateOrigin(index: number, patch: Partial<OriginInput>) {
    setOrigins((prev) => prev.map((item, i) => (i === index ? { ...item, ...patch } : item)))
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')

    const isHTTP = type === 'httpProxy' || type === 'httpWeb'
    const cleanOrigins: { addr: string; proto: string }[] = []
    if (type !== 'httpWeb') {
      for (const origin of origins) {
        const trimmedHost = origin.host.trim()
        if (!trimmedHost) continue
        const portNum = Number(origin.port)
        if (!Number.isInteger(portNum) || portNum < 1 || portNum > 65535) {
          setError('源站端口必须为 1-65535 之间的整数')
          return
        }
        cleanOrigins.push({ addr: `${origin.proto}://${trimmedHost}:${portNum}`, proto: origin.proto })
      }
    }
    for (const [label, raw] of [
      ['HTTP 端口', httpPort],
      ['HTTPS 端口', httpsPort],
      ['TCP 端口', tcpPort],
      ['TLS 端口', tlsPort],
      ['UDP 端口', udpPort],
    ] as const) {
      const portNum = Number(raw)
      if (raw && (!Number.isInteger(portNum) || portNum < 1 || portNum > 65535)) {
        setError(`${label}必须为 1-65535 之间的整数`)
        return
      }
    }

    setSubmitting(true)
    try {
      const domains = domainsText
        .split(/[\n,]+/)
        .map((s) => s.trim())
        .filter(Boolean)
      const payload: Record<string, unknown> = {
        name,
        clusterId: Number(clusterId) || 0,
        userId: Number(userId) || 0,
        groupIds,
        type,
        domains,
        origins: cleanOrigins,
        originProto: cleanOrigins[0]?.proto || 'http',
        originAddr: cleanOrigins[0]?.addr || '',
        description,
        webRoot,
      }
      if (isHTTP) {
        payload.enableHttp = enableHttp
        payload.httpHost = httpHost
        payload.httpPort = Number(httpPort) || 80
        payload.enableHttps = enableHttps
        payload.httpsHost = httpsHost
        payload.httpsPort = Number(httpsPort) || 443
        payload.certIds = certIds
        payload.accessLogIsOn = accessLogIsOn
        payload.websocketIsOn = websocketIsOn
        payload.cacheIsOn = cacheIsOn
        payload.wafIsOn = wafIsOn
        payload.remoteAddrIsOn = remoteAddrIsOn
        payload.statIsOn = statIsOn
      } else if (type === 'tcpProxy') {
        payload.enableTcp = enableTcp
        payload.tcpHost = tcpHost
        payload.tcpPort = Number(tcpPort) || 80
        payload.enableTls = enableTls
        payload.tlsHost = tlsHost
        payload.tlsPort = Number(tlsPort) || 443
        payload.tlsCertIds = tlsCertIds
      } else if (type === 'udpProxy') {
        payload.enableUdp = enableUdp
        payload.udpHost = udpHost
        payload.udpPort = Number(udpPort) || 80
      }
      const res = await api.post<{ id: number }>('/servers', payload)
      navigate(`/servers/${res.id}`, { replace: true })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '创建网站失败')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <PageHeader
        back={
          <Button variant="ghost" size="sm" icon={ArrowLeftIcon} onClick={() => navigate('/servers')}>
            返回网站列表
          </Button>
        }
        title="创建网站"
        description="配置域名、源站地址与网站类型"
      />

      {error && <ErrorBanner message={error} />}

      <LayerCard className="p-6">
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          {users.length > 0 && (
            <div className="flex flex-col gap-1">
              <Select
                label="所属用户"
                value={userId}
                onValueChange={(v) => setUserId(String(v ?? '0'))}
                items={[{ value: '0', label: '不指定用户' }, ...users.map((u) => ({ value: String(u.id), label: u.name }))]}
              />
              <Text variant="secondary" size="xs">当前网站所属平台用户。</Text>
            </div>
          )}
          {clusters.length !== 1 && (
            <div className="flex flex-col gap-1">
              <Select
                label="部署集群 *"
                value={clusterId}
                onValueChange={(v) => setClusterId(String(v ?? ''))}
                items={clusters.map((c) => ({ value: String(c.id), label: c.name }))}
              />
              <Text variant="secondary" size="xs">当前网站将会部署到所选集群的节点上。</Text>
            </div>
          )}
          <div className="flex flex-col gap-1">
            <Select
              label="网站类型"
              value={type}
              onValueChange={(v) => setType(String(v ?? 'httpProxy'))}
              items={[
                { value: 'httpProxy', label: 'CDN加速' },
                { value: 'tcpProxy', label: 'TCP负载均衡' },
                { value: 'udpProxy', label: 'UDP负载均衡' },
                { value: 'httpWeb', label: 'HTTP Web服务' },
              ]}
            />
            <Text variant="secondary" size="xs">
              {type === 'tcpProxy'
                ? '通过反向代理访问源站TCP服务。'
                : type === 'udpProxy'
                  ? '通过反向代理访问源站UDP服务。'
                  : type === 'httpWeb'
                    ? '普通的HTTP Web服务，可以用来访问边缘节点上的静态文件内容。'
                    : '可以通过CDN边缘节点分发源站内容。'}
            </Text>
          </div>
          <div className="flex flex-col gap-1">
            <Input
              label="网站名称"
              placeholder="留空默认使用第一个域名"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <Text variant="secondary" size="xs">可以是网站用途或者域名等。</Text>
          </div>
          <div className="flex flex-col gap-1">
            <Textarea
              label="绑定域名（每行一个或逗号分隔）"
              placeholder="example.com&#10;www.example.com"
              value={domainsText}
              onChange={(e) => setDomainsText(e.target.value)}
            />
            <Text variant="secondary" size="xs">绑定后，才能通过域名可以访问不同的服务。每行一个域名，比如example.com、www.example.com，不要包含http://或https://或端口号；也可以使用泛域名，比如*.example.com。</Text>
          </div>
          {groups.length > 0 && (
            <div className="flex flex-col gap-2">
              <Label>选择分组</Label>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {groups.map((group) => (
                  <Checkbox
                    key={group.id}
                    label={group.name}
                    checked={groupIds.includes(group.id)}
                    onCheckedChange={(checked) =>
                      setGroupIds((prev) =>
                        checked === true ? [...new Set([...prev, group.id])] : prev.filter((id) => id !== group.id),
                      )
                    }
                  />
                ))}
              </div>
            </div>
          )}

          {type !== 'httpWeb' && (
            <div className="flex flex-col gap-2 border-t border-kumo-line pt-4">
              <div className="flex items-center justify-between">
                <Label>源站地址</Label>
                <Button
                  variant="secondary"
                  size="sm"
                  icon={PlusIcon}
                  onClick={() => setOrigins((prev) => [...prev, { proto: 'http', host: '', port: '80' }])}
                >
                  添加源站
                </Button>
              </div>
              <Text variant="secondary" size="xs">源站服务器地址，通常是一个IP（或域名）加端口，80和443端口可以省略，不需要加 http:// 或 https://。</Text>
              {origins.map((origin, index) => (
                <div key={index} className="flex items-end gap-2">
                  <Select
                    aria-label="源站协议"
                    className="w-28 shrink-0"
                    value={origin.proto}
                    onValueChange={(v) => {
                      const next = v === 'https' ? 'https' : 'http'
                      updateOrigin(index, {
                        proto: next,
                        port: origin.port === '80' || origin.port === '443' ? (next === 'https' ? '443' : '80') : origin.port,
                      })
                    }}
                    items={[
                      { value: 'http', label: 'http://' },
                      { value: 'https', label: 'https://' },
                    ]}
                  />
                  <div className="min-w-0 flex-1">
                    <Input
                      aria-label="源站 IP 或域名"
                      placeholder="IP 或域名，例如 192.168.1.10"
                      value={origin.host}
                      onChange={(e) => updateOrigin(index, { host: e.target.value })}
                      className="w-full"
                    />
                  </div>
                  <Input
                    aria-label="源站端口"
                    type="number"
                    min={1}
                    max={65535}
                    placeholder="1-65535"
                    value={origin.port}
                    onChange={(e) => updateOrigin(index, { port: e.target.value })}
                    className="w-28"
                  />
                  {origins.length > 1 && (
                    <IconActionButton
                      label="删除源站"
                      icon={TrashIcon}
                      onClick={() => setOrigins((prev) => prev.filter((_, i) => i !== index))}
                    />
                  )}
                </div>
              ))}
            </div>
          )}

          {(type === 'httpProxy' || type === 'httpWeb') && (
            <div className="flex flex-col gap-4 border-t border-kumo-line pt-4">
              <Text variant="heading" as="h3">
                HTTP / HTTPS 监听
              </Text>
              {type === 'httpWeb' && (
                <div className="flex flex-col gap-1">
                  <Input label="静态文件根目录" placeholder="/www/wwwroot/example" value={webRoot} onChange={(e) => setWebRoot(e.target.value)} />
                  <Text variant="secondary" size="xs">可以访问此根目录下的静态资源。</Text>
                </div>
              )}
              <Switch label="启用 HTTP 监听" checked={enableHttp} onCheckedChange={setEnableHttp} />
              {enableHttp && (
                <div className="flex flex-col gap-1">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <Input label="HTTP 监听主机（留空为全部）" placeholder="0.0.0.0" value={httpHost} onChange={(e) => setHttpHost(e.target.value)} />
                    <Input label="HTTP 端口" type="number" value={httpPort} onChange={(e) => setHttpPort(e.target.value)} />
                  </div>
                  <Text variant="secondary" size="xs">可以是一个数字端口（通常不超过65535），也可以是"地址:端口"的方式。支持端口范围，形式为port1-port2。HTTP常用端口为80。</Text>
                </div>
              )}
              <Switch label="启用 HTTPS 监听" checked={enableHttps} onCheckedChange={setEnableHttps} />
              {enableHttps && (
                <>
                  <div className="flex flex-col gap-1">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <Input label="HTTPS 监听主机（留空为全部）" placeholder="0.0.0.0" value={httpsHost} onChange={(e) => setHttpsHost(e.target.value)} />
                      <Input label="HTTPS 端口" type="number" value={httpsPort} onChange={(e) => setHttpsPort(e.target.value)} />
                    </div>
                    <Text variant="secondary" size="xs">可以是一个数字端口（通常不超过65535），也可以是"地址:端口"的方式。支持端口范围，形式为port1-port2。HTTPS常用端口为443。</Text>
                  </div>
                  <div className="flex flex-col gap-2">
                    <Text size="sm">SSL证书</Text>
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
                            checked={certIds.includes(cert.id)}
                            onCheckedChange={(checked) => toggleCert(certIds, setCertIds, cert.id, checked === true)}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
              {type === 'httpProxy' && (
                <div className="flex flex-col gap-3 border-t border-kumo-line pt-4">
                  <Text variant="heading" as="h3">
                    默认开启配置
                  </Text>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <Switch label="访问日志" checked={accessLogIsOn} onCheckedChange={setAccessLogIsOn} />
                    <Switch label="WebSocket" checked={websocketIsOn} onCheckedChange={setWebsocketIsOn} />
                    <Switch label="缓存" checked={cacheIsOn} onCheckedChange={setCacheIsOn} />
                    <Switch label="WAF" checked={wafIsOn} onCheckedChange={setWafIsOn} />
                    <Switch label="从上级代理读取客户端 IP" checked={remoteAddrIsOn} onCheckedChange={setRemoteAddrIsOn} />
                    <Switch label="统计" checked={statIsOn} onCheckedChange={setStatIsOn} />
                  </div>
                  <Text variant="secondary" size="xs">用来支持读取上级代理传递的X-Real-IP、X-Forwarded-For等信息。如果用户需要通过别的代理服务才能访问到这个网站，才需要选中。</Text>
                  <Text variant="secondary" size="xs">开启统计后，会统计访客区域、操作系统、浏览器等信息。</Text>
                </div>
              )}
            </div>
          )}

          {type === 'tcpProxy' && (
            <div className="flex flex-col gap-4 border-t border-kumo-line pt-4">
              <Text variant="heading" as="h3">
                TCP / TLS 监听
              </Text>
              <Switch label="启用 TCP 监听" checked={enableTcp} onCheckedChange={setEnableTcp} />
              {enableTcp && (
                <div className="flex flex-col gap-1">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <Input label="TCP 监听主机（留空为全部）" placeholder="0.0.0.0" value={tcpHost} onChange={(e) => setTcpHost(e.target.value)} />
                    <Input label="TCP 端口" type="number" value={tcpPort} onChange={(e) => setTcpPort(e.target.value)} />
                  </div>
                  <Text variant="secondary" size="xs">可以是一个数字端口（通常不超过65535），也可以是"地址:端口"的方式。支持端口范围，形式为port1-port2。</Text>
                </div>
              )}
              <Switch label="启用 TLS 监听" checked={enableTls} onCheckedChange={setEnableTls} />
              {enableTls && (
                <>
                  <div className="flex flex-col gap-1">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <Input label="TLS 监听主机（留空为全部）" placeholder="0.0.0.0" value={tlsHost} onChange={(e) => setTlsHost(e.target.value)} />
                      <Input label="TLS 端口" type="number" value={tlsPort} onChange={(e) => setTlsPort(e.target.value)} />
                    </div>
                    <Text variant="secondary" size="xs">可以是一个数字端口（通常不超过65535），也可以是"地址:端口"的方式。支持端口范围，形式为port1-port2。</Text>
                  </div>
                  <div className="flex flex-col gap-2">
                    <Text size="sm">TLS SSL证书</Text>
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
                            checked={tlsCertIds.includes(cert.id)}
                            onCheckedChange={(checked) => toggleCert(tlsCertIds, setTlsCertIds, cert.id, checked === true)}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          )}

          {type === 'udpProxy' && (
            <div className="flex flex-col gap-4 border-t border-kumo-line pt-4">
              <Text variant="heading" as="h3">
                UDP 监听
              </Text>
              <Switch label="启用 UDP 监听" checked={enableUdp} onCheckedChange={setEnableUdp} />
              {enableUdp && (
                <div className="flex flex-col gap-1">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <Input label="UDP 监听主机（留空为全部）" placeholder="0.0.0.0" value={udpHost} onChange={(e) => setUdpHost(e.target.value)} />
                    <Input label="UDP 端口" type="number" value={udpPort} onChange={(e) => setUdpPort(e.target.value)} />
                  </div>
                  <Text variant="secondary" size="xs">可以是一个数字端口（通常不超过65535），也可以是"地址:端口"的方式。支持端口范围，形式为port1-port2。</Text>
                </div>
              )}
            </div>
          )}

          <Input label="备注" value={description} onChange={(e) => setDescription(e.target.value)} />
          <div className="pt-2">
            <Button type="submit" variant="primary" loading={submitting}>
              创建网站
            </Button>
          </div>
        </form>
      </LayerCard>
    </div>
  )
}
