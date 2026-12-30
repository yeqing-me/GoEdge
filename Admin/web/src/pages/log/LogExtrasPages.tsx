import { Button } from '@cloudflare/kumo/components/button'
import { Input } from '@cloudflare/kumo/components/input'
import { Text } from '@cloudflare/kumo/components/text'
import { useCallback, useEffect, useState } from 'react'
import { ApiError, api } from '@/api/client'
import { ConfigForm, parseObject } from '@/components/ConfigForm'
import {
  ConfirmDialog,
  ErrorBanner,
  LoadingState,
  PageHeader,
  SuccessBanner,
} from '@/components/common'

type JsonObject = Record<string, unknown>

export function LogSettingsPage() {
  const [config, setConfig] = useState<JsonObject>({})
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      setConfig(parseObject(await api.get<JsonObject>('/logs/settings')))
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载日志设置失败')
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
      await api.put('/logs/settings', config)
      setNotice('日志设置已保存')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <PageHeader title="日志设置" description="配置审计日志的清理权限与保留策略" />
      {error && <ErrorBanner message={error} onRetry={load} />}
      {notice && <SuccessBanner message={notice} />}
      {loading ? (
        <LoadingState />
      ) : (
        <div className="max-w-xl border-t border-kumo-line pt-5">
          <ConfigForm
            value={config}
            onChange={setConfig}
            fields={[
              { path: 'canChange', label: '允许再次修改配置', type: 'switch' },
              { path: 'canClean', label: '允许清理日志', type: 'switch' },
              { path: 'canDelete', label: '允许删除日志', type: 'switch' },
              { path: 'days', label: '自动保存天数', type: 'number' },
              { path: 'capacity.count', label: '容量上限数值', type: 'number' },
              {
                path: 'capacity.unit',
                label: '容量单位',
                type: 'select',
                options: [
                  { value: 'kb', label: 'KB' },
                  { value: 'mb', label: 'MB' },
                  { value: 'gb', label: 'GB' },
                ],
              },
            ]}
          />
        </div>
      )}
      <div>
        <Button variant="primary" loading={saving} onClick={save}>
          保存设置
        </Button>
      </div>
    </div>
  )
}

export function LogCleanPage() {
  const [size, setSize] = useState<{ sizeBytes: number; sizeText: string } | null>(null)
  const [config, setConfig] = useState<JsonObject>({})
  const [days, setDays] = useState('30')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [allOpen, setAllOpen] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [sizeRes, configRes] = await Promise.all([
        api.get<{ sizeBytes: number; sizeText: string }>('/logs/size'),
        api.get<JsonObject>('/logs/settings'),
      ])
      setSize(sizeRes)
      setConfig(configRes)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载日志信息失败')
    } finally {
      setLoading(false)
    }
  }, [])
  useEffect(() => {
    void load()
  }, [load])

  async function cleanDays() {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.post('/logs/clean', { days: Number(days) || 0 })
      setNotice(`已清理 ${days} 天前的日志`)
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '清理失败')
    } finally {
      setSaving(false)
    }
  }
  async function cleanAll() {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.post('/logs/clean-all')
      setAllOpen(false)
      setNotice('已清空全部审计日志')
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '清理失败')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <PageHeader title="清理审计日志" description="永久删除历史审计日志" />
      {error && <ErrorBanner message={error} onRetry={load} />}
      {notice && <SuccessBanner message={notice} />}
      {loading ? (
        <LoadingState />
      ) : config.canClean === false ? (
        <Text variant="secondary" size="sm">
          已设置不能清理
        </Text>
      ) : (
        <div className="flex flex-col gap-6 border-t border-kumo-line pt-5">
          <div className="flex flex-wrap items-center gap-3">
            <Text variant="secondary" size="sm">
              当前日志占用空间
            </Text>
            <Text size="sm">{size?.sizeText || '0 B'}</Text>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <Input label="清理多少天前的日志" type="number" value={days} onChange={(e) => setDays(e.target.value)} className="w-48" />
            <Button variant="secondary" loading={saving} onClick={cleanDays}>
              清理历史日志
            </Button>
          </div>
          <div className="border-t border-kumo-line pt-5">
            <Button variant="destructive" loading={saving} onClick={() => setAllOpen(true)}>
              清空全部日志
            </Button>
          </div>
        </div>
      )}
      <ConfirmDialog
        open={allOpen}
        onOpenChange={setAllOpen}
        title="清空全部日志"
        description="确定要永久清空所有审计日志吗？"
        confirmText="清空"
        loading={saving}
        onConfirm={cleanAll}
      />
    </div>
  )
}
