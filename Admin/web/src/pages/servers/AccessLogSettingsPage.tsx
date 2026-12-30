import { Button } from '@cloudflare/kumo/components/button'
import { Input } from '@cloudflare/kumo/components/input'
import { Switch } from '@cloudflare/kumo/components/switch'
import { Text } from '@cloudflare/kumo/components/text'
import { ArrowLeft as ArrowLeftIcon } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ApiError, api } from '@/api/client'
import { ErrorBanner, LoadingState, PageHeader, SuccessBanner } from '@/components/common'

interface AccessLogQueueConfig {
  maxLength: number
  countPerSecond: number
  percent: number
  enableAutoPartial: boolean
  rowsPerTable: number
}

export function AccessLogSettingsPage() {
  const navigate = useNavigate()
  const [config, setConfig] = useState<AccessLogQueueConfig>({
    maxLength: 0,
    countPerSecond: 0,
    percent: 100,
    enableAutoPartial: true,
    rowsPerTable: 500000,
  })
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const data = await api.get<AccessLogQueueConfig>('/servers/logs/settings')
      setConfig(data)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载访问日志设置失败')
    } finally {
      setLoading(false)
    }
  }, [])
  useEffect(() => {
    void load()
  }, [load])

  async function save() {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.put('/servers/logs/settings', config)
      setNotice('访问日志队列设置已保存')
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <PageHeader
        back={
          <Button variant="ghost" size="sm" icon={ArrowLeftIcon} onClick={() => navigate('/servers/logs')}>
            返回访问日志
          </Button>
        }
        title="访问日志设置"
        description="配置访问日志存储队列与自动分表"
      />
      {error && <ErrorBanner message={error} onRetry={load} />}
      {notice && <SuccessBanner message={notice} />}
      {loading ? (
        <LoadingState />
      ) : (
        <>
          <section className="flex max-w-xl flex-col gap-4 border-t border-kumo-line pt-5">
            <Text variant="heading" size="lg" as="h2">
              存储队列设置
            </Text>
            <Input
              label="采样率 (%)"
              type="number"
              value={String(config.percent)}
              onChange={(e) => setConfig({ ...config, percent: Number(e.target.value) || 0 })}
            />
            <Input
              label="每秒写入数量（0 表示不限制）"
              type="number"
              value={String(config.countPerSecond)}
              onChange={(e) => setConfig({ ...config, countPerSecond: Number(e.target.value) || 0 })}
            />
            <Input
              label="队列最大长度（0 表示不限制）"
              type="number"
              value={String(config.maxLength)}
              onChange={(e) => setConfig({ ...config, maxLength: Number(e.target.value) || 0 })}
            />
          </section>
          <section className="flex max-w-xl flex-col gap-4 border-t border-kumo-line pt-5">
            <Text variant="heading" size="lg" as="h2">
              自动分表设置
            </Text>
            <Switch
              label="启用自动分表"
              checked={config.enableAutoPartial}
              onCheckedChange={(v) => setConfig({ ...config, enableAutoPartial: v })}
            />
            {config.enableAutoPartial && (
              <Input
                label="单表最多行数"
                type="number"
                value={String(config.rowsPerTable)}
                onChange={(e) => setConfig({ ...config, rowsPerTable: Number(e.target.value) || 0 })}
              />
            )}
          </section>
          <div>
            <Button variant="primary" loading={saving} onClick={() => void save()}>
              保存设置
            </Button>
          </div>
        </>
      )}
    </div>
  )
}
