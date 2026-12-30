import { Button } from '@cloudflare/kumo/components/button'
import { Textarea } from '@cloudflare/kumo/components/input'
import { FileUp as FileUpIcon } from 'lucide-react'
import { useRef, useState } from 'react'

export function FileDropTextarea({
  label,
  value,
  onChange,
  rows = 8,
  placeholder,
  accept,
  readAs = 'text',
}: {
  label: string
  value: string
  onChange: (value: string) => void
  rows?: number
  placeholder?: string
  accept?: string
  readAs?: 'text' | 'base64'
}) {
  const inputRef = useRef<HTMLInputElement | null>(null)
  const [dragging, setDragging] = useState(false)

  function readFile(file: File) {
    const reader = new FileReader()
    reader.onload = () => {
      if (readAs === 'base64') {
        const result = String(reader.result || '')
        const comma = result.indexOf(',')
        onChange(comma >= 0 ? result.slice(comma + 1) : result)
      } else {
        onChange(String(reader.result || ''))
      }
    }
    if (readAs === 'base64') {
      reader.readAsDataURL(file)
    } else {
      reader.readAsText(file)
    }
  }

  return (
    <div
      className={`flex flex-col gap-2 rounded-lg border border-dashed p-2 ${
        dragging ? 'border-kumo-brand bg-kumo-tint' : 'border-transparent'
      }`}
      onDragOver={(e) => {
        e.preventDefault()
        setDragging(true)
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault()
        setDragging(false)
        const file = e.dataTransfer.files?.[0]
        if (file) readFile(file)
      }}
    >
      <Textarea
        label={label}
        rows={rows}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="font-mono"
      />
      <div className="flex items-center gap-2">
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (file) readFile(file)
            e.target.value = ''
          }}
        />
        <Button variant="secondary" size="sm" icon={FileUpIcon} onClick={() => inputRef.current?.click()}>
          从文件读取
        </Button>
        <span className="text-xs text-kumo-subtle">或直接拖拽文件到文本框</span>
      </div>
    </div>
  )
}
