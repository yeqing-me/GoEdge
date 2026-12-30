import { Button } from '@cloudflare/kumo/components/button'
import { Input, Textarea } from '@cloudflare/kumo/components/input'
import { Select } from '@cloudflare/kumo/components/select'
import { Switch } from '@cloudflare/kumo/components/switch'
import { Text } from '@cloudflare/kumo/components/text'
import { useEffect, useState } from 'react'

export interface ConfigField {
  path: string
  label: string
  type?: 'text' | 'number' | 'switch' | 'select' | 'textarea' | 'stringList' | 'password'
  options?: { value: string; label: string }[]
  placeholder?: string
  rows?: number
}

type JsonObject = Record<string, unknown>

export function getByPath(obj: unknown, path: string): unknown {
  let current: unknown = obj
  for (const key of path.split('.')) {
    if (current === null || current === undefined || typeof current !== 'object') return undefined
    current = (current as JsonObject)[key]
  }
  return current
}

export function setByPath(obj: JsonObject, path: string, value: unknown): JsonObject {
  const keys = path.split('.')
  const clone = structuredClone(obj) as JsonObject
  let current: JsonObject = clone
  for (let i = 0; i < keys.length - 1; i++) {
    const key = keys[i]
    const next = current[key]
    if (!next || typeof next !== 'object' || Array.isArray(next)) {
      current[key] = {}
    }
    current = current[key] as JsonObject
  }
  current[keys[keys.length - 1]] = value
  return clone
}

export function ConfigForm({
  value,
  onChange,
  fields,
  jsonRows = 10,
}: {
  value: JsonObject
  onChange: (next: JsonObject) => void
  fields: ConfigField[]
  jsonRows?: number
}) {
  const [jsonText, setJsonText] = useState(() => JSON.stringify(value ?? {}, null, 2))
  const [jsonError, setJsonError] = useState('')

  useEffect(() => {
    setJsonText(JSON.stringify(value ?? {}, null, 2))
    setJsonError('')
  }, [value])

  function applyJson() {
    try {
      const parsed = JSON.parse(jsonText) as unknown
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        setJsonError('配置必须是 JSON 对象')
        return
      }
      setJsonError('')
      onChange(parsed as JsonObject)
    } catch (err) {
      setJsonError(err instanceof Error ? `JSON 格式错误：${err.message}` : 'JSON 格式错误')
    }
  }

  return (
    <div className="flex flex-col gap-5">
      {fields.length > 0 && (
        <div className="flex max-w-2xl flex-col gap-4">
          {fields.map((field) => {
            const raw = getByPath(value ?? {}, field.path)
            if (field.type === 'switch') {
              return (
                <Switch
                  key={field.path}
                  label={field.label}
                  checked={Boolean(raw)}
                  onCheckedChange={(checked) => onChange(setByPath(value ?? {}, field.path, checked))}
                />
              )
            }
            if (field.type === 'select') {
              return (
                <Select
                  key={field.path}
                  label={field.label}
                  value={raw === undefined || raw === null ? '' : String(raw)}
                  onValueChange={(next) =>
                    onChange(setByPath(value ?? {}, field.path, typeof raw === 'number' ? Number(next) : next))
                  }
                  items={field.options ?? []}
                />
              )
            }
            if (field.type === 'stringList') {
              const text = Array.isArray(raw) ? raw.join('\n') : ''
              return (
                <Textarea
                  key={field.path}
                  label={field.label}
                  rows={field.rows ?? 4}
                  placeholder={field.placeholder}
                  value={text}
                  onChange={(e) =>
                    onChange(
                      setByPath(
                        value ?? {},
                        field.path,
                        e.target.value
                          .split('\n')
                          .map((s) => s.trim())
                          .filter(Boolean),
                      ),
                    )
                  }
                />
              )
            }
            if (field.type === 'textarea') {
              return (
                <Textarea
                  key={field.path}
                  label={field.label}
                  rows={field.rows ?? 5}
                  placeholder={field.placeholder}
                  value={raw === undefined || raw === null ? '' : String(raw)}
                  onChange={(e) => onChange(setByPath(value ?? {}, field.path, e.target.value))}
                />
              )
            }
            if (field.type === 'number') {
              return (
                <Input
                  key={field.path}
                  label={field.label}
                  type="number"
                  value={raw === undefined || raw === null ? '' : String(raw)}
                  onChange={(e) =>
                    onChange(
                      setByPath(
                        value ?? {},
                        field.path,
                        e.target.value === '' ? 0 : Number(e.target.value),
                      ),
                    )
                  }
                />
              )
            }
            return (
              <Input
                key={field.path}
                label={field.label}
                type={field.type === 'password' ? 'password' : 'text'}
                placeholder={field.placeholder}
                value={raw === undefined || raw === null ? '' : String(raw)}
                onChange={(e) => onChange(setByPath(value ?? {}, field.path, e.target.value))}
              />
            )
          })}
        </div>
      )}

      <details className="border-t border-kumo-line pt-4">
        <summary className="cursor-pointer text-sm text-kumo-subtle">JSON 配置</summary>
        <div className="mt-3 flex flex-col gap-3">
          {jsonError && (
            <Text variant="secondary" size="xs">
              {jsonError}
            </Text>
          )}
          <Textarea
            aria-label="JSON 配置"
            rows={jsonRows}
            value={jsonText}
            onChange={(e) => setJsonText(e.target.value)}
            className="font-mono"
          />
          <div>
            <Button variant="secondary" size="sm" onClick={applyJson}>
              应用 JSON
            </Button>
          </div>
        </div>
      </details>
    </div>
  )
}

export function parseObject(value: unknown): JsonObject {
  if (value && typeof value === 'object' && !Array.isArray(value)) return value as JsonObject
  return {}
}
