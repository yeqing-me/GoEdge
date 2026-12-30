import { Button } from '@cloudflare/kumo/components/button'
import { Input } from '@cloudflare/kumo/components/input'
import { Text } from '@cloudflare/kumo/components/text'

function toLocalInput(seconds: number) {
  if (!seconds || seconds <= 0) return ''
  const date = new Date(seconds * 1000)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function fromLocalInput(value: string) {
  if (!value) return 0
  const time = new Date(value).getTime()
  return Number.isFinite(time) ? Math.floor(time / 1000) : 0
}

export function DateTimeInput({
  label,
  value,
  onChange,
  quickOptions = true,
}: {
  label: string
  value: number
  onChange: (seconds: number) => void
  quickOptions?: boolean
}) {
  return (
    <div className="flex flex-col gap-2">
      <Input
        label={label}
        type="datetime-local"
        value={toLocalInput(value)}
        onChange={(e) => onChange(fromLocalInput(e.target.value))}
      />
      {quickOptions && (
        <div className="flex flex-wrap items-center gap-1.5">
          <Text variant="secondary" size="xs">
            快捷：
          </Text>
          {[
            { label: '1 小时', seconds: 3600 },
            { label: '1 天', seconds: 86400 },
            { label: '7 天', seconds: 86400 * 7 },
            { label: '30 天', seconds: 86400 * 30 },
          ].map((item) => (
            <Button
              key={item.label}
              variant="ghost"
              size="sm"
              onClick={() => onChange(Math.floor(Date.now() / 1000) + item.seconds)}
            >
              {item.label}
            </Button>
          ))}
          <Button variant="ghost" size="sm" onClick={() => onChange(0)}>
            不过期
          </Button>
        </div>
      )}
    </div>
  )
}
