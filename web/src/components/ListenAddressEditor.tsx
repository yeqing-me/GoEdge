import { Button } from '@cloudflare/kumo/components/button'
import { Input } from '@cloudflare/kumo/components/input'
import { Text } from '@cloudflare/kumo/components/text'
import { Plus as PlusIcon, Trash2 as TrashIcon } from 'lucide-react'
import { IconActionButton } from '@/components/common'

export interface ListenAddress {
  protocol?: string
  host?: string
  portRange?: string
  [key: string]: unknown
}

export function ListenAddressEditor({
  label,
  protocol,
  value,
  onChange,
  defaultPort = '80',
}: {
  label: string
  protocol: string
  value: ListenAddress[]
  onChange: (next: ListenAddress[]) => void
  defaultPort?: string
}) {
  function update(index: number, patch: Partial<ListenAddress>) {
    onChange(
      value.map((item, i) =>
        i === index ? { ...item, protocol: item.protocol || protocol, ...patch } : item,
      ),
    )
  }
  function add() {
    onChange([...value, { protocol, host: '', portRange: defaultPort }])
  }
  function remove(index: number) {
    onChange(value.filter((_, i) => i !== index))
  }
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium text-kumo-default">{label}</span>
        <Button variant="secondary" size="sm" icon={PlusIcon} onClick={add}>
          添加监听地址
        </Button>
      </div>
      {value.length === 0 ? (
        <span className="text-xs text-kumo-subtle">未配置监听地址</span>
      ) : (
        <div className="flex flex-col gap-2">
          {value.map((item, index) => (
            <div key={index} className="flex items-end gap-2">
              <div className="min-w-0 flex-1">
                <Input
                  aria-label="监听主机"
                  placeholder="0.0.0.0 或留空表示全部"
                  value={String(item.host ?? '')}
                  onChange={(e) => update(index, { host: e.target.value })}
                />
              </div>
              <div className="w-40 shrink-0">
                <Input
                  aria-label="监听端口"
                  placeholder="80 或 80-90"
                  value={String(item.portRange ?? '')}
                  onChange={(e) => update(index, { portRange: e.target.value })}
                />
              </div>
              <IconActionButton label="删除监听地址" icon={TrashIcon} onClick={() => remove(index)} />
            </div>
          ))}
        </div>
      )}
      <Text variant="secondary" size="xs">
        可以是一个数字端口（通常不超过65535），也可以是"地址:端口"的方式。支持端口范围，形式为port1-port2。HTTP常用端口为80。HTTPS常用端口为443。
      </Text>
    </div>
  )
}
