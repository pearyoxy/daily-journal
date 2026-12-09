import type { KeyboardEvent } from 'react'

/**
 * Enter (no Shift, not while an IME is composing) is "save"; Shift+Enter stays a newline.
 * `keyCode 229` covers Safari, which reports the Enter that ends a composition with
 * isComposing already false.
 */
export function isSaveKey(e: KeyboardEvent<HTMLTextAreaElement>): boolean {
  return e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && e.keyCode !== 229
}
