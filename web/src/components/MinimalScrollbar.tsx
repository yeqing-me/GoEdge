import { useCallback, useEffect, useState, type RefObject } from 'react'

export interface ScrollIndicatorState {
  progress: number
  ratio: number
  scrollable: boolean
}

const DEFAULT_SCROLL_STATE: ScrollIndicatorState = {
  progress: 0,
  ratio: 1,
  scrollable: false,
}

export function useElementScroll(
  ref: RefObject<HTMLElement | null>,
  resetKey?: string | boolean,
): ScrollIndicatorState {
  const [state, setState] = useState<ScrollIndicatorState>(DEFAULT_SCROLL_STATE)

  const update = useCallback(() => {
    const el = ref.current
    if (!el) return
    const maxScroll = el.scrollHeight - el.clientHeight
    const scrollable = maxScroll > 2
    const ratio = el.scrollHeight > 0 ? Math.min(1, Math.max(0.08, el.clientHeight / el.scrollHeight)) : 1
    const progress = scrollable ? Math.min(1, Math.max(0, el.scrollTop / maxScroll)) : 0
    setState((prev) =>
      prev.scrollable === scrollable &&
      Math.abs(prev.progress - progress) < 0.001 &&
      Math.abs(prev.ratio - ratio) < 0.001
        ? prev
        : { progress, ratio, scrollable },
    )
  }, [ref])

  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.addEventListener('scroll', update, { passive: true })

    const resizeObserver = new ResizeObserver(update)
    const observeContent = () => {
      resizeObserver.disconnect()
      resizeObserver.observe(el)
      if (el.firstElementChild) {
        resizeObserver.observe(el.firstElementChild)
      }
    }
    observeContent()
    update()

    const mutationObserver = new MutationObserver(() => {
      observeContent()
      update()
    })
    mutationObserver.observe(el, { childList: true, subtree: true })

    window.addEventListener('resize', update, { passive: true })
    return () => {
      el.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
      resizeObserver.disconnect()
      mutationObserver.disconnect()
    }
  }, [ref, update])

  useEffect(() => {
    update()
  }, [resetKey, update])

  return state
}

export function MinimalScrollbarRail({
  state,
  className = '',
}: {
  state: ScrollIndicatorState
  className?: string
}) {
  const thumbHeight = state.ratio * 100
  const thumbTop = state.progress * (100 - thumbHeight)
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none relative w-1 shrink-0 select-none ${className}`}
    >
      <div
        className={`absolute inset-x-0 rounded-full bg-muted-foreground/45 transition-opacity duration-150 ${
          state.scrollable ? 'opacity-100' : 'opacity-0'
        }`}
        style={{
          height: `${thumbHeight}%`,
          top: `${thumbTop}%`,
        }}
      />
    </div>
  )
}

export function WindowMinimalScrollbar() {
  const [state, setState] = useState<ScrollIndicatorState>(DEFAULT_SCROLL_STATE)

  useEffect(() => {
    const update = () => {
      const doc = document.documentElement
      const maxScroll = doc.scrollHeight - window.innerHeight
      const scrollable = maxScroll > 2
      const ratio = doc.scrollHeight > 0 ? Math.min(1, Math.max(0.08, window.innerHeight / doc.scrollHeight)) : 1
      const progress = scrollable ? Math.min(1, Math.max(0, window.scrollY / maxScroll)) : 0
      setState((prev) =>
        prev.scrollable === scrollable &&
        Math.abs(prev.progress - progress) < 0.001 &&
        Math.abs(prev.ratio - ratio) < 0.001
          ? prev
          : { progress, ratio, scrollable },
      )
    }

    update()
    window.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update, { passive: true })
    const resizeObserver = new ResizeObserver(update)
    resizeObserver.observe(document.documentElement)
    if (document.body) {
      resizeObserver.observe(document.body)
    }
    return () => {
      window.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
      resizeObserver.disconnect()
    }
  }, [])

  const thumbHeight = state.ratio * 100
  const thumbTop = state.progress * (100 - thumbHeight)
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed top-0 right-0 bottom-0 z-50 w-1 select-none"
    >
      <div
        className={`absolute inset-x-0 rounded-full bg-muted-foreground/45 transition-opacity duration-150 ${
          state.scrollable ? 'opacity-100' : 'opacity-0'
        }`}
        style={{
          height: `${thumbHeight}%`,
          top: `${thumbTop}%`,
        }}
      />
    </div>
  )
}
