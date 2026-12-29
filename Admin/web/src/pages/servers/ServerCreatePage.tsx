import { Button } from '@cloudflare/kumo/components/button'
import { Input, Textarea } from '@cloudflare/kumo/components/input'
import { LayerCard } from '@cloudflare/kumo/components/layer-card'
import { Select } from '@cloudflare/kumo/components/select'
import { Switch } from '@cloudflare/kumo/components/switch'
import { ArrowLeftIcon } from '@phosphor-icons/react'
import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { ApiError, api, type PagedResult } from '@/api/client'
import { ErrorBanner, PageHeader } from '@/components/common'

interface OptionItem {
  id: number
  name: string
}

export function ServerCreatePage() {
  const navigate = useNavigate()
  const [clusters, setClusters] = useState<OptionItem[]>([])
  const [name, setName] = useState('')
  const [clusterId, setClusterId] = useState('')
  const [type, setType] = useState('httpProxy')
  const [domainsText, setDomainsText] = useState('')
  const [originAddr, setOriginAddr] = useState('')
  const [enableHttp, setEnableHttp] = useState(true)
  const [httpPort, setHttpPort] = useState('80')
  const [enableHttps, setEnableHttps] = useState(false)
  const [httpsPort, setHttpsPort] = useState('443')
  const [description, setDescription] = useState('')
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
  }, [])

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      const domains = domainsText
        .split(/[\n,]+/)
        .map((s) => s.trim())
        .filter(Boolean)
      const res = await api.post<{ id: number }>('/servers', {
        name,
        clusterId: Number(clusterId) || 0,
        type,
        domains,
        originAddr,
        enableHttp,
        httpPort: Number(httpPort) || 80,
        enableHttps,
        httpsPort: Number(httpsPort) || 443,
        description,
      })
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
        description="配置域名、源站地址、监听端口与部署集群"
      />

      {error && <ErrorBanner message={error} />}

      <LayerCard className="p-6">
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          {clusters.length !== 1 && (
            <Select
              label="部署集群 *"
              value={clusterId}
              onValueChange={(v) => setClusterId(String(v ?? ''))}
              items={clusters.map((c) => ({ value: String(c.id), label: c.name }))}
            />
          )}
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
          <Input
            label="网站名称"
            placeholder="留空默认使用第一个域名"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <Textarea
            label="绑定域名（每行一个或逗号分隔）"
            placeholder="example.com&#10;www.example.com"
            value={domainsText}
            onChange={(e) => setDomainsText(e.target.value)}
          />
          <Input
            label="源站地址"
            placeholder="例如：http://192.168.1.10:8080 或 https://origin.example.com"
            value={originAddr}
            onChange={(e) => setOriginAddr(e.target.value)}
          />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-2">
              <Switch label="启用 HTTP" checked={enableHttp} onCheckedChange={setEnableHttp} />
              {enableHttp && (
                <Input label="HTTP 端口" value={httpPort} onChange={(e) => setHttpPort(e.target.value)} />
              )}
            </div>
            <div className="flex flex-col gap-2">
              <Switch label="启用 HTTPS" checked={enableHttps} onCheckedChange={setEnableHttps} />
              {enableHttps && (
                <Input label="HTTPS 端口" value={httpsPort} onChange={(e) => setHttpsPort(e.target.value)} />
              )}
            </div>
          </div>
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
