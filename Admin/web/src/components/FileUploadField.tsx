import { Button } from '@cloudflare/kumo/components/button'
import { Text } from '@cloudflare/kumo/components/text'
import { Upload as UploadIcon } from 'lucide-react'
import { useRef, useState } from 'react'
import { ApiError, api } from '@/api/client'

export interface UploadedFile {
  fileId: number
  filename: string
  size: number
}

export function FileUploadField({
  label,
  accept,
  fileId,
  onUploaded,
  onClear,
  previewUrl,
}: {
  label: string
  accept?: string
  fileId?: number
  onUploaded: (file: UploadedFile) => void
  onClear?: () => void
  previewUrl?: string
}) {
  const inputRef = useRef<HTMLInputElement | null>(null)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')
  const [dragging, setDragging] = useState(false)

  async function upload(file: File) {
    setUploading(true)
    setError('')
    try {
      const form = new FormData()
      form.append('file', file)
      const res = await api.post<UploadedFile>('/files/upload', form)
      onUploaded(res)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '上传失败')
    } finally {
      setUploading(false)
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <Text size="sm">{label}</Text>
      <div
        className={`flex flex-wrap items-center gap-3 rounded-lg border border-dashed p-3 ${
          dragging ? 'border-kumo-brand bg-kumo-tint' : 'border-kumo-line'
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
          if (file) void upload(file)
        }}
      >
        {fileId && fileId > 0 && previewUrl && (
          <img src={previewUrl} alt="" className="size-8 rounded border border-kumo-line object-contain" />
        )}
        {fileId && fileId > 0 && (
          <a
            href={previewUrl || `/api/v1/files/${fileId}`}
            target="_blank"
            rel="noreferrer"
            className="text-sm text-kumo-brand hover:underline"
          >
            查看文件 #{fileId}
          </a>
        )}
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (file) void upload(file)
            e.target.value = ''
          }}
        />
        <Button variant="secondary" size="sm" icon={UploadIcon} loading={uploading} onClick={() => inputRef.current?.click()}>
          选择文件
        </Button>
        {fileId && fileId > 0 && onClear && (
          <Button variant="ghost" size="sm" onClick={onClear}>
            清除
          </Button>
        )}
        <Text variant="secondary" size="xs">
          支持拖拽文件到此处
        </Text>
      </div>
      {error && (
        <Text variant="error" size="xs">
          {error}
        </Text>
      )}
    </div>
  )
}
