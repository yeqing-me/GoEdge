import { Badge } from '@cloudflare/kumo/components/badge'
import { Button } from '@cloudflare/kumo/components/button'
import { Input } from '@cloudflare/kumo/components/input'
import { LayerDialog } from '@cloudflare/kumo/components/layer-dialog'
import { Tabs } from '@cloudflare/kumo/components/tabs'
import { Text } from '@cloudflare/kumo/components/text'
import { Plus as PlusIcon, X as XIcon } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { api } from '@/api/client'

export type RegionOptionKind = 'countries' | 'provinces' | 'providers' | 'cities'

interface OptionItem {
  id: number
  name: string
  letter?: string
  fullname?: string
  codes?: string[]
}

const LETTER_GROUPS: { key: string; letters: string[] }[] = [
  { key: 'ABC', letters: ['A', 'B', 'C'] },
  { key: 'DEF', letters: ['D', 'E', 'F'] },
  { key: 'GHI', letters: ['G', 'H', 'I'] },
  { key: 'JKL', letters: ['J', 'K', 'L'] },
  { key: 'MNO', letters: ['M', 'N', 'O'] },
  { key: 'PQR', letters: ['P', 'Q', 'R'] },
  { key: 'STU', letters: ['S', 'T', 'U'] },
  { key: 'VWX', letters: ['V', 'W', 'X'] },
  { key: 'YZ', letters: ['Y', 'Z'] },
]

const DIALOG_TITLES: Record<RegionOptionKind, string> = {
  countries: '选择国家和地区',
  provinces: '选择省份',
  providers: '选择运营商',
  cities: '选择城市',
}

function resolveLetter(item: OptionItem): string {
  if (item.letter) return item.letter.toUpperCase()
  const match = item.fullname?.match(/^([A-Z])\s/)
  return match ? match[1] : ''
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
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState<number[]>([])
  const [letterGroup, setLetterGroup] = useState('ABC')
  const [keyword, setKeyword] = useState('')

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

  const hasLetters = useMemo(() => options.some((item) => resolveLetter(item) !== ''), [options])

  const byLetter = useMemo(() => {
    const map = new Map<string, OptionItem[]>()
    for (const item of options) {
      const letter = resolveLetter(item) || '#'
      const list = map.get(letter) ?? []
      list.push(item)
      map.set(letter, list)
    }
    return map
  }, [options])

  const trimmedKeyword = keyword.trim().toLowerCase()
  const filteredOptions = useMemo(() => {
    if (!trimmedKeyword) return options
    return options.filter(
      (item) =>
        item.name.toLowerCase().includes(trimmedKeyword) ||
        (item.fullname ?? '').toLowerCase().includes(trimmedKeyword) ||
        (item.codes ?? []).some((code) => code.toLowerCase().includes(trimmedKeyword)),
    )
  }, [options, trimmedKeyword])

  const activeLetters = useMemo(
    () => LETTER_GROUPS.find((g) => g.key === letterGroup)?.letters ?? ['A', 'B', 'C'],
    [letterGroup],
  )

  function openDialog() {
    setDraft(value)
    setKeyword('')
    setLetterGroup('ABC')
    setOpen(true)
  }

  function toggleId(id: number) {
    setDraft((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
  }

  function confirm() {
    onChange(draft)
    setOpen(false)
  }

  return (
    <div className="flex flex-col gap-2">
      <Text size="sm">{label}</Text>
      <div className="flex flex-wrap items-center gap-1.5">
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
        <Button
          type="button"
          variant="secondary"
          size="sm"
          icon={PlusIcon}
          aria-label={`添加${label}`}
          title={`添加${label}`}
          onClick={openDialog}
        />
      </div>

      <LayerDialog.Root open={open} onOpenChange={setOpen}>
        <LayerDialog.Content size="lg">
          <LayerDialog.Title>{DIALOG_TITLES[kind] ?? `选择${label}`}</LayerDialog.Title>
          <LayerDialog.Body>
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                {hasLetters && !trimmedKeyword ? (
                  <Tabs
                    className="w-fit max-w-full"
                    variant="segmented"
                    value={letterGroup}
                    onValueChange={setLetterGroup}
                    tabs={LETTER_GROUPS.map((g) => ({ value: g.key, label: g.key }))}
                  />
                ) : (
                  <Text variant="secondary" size="xs">
                    已选择 {draft.length} 项
                  </Text>
                )}
                <Input
                  placeholder="搜索..."
                  aria-label="搜索选项"
                  value={keyword}
                  onChange={(e) => setKeyword(e.target.value)}
                  className="w-44"
                />
              </div>

              <div className="h-64 overflow-y-auto pr-1">
                {hasLetters && !trimmedKeyword ? (
                  <div className="flex flex-col gap-5">
                    {activeLetters.map((letter) => {
                      const items = byLetter.get(letter) ?? []
                      if (items.length === 0) return null
                      return (
                        <div key={letter} className="flex flex-col gap-2">
                          <div className="text-sm font-medium text-kumo-default">{letter}</div>
                          <div className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-4">
                            {items.map((item) => (
                              <label
                                key={item.id}
                                className="flex cursor-pointer items-center gap-2 text-sm text-kumo-default select-none"
                              >
                                <input
                                  type="checkbox"
                                  className="size-4 accent-kumo-brand"
                                  checked={draft.includes(item.id)}
                                  onChange={() => toggleId(item.id)}
                                />
                                <span className="truncate" title={item.name}>
                                  {item.name}
                                </span>
                              </label>
                            ))}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                ) : filteredOptions.length === 0 ? (
                  <div className="py-8 text-center text-sm text-kumo-subtle">无匹配项</div>
                ) : (
                  <div className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-4">
                    {filteredOptions.map((item) => (
                      <label
                        key={item.id}
                        className="flex cursor-pointer items-center gap-2 text-sm text-kumo-default select-none"
                      >
                        <input
                          type="checkbox"
                          className="size-4 accent-kumo-brand"
                          checked={draft.includes(item.id)}
                          onChange={() => toggleId(item.id)}
                        />
                        <span className="truncate" title={item.name}>
                          {item.name}
                        </span>
                      </label>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </LayerDialog.Body>
          <LayerDialog.Actions>
            <LayerDialog.Actions.Primary variant="primary" onClick={confirm}>
              确定{draft.length > 0 ? ` (${draft.length})` : ''}
            </LayerDialog.Actions.Primary>
          </LayerDialog.Actions>
        </LayerDialog.Content>
      </LayerDialog.Root>
    </div>
  )
}
