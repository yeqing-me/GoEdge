import { Button } from '@cloudflare/kumo/components/button'
import { Popover } from '@cloudflare/kumo/components/popover'
import { RotateCcw as ArrowCounterClockwiseIcon, Palette as PaletteIcon } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { applyThemePreviewHue } from '@/lib/theme'

export function ThemeColorPicker({
  hue,
  isDefault,
  onHueCommit,
  onReset,
}: {
  hue: number
  isDefault: boolean
  onHueCommit: (hue: number) => void
  onReset: () => void
}) {
  const [draftHue, setDraftHue] = useState(hue)
  const draftHueRef = useRef(hue)
  const committedHueRef = useRef(hue)
  const frameRef = useRef<number | null>(null)
  const pendingHueRef = useRef<number | null>(null)

  useEffect(() => {
    setDraftHue(hue)
    draftHueRef.current = hue
    committedHueRef.current = hue
  }, [hue])

  useEffect(() => {
    return () => {
      if (frameRef.current !== null) {
        window.cancelAnimationFrame(frameRef.current)
        frameRef.current = null
      }
    }
  }, [])

  const previewHue = useCallback((next: number) => {
    pendingHueRef.current = next
    if (frameRef.current !== null) {
      return
    }
    frameRef.current = window.requestAnimationFrame(() => {
      frameRef.current = null
      const pending = pendingHueRef.current
      pendingHueRef.current = null
      if (pending !== null) {
        applyThemePreviewHue(pending)
      }
    })
  }, [])

  function handleHueChange(next: number) {
    setDraftHue(next)
    draftHueRef.current = next
    previewHue(next)
  }

  function commitHue() {
    const next = draftHueRef.current
    if (next === committedHueRef.current) {
      return
    }
    if (frameRef.current !== null) {
      window.cancelAnimationFrame(frameRef.current)
      frameRef.current = null
    }
    pendingHueRef.current = null
    committedHueRef.current = next
    applyThemePreviewHue(next)
    onHueCommit(next)
  }

  return (
    <Popover.Root>
      <Popover.Trigger
        render={
          <Button
            variant="ghost"
            icon={PaletteIcon}
            aria-label="主题色"
            title="主题色"
            className="size-8 justify-center p-0"
          />
        }
      />
      <Popover.Portal>
        <Popover.Positioner side="bottom" align="end" sideOffset={8} className="z-50">
          <Popover.Popup className="w-80 rounded-2xl px-4 py-4">
            <Popover.Arrow />
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span aria-hidden="true" className="h-4 w-1 rounded-md bg-kumo-brand" />
                <Popover.Title className="text-base leading-6 font-semibold">主题色</Popover.Title>
                {!isDefault && (
                  <Button
                    variant="ghost"
                    shape="square"
                    size="sm"
                    icon={ArrowCounterClockwiseIcon}
                    aria-label="恢复默认"
                    title="恢复默认"
                    className="bg-kumo-tint text-kumo-brand hover:bg-kumo-tint/80"
                    onClick={onReset}
                  />
                )}
              </div>
              <span className="flex h-7 min-w-10 items-center justify-center rounded-md bg-kumo-tint px-1.5 text-sm font-bold text-kumo-brand tabular-nums">
                {Math.round(draftHue)}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={360}
              step={5}
              value={draftHue}
              aria-label="主题色"
              className="theme-hue-slider mt-3 block"
              onChange={(event) => handleHueChange(Number(event.target.value))}
              onPointerUp={commitHue}
              onKeyUp={commitHue}
              onBlur={commitHue}
            />
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  )
}
