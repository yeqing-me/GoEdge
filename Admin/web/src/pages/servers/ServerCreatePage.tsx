import { Button } from '@cloudflare/kumo/components/button'
import { Input, Textarea } from '@cloudflare/kumo/components/input'
import { Label } from '@cloudflare/kumo/components/label'
import { LayerCard } from '@cloudflare/kumo/components/layer-card'
import { Select } from '@cloudflare/kumo/components/select'
import { ArrowLeft as ArrowLeftIcon } from 'lucide-react'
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
  const [originProto, setOriginProto] = useState<'http' | 'https'>('http')
  const [originHost, setOriginHost] = useState('')
  const [originPort, setOriginPort] = useState('80')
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

    let originAddr = ''
    const trimmedHost = originHost.trim()
    if (trimmedHost) {
      const portNum = Number(originPort)
      if (!Number.isInteger(portNum) || portNum < 1 || portNum > 65535) {
        setError('源站端口必须为 1-65535 之间的整数')
        return
      }
      originAddr = `${originProto}://${trimmedHost}:${portNum}`
    }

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
        originProto,
        originAddr,
        enableHttp: true,
        httpPort: 80,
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
        description="配置域名、源站地址与网站类型"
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
          <div className="flex flex-col gap-1.5">
            <Label>源站地址</Label>
            <div className="flex items-center gap-2">
              <Select
                aria-label="源站协议"
                className="w-28 shrink-0"
                value={originProto}
                onValueChange={(v) => {
                  const next = v === 'https' ? 'https' : 'http'
                  setOriginProto(next)
                  if (originPort === '' || originPort === '80' || originPort === '443') {
                    setOriginPort(next === 'https' ? '443' : '80')
                  }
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
                  value={originHost}
                  onChange={(e) => setOriginHost(e.target.value)}
                  className="w-full"
                />
              </div>
              <Input
                aria-label="源站端口"
                type="number"
                min={1}
                max={65535}
                placeholder="1-65535"
                value={originPort}
                onChange={(e) => setOriginPort(e.target.value)}
                className="w-28"
              />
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
