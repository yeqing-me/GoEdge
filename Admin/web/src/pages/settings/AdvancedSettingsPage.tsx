import { Button } from '@cloudflare/kumo/components/button'
import { Textarea } from '@cloudflare/kumo/components/input'
import { LayerCard } from '@cloudflare/kumo/components/layer-card'
import { Tabs } from '@cloudflare/kumo/components/tabs'
import { useCallback, useEffect, useState } from 'react'
import { ApiError, api } from '@/api/client'
import { ErrorBanner, LoadingState, PageHeader, SuccessBanner } from '@/components/common'

const SETTING_TABS = [
  { value: 'userUIConfig', label: '用户平台界面' },
  { value: 'standaloneInstanceConfig', label: '全局服务配置' },
  { value: 'databaseConfigSetting', label: '数据库清理策略' },
  { value: 'accessLogQueue', label: '访问日志队列' },
]

export function AdvancedSettingsPage() {
  const [code, setCode] = useState(SETTING_TABS[0].value)
  const [jsonText, setJsonText] = useState('{}')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const load = useCallback((targetCode: string) => {
    setLoading(true)
    setError('')
    setNotice('')
    api
      .get<{ code: string; value: unknown }>('/settings/sys', { code: targetCode })
      .then((res) => setJsonText(JSON.stringify(res.value ?? {}, null, 2)))
      .catch((err) => setError(err instanceof ApiError ? err.message : '加载配置失败'))
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    load(code)
  }, [code, load])

  async function save() {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const parsed = JSON.parse(jsonText) as unknown
      await api.put('/settings/sys', { code, value: parsed })
      setNotice('高级配置已保存')
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存失败，请检查 JSON 格式')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <PageHeader title="高级设置" description="配置用户平台、全局服务参数与数据库清理策略" />

      {error && <ErrorBanner message={error} onRetry={() => load(code)} />}
      {notice && <SuccessBanner message={notice} />}

      <Tabs variant="underline" value={code} onValueChange={setCode} tabs={SETTING_TABS} />

      <LayerCard className="p-6">
        {loading ? (
          <LoadingState />
        ) : (
          <div className="flex flex-col gap-4">
            <Textarea
              label={`配置 JSON (${code})`}
              rows={14}
              value={jsonText}
              onChange={(e) => setJsonText(e.target.value)}
            />
            <div>
              <Button variant="primary" loading={saving} onClick={save}>
                保存配置
              </Button>
            </div>
          </div>
        )}
      </LayerCard>
    </div>
  )
}
