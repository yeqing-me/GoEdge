import { Badge } from '@cloudflare/kumo/components/badge'
import { LayerCard } from '@cloudflare/kumo/components/layer-card'
import { Text } from '@cloudflare/kumo/components/text'
import { useEffect, useState } from 'react'
import { api } from '@/api/client'
import type { SystemStatus } from '@/api/types'
import { LoadingState, PageHeader } from '@/components/common'

export function AboutPage() {
  const [status, setStatus] = useState<SystemStatus | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    api
      .get<SystemStatus>('/system/status')
      .then(setStatus)
      .finally(() => setLoading(false))
  }, [])

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <PageHeader title="关于系统" description="GoEdge 管理平台版本与运行环境信息" />

      {loading ? (
        <LoadingState />
      ) : (
        <LayerCard className="p-6">
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between border-b border-kumo-line pb-3">
              <Text variant="secondary" size="sm">
                产品名称
              </Text>
              <Text size="sm">{status?.productName || 'GoEdge'}</Text>
            </div>
            <div className="flex items-center justify-between border-b border-kumo-line pb-3">
              <Text variant="secondary" size="sm">
                系统名称
              </Text>
              <Text size="sm">{status?.systemName || 'GoEdge'}</Text>
            </div>
            <div className="flex items-center justify-between border-b border-kumo-line pb-3">
              <Text variant="secondary" size="sm">
                当前版本
              </Text>
              <Badge variant="secondary">v{status?.version || '-'}</Badge>
            </div>
            <div className="flex items-center justify-between border-b border-kumo-line pb-3">
              <Text variant="secondary" size="sm">
                运行模式
              </Text>
              <Badge variant={status?.demoMode ? 'beta' : 'success'}>
                {status?.demoMode ? '演示模式' : '标准模式'}
              </Badge>
            </div>
            <div className="flex items-center justify-between">
              <Text variant="secondary" size="sm">
                项目地址
              </Text>
              <a
                href="https://github.com/yeqing-me/GoEdge"
                target="_blank"
                rel="noreferrer"
                className="text-sm text-kumo-brand underline"
              >
                https://github.com/yeqing-me/GoEdge
              </a>
            </div>
          </div>
        </LayerCard>
      )}
    </div>
  )
}
