import { Button } from '@cloudflare/kumo/components/button'
import { Input, Textarea } from '@cloudflare/kumo/components/input'
import { Select } from '@cloudflare/kumo/components/select'
import { Switch } from '@cloudflare/kumo/components/switch'
import { Text } from '@cloudflare/kumo/components/text'
import { useEffect, useState, type ReactNode } from 'react'
import { TipIcon } from '@/components/TipIcon'

export interface ConfigField {
  path: string
  label: string
  type?: 'text' | 'number' | 'switch' | 'select' | 'textarea' | 'stringList' | 'numberList' | 'json' | 'password'
  options?: { value: string; label: string }[]
  placeholder?: string
  rows?: number
  random?: boolean
  description?: string | ((value: unknown, all: JsonObject) => string)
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

  function renderControl(field: ConfigField, raw: unknown): ReactNode {
    if (field.type === 'switch') {
      return (
        <Switch
          aria-label={field.label}
          checked={Boolean(raw)}
          onCheckedChange={(checked) => onChange(setByPath(value ?? {}, field.path, checked))}
        />
      )
    }
    if (field.type === 'select') {
      return (
        <Select
          aria-label={field.label}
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
          aria-label={field.label}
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
    if (field.type === 'json') {
      return (
        <JsonConfigField
          label={field.label}
          value={raw}
          rows={field.rows ?? 5}
          onChange={(next) => onChange(setByPath(value ?? {}, field.path, next))}
        />
      )
    }
    if (field.type === 'numberList') {
      const text = Array.isArray(raw) ? raw.join(', ') : ''
      return (
        <Textarea
          aria-label={field.label}
          rows={field.rows ?? 3}
          placeholder={field.placeholder}
          value={text}
          onChange={(e) =>
            onChange(
              setByPath(
                value ?? {},
                field.path,
                e.target.value
                  .split(/[\s,]+/)
                  .map((s) => s.trim())
                  .filter(Boolean)
                  .map(Number)
                  .filter((n) => Number.isFinite(n)),
              ),
            )
          }
        />
      )
    }
    if (field.type === 'textarea') {
      return (
        <Textarea
          aria-label={field.label}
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
          aria-label={field.label}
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
      <div className="flex w-full items-center gap-2">
        <div className="min-w-0 flex-1">
          <Input
            aria-label={field.label}
            type={field.type === 'password' ? 'password' : 'text'}
            placeholder={field.placeholder}
            value={raw === undefined || raw === null ? '' : String(raw)}
            onChange={(e) => onChange(setByPath(value ?? {}, field.path, e.target.value))}
          />
        </div>
        {field.random && (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              const bytes = new Uint8Array(16)
              window.crypto.getRandomValues(bytes)
              const randomValue = Array.from(bytes)
                .map((b) => b.toString(16).padStart(2, '0'))
                .join('')
              onChange(setByPath(value ?? {}, field.path, randomValue))
            }}
          >
            随机生成
          </Button>
        )}
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-5">
      {fields.length > 0 && (
        <div className="w-full max-w-3xl divide-y divide-kumo-line rounded-xl border border-kumo-line bg-kumo-base">
          {fields.map((field) => {
            const raw = getByPath(value ?? {}, field.path)
            const description =
              typeof field.description === 'function'
                ? field.description(raw, value ?? {})
                : field.description
            const isWide =
              field.type === 'textarea' ||
              field.type === 'stringList' ||
              field.type === 'numberList' ||
              field.type === 'json'
            const isControlWide = field.type === 'select' || field.type === 'text' || field.type === 'number' || field.type === 'password'
            return (
              <div
                key={field.path}
                className="flex flex-col gap-3 px-4 py-3 transition-colors hover:bg-kumo-tint"
              >
                <div className={isWide ? 'flex flex-col gap-1' : 'flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between'}>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-sm font-medium text-kumo-default">{field.label}</span>
                      {description && <TipIcon content={description} title="帮助" />}
                    </div>
                    {description && (
                      <p className="mt-1 text-xs leading-relaxed text-kumo-subtle">{description}</p>
                    )}
                  </div>
                  {!isWide && (
                    <div className={isControlWide ? 'w-full shrink-0 sm:w-72' : 'shrink-0'}>
                      {renderControl(field, raw)}
                    </div>
                  )}
                </div>
                {isWide && <div className="w-full">{renderControl(field, raw)}</div>}
              </div>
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

function JsonConfigField({
  label,
  value,
  rows,
  onChange,
}: {
  label: string
  value: unknown
  rows: number
  onChange: (next: unknown) => void
}) {
  const [text, setText] = useState(() => JSON.stringify(value ?? null, null, 2))
  const [error, setError] = useState('')
  useEffect(() => {
    setText(JSON.stringify(value ?? null, null, 2))
    setError('')
  }, [value])
  return (
    <div className="flex flex-col gap-1">
      <Textarea
        aria-label={label}
        rows={rows}
        value={text}
        className="font-mono"
        onChange={(e) => {
          const next = e.target.value
          setText(next)
          try {
            onChange(JSON.parse(next))
            setError('')
          } catch (err) {
            setError(err instanceof Error ? `JSON 格式错误：${err.message}` : 'JSON 格式错误')
          }
        }}
      />
      {error && (
        <Text variant="error" size="xs">
          {error}
        </Text>
      )}
    </div>
  )
}

export function parseObject(value: unknown): JsonObject {
  if (value && typeof value === 'object' && !Array.isArray(value)) return value as JsonObject
  return {}
}
