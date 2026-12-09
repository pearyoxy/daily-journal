import { useLayoutEffect, type RefObject } from 'react'

/** Makes a textarea one line tall at rest and as tall as its content (no inner scrolling) while typing. */
export function useAutoGrow(ref: RefObject<HTMLTextAreaElement | null>, value: string): void {
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    if (el.scrollHeight > 0) el.style.height = `${el.scrollHeight}px`
  }, [ref, value])
}
