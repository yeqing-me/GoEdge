import { Button } from '@cloudflare/kumo/components/button'
import { Input, Textarea } from '@cloudflare/kumo/components/input'
import { LayerCard } from '@cloudflare/kumo/components/layer-card'
import { Text } from '@cloudflare/kumo/components/text'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ApiError, api } from '@/api/client'
import { ErrorBanner, LoadingState, SuccessBanner } from '@/components/common'

interface ConfirmInfo {
  endpoints: string[]
  nodeId: string
  secret: string
  canInstall: boolean
}

export function SetupConfirmPage() {
  const navigate = useNavigate()
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [endpointsText, setEndpointsText] = useState('')
  const [nodeId, setNodeId] = useState('')
  const [secret, setSecret] = useState('')
  const [canInstall, setCanInstall] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    api
      .get<ConfirmInfo>('/setup/confirm')
      .then((res) => {
        const list = res.endpoints?.length ? res.endpoints : ['']
        setEndpointsText(list.join('\n'))
        setNodeId(res.nodeId || '')
        setSecret(res.secret || '')
        setCanInstall(Boolean(res.canInstall))
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : '加载迁移配置失败'))
      .finally(() => setLoading(false))
  }, [])

  async function submit() {
    setSubmitting(true)
    setError('')
    setNotice('')
    try {
      const endpoints = endpointsText
        .split(/[\n,]+/)
        .map((s) => s.trim())
        .filter(Boolean)
      await api.post('/setup/confirm', { endpoints, nodeId: nodeId.trim(), secret: secret.trim() })
      setNotice('主控配置已更新')
      navigate('/login', { replace: true })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存迁移配置失败')
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) return <LoadingState />

  return (
    <div className="flex min-h-screen items-center justify-center bg-kumo-canvas px-4 py-10 text-kumo-default">
      <div className="flex w-full max-w-2xl flex-col gap-6">
        <div className="flex items-center justify-between">
          <Text variant="heading" size="lg" as="h1">
            确认主控配置
          </Text>
          <Text variant="secondary" size="sm">
            迁移确认
          </Text>
        </div>
        {error && <ErrorBanner message={error} />}
        {notice && <SuccessBanner message={notice} />}
        <LayerCard className="p-6">
          <div className="flex flex-col gap-4">
            <Text variant="secondary" size="sm">
              系统发现你可能将管理系统迁移到了新的服务器，为了让系统能正常运行，请做以下确认：
            </Text>
            <Textarea
              label="主控地址（每行一个） *"
              rows={3}
              value={endpointsText}
              onChange={(e) => setEndpointsText(e.target.value)}
            />
            <div className="flex flex-col gap-1">
              <Input label="管理系统 NodeId *" value={nodeId} onChange={(e) => setNodeId(e.target.value)} />
              <Text variant="secondary" size="xs">可以在安装时的管理系统目录下edge-admin/configs/api.yaml文件中找到，通常不需要修改。</Text>
            </div>
            <div className="flex flex-col gap-1">
              <Input label="管理系统 Secret *" value={secret} onChange={(e) => setSecret(e.target.value)} />
              <Text variant="secondary" size="xs">可以在安装时的管理系统目录下edge-admin/configs/api.yaml文件中找到，通常不需要修改。</Text>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="primary" loading={submitting} onClick={() => void submit()}>
                确认并保存
              </Button>
              {canInstall && (
                <Button variant="ghost" onClick={() => navigate('/setup')}>
                  重新安装
                </Button>
              )}
            </div>
          </div>
        </LayerCard>
      </div>
    </div>
  )
}
