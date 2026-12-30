import { Badge } from '@cloudflare/kumo/components/badge'
import { Button } from '@cloudflare/kumo/components/button'
import { Input } from '@cloudflare/kumo/components/input'
import { LayerCard } from '@cloudflare/kumo/components/layer-card'
import { Select } from '@cloudflare/kumo/components/select'
import { Text } from '@cloudflare/kumo/components/text'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ApiError, api } from '@/api/client'
import { ErrorBanner, LoadingState } from '@/components/common'

type RecoverStep = 'intro' | 'api' | 'hosts' | 'finish'

interface RecoverAPINodeInfo {
  protocol: string
  host: string
  port: string
  nodeId: string
  nodeSecret: string
  hosts: string[]
}

export function RecoverPage() {
  const navigate = useNavigate()
  const [status, setStatus] = useState<{ recoverMode: boolean; version: string } | null>(null)
  const [loading, setLoading] = useState(true)
  const [step, setStep] = useState<RecoverStep>('intro')
  const [protocol, setProtocol] = useState('http')
  const [host, setHost] = useState('')
  const [port, setPort] = useState('')
  const [nodeId, setNodeId] = useState('')
  const [nodeSecret, setNodeSecret] = useState('')
  const [apiNodeInfo, setApiNodeInfo] = useState<RecoverAPINodeInfo | null>(null)
  const [newHosts, setNewHosts] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const load = useCallback(() => {
    api
      .get<{ recoverMode: boolean; version: string }>('/recover/status')
      .then(setStatus)
      .catch((err) => setError(err instanceof ApiError ? err.message : '加载恢复状态失败'))
      .finally(() => setLoading(false))
  }, [])
  useEffect(() => {
    load()
  }, [load])

  async function validateAPI() {
    setSaving(true)
    setError('')
    try {
      const res = await api.post<{ apiNode: RecoverAPINodeInfo }>('/recover/validate-api', {
        protocol,
        host,
        port,
        nodeId,
        nodeSecret,
      })
      setApiNodeInfo(res.apiNode)
      setNewHosts({})
      setStep('hosts')
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '连接主控失败')
    } finally {
      setSaving(false)
    }
  }

  async function updateHosts() {
    if (!apiNodeInfo) return
    setSaving(true)
    setError('')
    try {
      await api.post('/recover/update-hosts', {
        protocol: apiNodeInfo.protocol,
        host: apiNodeInfo.host,
        port: apiNodeInfo.port,
        nodeId: apiNodeInfo.nodeId,
        nodeSecret: apiNodeInfo.nodeSecret,
        oldHosts: apiNodeInfo.hosts,
        newHosts: apiNodeInfo.hosts.map((item) => newHosts[item] || ''),
      })
      setStep('finish')
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '修改主控地址失败')
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <LoadingState />

  return (
    <div className="flex min-h-screen items-center justify-center bg-kumo-canvas px-4 text-kumo-default">
      <LayerCard className="w-full max-w-2xl p-6">
        {!status?.recoverMode ? (
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <Text variant="heading" size="lg" as="h1">
                系统恢复模式
              </Text>
              <Badge variant="success">正常运行中</Badge>
            </div>
            <Text variant="secondary" size="sm">
              当前系统未处于恢复模式, 可以直接登录控制台。
            </Text>
            <div>
              <Button variant="primary" onClick={() => navigate('/login')}>
                前往登录
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-5">
            <div className="flex items-center justify-between">
              <Text variant="heading" size="lg" as="h1">
                系统恢复模式
              </Text>
              <Badge variant="beta">恢复模式已启用</Badge>
            </div>
            <div className="flex flex-wrap gap-2">
              <Badge variant={step === 'intro' ? 'primary' : 'secondary'}>1. 介绍</Badge>
              <Badge variant={step === 'api' ? 'primary' : 'secondary'}>2. 新 API 地址</Badge>
              <Badge variant={step === 'hosts' ? 'primary' : 'secondary'}>3. 修改主控地址</Badge>
              <Badge variant={step === 'finish' ? 'primary' : 'secondary'}>4. 完成</Badge>
            </div>
            {error && <ErrorBanner message={error} />}
            {step === 'intro' && (
              <div className="flex flex-col gap-4">
                <Text size="sm">可以通过恢复模式重新设置系统的主控。</Text>
                <div>
                  <Button variant="primary" onClick={() => setStep('api')}>
                    开始
                  </Button>
                </div>
              </div>
            )}
            {step === 'api' && (
              <div className="flex flex-col gap-4">
                <Text variant="secondary" size="sm">
                  输入一个可用的API节点信息：
                </Text>
                <div className="flex flex-col gap-1">
                  <Select
                    label="节点协议 *"
                    value={protocol}
                    onValueChange={(v) => setProtocol(String(v ?? 'http'))}
                    items={[
                      { value: 'http', label: 'HTTP' },
                      { value: 'https', label: 'HTTPS' },
                    ]}
                  />
                  <Text variant="secondary" size="xs">API节点使用的协议。</Text>
                </div>
                <div className="flex flex-col gap-1">
                  <Input label="主机地址 *" value={host} onChange={(e) => setHost(e.target.value)} />
                  <Text variant="secondary" size="xs">API节点所在主机地址。</Text>
                </div>
                <div className="flex flex-col gap-1">
                  <Input label="服务端口 *" value={port} onChange={(e) => setPort(e.target.value)} />
                  <Text variant="secondary" size="xs">API节点启动的端口。</Text>
                </div>
                <div className="flex flex-col gap-1">
                  <Input label="节点 nodeId *" value={nodeId} onChange={(e) => setNodeId(e.target.value)} />
                  <Text variant="secondary" size="xs">在节点的配置文件中configs/api.yaml中获取，不需要带双引号。</Text>
                </div>
                <div className="flex flex-col gap-1">
                  <Input label="节点 secret *" value={nodeSecret} onChange={(e) => setNodeSecret(e.target.value)} />
                  <Text variant="secondary" size="xs">在节点的配置文件中configs/api.yaml中获取，不需要带双引号。</Text>
                </div>
                <div className="flex gap-2">
                  <Button variant="secondary" onClick={() => setStep('intro')}>
                    上一步
                  </Button>
                  <Button variant="primary" loading={saving} onClick={() => void validateAPI()}>
                    下一步
                  </Button>
                </div>
              </div>
            )}
            {step === 'hosts' && apiNodeInfo && (
              <div className="flex flex-col gap-4">
                {apiNodeInfo.hosts.length === 0 ? (
                  <Text variant="secondary" size="sm">
                    没有需要修改的主控地址
                  </Text>
                ) : (
                  <div className="flex flex-col gap-3">
                    {apiNodeInfo.hosts.map((item) => (
                      <div key={item} className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2">
                        <Text size="sm">{item}</Text>
                        <Input
                          label="新地址"
                          placeholder="留空表示不修改"
                          value={newHosts[item] || ''}
                          onChange={(e) => setNewHosts({ ...newHosts, [item]: e.target.value })}
                        />
                      </div>
                    ))}
                  </div>
                )}
                <div className="flex gap-2">
                  <Button variant="secondary" onClick={() => setStep('api')}>
                    上一步
                  </Button>
                  <Button variant="primary" loading={saving} onClick={() => void updateHosts()}>
                    保存
                  </Button>
                </div>
              </div>
            )}
            {step === 'finish' && (
              <div className="flex flex-col gap-4">
                <Text size="sm">修改成功, 请刷新页面后进入系统。</Text>
                <div>
                  <Button variant="primary" onClick={() => window.location.assign('/')}>
                    刷新并进入系统
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </LayerCard>
    </div>
  )
}
