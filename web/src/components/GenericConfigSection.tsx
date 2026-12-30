import { Button } from '@cloudflare/kumo/components/button'
import { Text } from '@cloudflare/kumo/components/text'
import { useCallback, useEffect, useState } from 'react'
import { ApiError, api } from '@/api/client'
import { ConfigForm, parseObject, type ConfigField } from '@/components/ConfigForm'
import { ErrorBanner, LoadingState, SuccessBanner } from '@/components/common'

type JsonObject = Record<string, unknown>

export function GenericConfigSection({
  title,
  description,
  getUrl,
  putUrl,
  fields,
  loadConfig,
  buildBody,
  onSaved,
  jsonRows,
  hideTitle = false,
  children,
}: {
  title: string
  description?: string
  getUrl: string
  putUrl: string
  fields: ConfigField[]
  loadConfig: (payload: JsonObject) => unknown
  buildBody: (config: JsonObject, payload: JsonObject) => unknown
  onSaved?: () => void
  jsonRows?: number
  hideTitle?: boolean
  children?: React.ReactNode
}) {
  const [payload, setPayload] = useState<JsonObject>({})
  const [config, setConfig] = useState<JsonObject>({})
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const data = await api.get<JsonObject>(getUrl)
      const raw = loadConfig(data)
      if (Array.isArray(raw)) {
        setConfig({ items: raw })
      } else if (raw && typeof raw === 'object') {
        setConfig(raw as JsonObject)
      } else {
        setConfig({})
      }
      setPayload(data)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载配置失败')
    } finally {
      setLoading(false)
    }
  }, [getUrl, loadConfig])

  useEffect(() => {
    void load()
  }, [load])

  async function save() {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await api.put(putUrl, buildBody(config, payload))
      setNotice('保存成功')
      onSaved?.()
      void load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex flex-col gap-5">
      {(!hideTitle || description) && (
        <div className="flex flex-col gap-1">
          {!hideTitle && (
            <Text variant="heading" size="lg" as="h2">
              {title}
            </Text>
          )}
          {description && (
            <Text variant="secondary" size="sm">
              {description}
            </Text>
          )}
        </div>
      )}

      {error && <ErrorBanner message={error} onRetry={load} />}
      {notice && <SuccessBanner message={notice} />}
      {children}

      {loading ? (
        <LoadingState />
      ) : (
        <div className="flex flex-col gap-5 border-t border-kumo-line pt-5">
          <ConfigForm value={config} onChange={setConfig} fields={fields} jsonRows={jsonRows} />
          <div>
            <Button variant="primary" loading={saving} onClick={save}>
              保存
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}

export { parseObject }
