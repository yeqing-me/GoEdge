import { Badge } from '@cloudflare/kumo/components/badge'
import { Button } from '@cloudflare/kumo/components/button'
import { LayerCard } from '@cloudflare/kumo/components/layer-card'
import { Text } from '@cloudflare/kumo/components/text'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '@/api/client'
import { LoadingState } from '@/components/common'

export function RecoverPage() {
  const navigate = useNavigate()
  const [status, setStatus] = useState<{ recoverMode: boolean; version: string } | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    api
      .get<{ recoverMode: boolean; version: string }>('/recover/status')
      .then(setStatus)
      .finally(() => setLoading(false))
  }, [])

  if (loading) return <LoadingState />

  return (
    <div className="flex min-h-screen items-center justify-center bg-kumo-canvas px-4 text-kumo-default">
      <LayerCard className="w-full max-w-lg p-6">
        <div className="flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <Text variant="heading" size="lg" as="h1">
              系统恢复模式
            </Text>
            <Badge variant={status?.recoverMode ? 'beta' : 'success'}>
              {status?.recoverMode ? '恢复模式已启用' : '正常运行中'}
            </Badge>
          </div>
          <Text variant="secondary" size="sm">
            {status?.recoverMode
              ? '当前管理平台处于恢复模式，请确认 API 节点监听地址和数据库连接恢复正常后重启管理平台。'
              : '当前系统未处于恢复模式，可以直接登录控制台。'}
          </Text>
          <div>
            <Button variant="primary" onClick={() => navigate('/login')}>
              前往登录
            </Button>
          </div>
        </div>
      </LayerCard>
    </div>
  )
}
