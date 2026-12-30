import { Badge } from '@cloudflare/kumo/components/badge'
import { Select } from '@cloudflare/kumo/components/select'
import { Text } from '@cloudflare/kumo/components/text'
import { X as XIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { api } from '@/api/client'

export type RegionOptionKind = 'countries' | 'provinces' | 'providers' | 'cities'

interface OptionItem {
  id: number
  name: string
  fullname?: string
}

export function OptionSelector({
  kind,
  label,
  value,
  onChange,
}: {
  kind: RegionOptionKind
  label: string
  value: number[]
  onChange: (next: number[]) => void
}) {
  const [options, setOptions] = useState<OptionItem[]>([])

  useEffect(() => {
    let cancelled = false
    api
      .get<{ items?: OptionItem[] }>(`/ui/options/${kind}`)
      .then((res) => {
        if (!cancelled) setOptions(res.items ?? [])
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [kind])

  const selected = value
    .map((id) => options.find((item) => item.id === id) ?? { id, name: `#${id}` })
    .filter((item) => item.id > 0)

  return (
    <div className="flex flex-col gap-2">
      <Text size="sm">{label}</Text>
      {selected.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {selected.map((item) => (
            <Badge key={item.id} variant="secondary">
              <span className="inline-flex items-center gap-1">
                {item.name}
                <button
                  type="button"
                  aria-label={`移除 ${item.name}`}
                  onClick={() => onChange(value.filter((id) => id !== item.id))}
                >
                  <XIcon className="size-3" />
                </button>
              </span>
            </Badge>
          ))}
        </div>
      )}
      <Select
        aria-label={label}
        value=""
        onValueChange={(v) => {
          const id = Number(v)
          if (id > 0 && !value.includes(id)) onChange([...value, id])
        }}
        items={[
          { value: '', label: `添加${label}` },
          ...options
            .filter((item) => !value.includes(item.id))
            .map((item) => ({ value: String(item.id), label: item.fullname || item.name })),
        ]}
      />
    </div>
  )
}
