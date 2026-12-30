import { Button } from '@cloudflare/kumo/components/button'
import { LayerDialog } from '@cloudflare/kumo/components/layer-dialog'
import { CircleQuestionMark as QuestionIcon } from 'lucide-react'
import { useState, type ReactNode } from 'react'

export function TipIcon({ content, title = '帮助' }: { content: ReactNode; title?: string }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button
        type="button"
        aria-label={title}
        title={title}
        className="inline-flex align-middle text-kumo-subtle hover:text-kumo-default"
        onClick={() => setOpen(true)}
      >
        <QuestionIcon className="size-4" />
      </button>
      <LayerDialog.Root open={open} onOpenChange={setOpen}>
        <LayerDialog.Content size="base">
          <LayerDialog.Title>{title}</LayerDialog.Title>
          <LayerDialog.Body>
            <div className="text-sm leading-relaxed text-kumo-default">{content}</div>
          </LayerDialog.Body>
          <LayerDialog.Actions>
            <Button variant="primary" onClick={() => setOpen(false)}>
              知道了
            </Button>
          </LayerDialog.Actions>
        </LayerDialog.Content>
      </LayerDialog.Root>
    </>
  )
}
