import type { MouseEvent } from 'react'

/** Click anywhere on a task surface except its own independent controls.
 * Keep the native title button/link as the keyboard activation target.
 * Ignore portal events and text selection; never intercept drag handles.
 */
export function taskSurfaceClick(open: () => void) {
  return (event: MouseEvent<HTMLElement>) => {
    const target = event.target
    if (event.defaultPrevented || !(target instanceof Element) || !event.currentTarget.contains(target)) return
    const control=target.closest('button,a,input,select,textarea,label,[role="button"],[role="checkbox"],[role="menuitem"],[role="combobox"],[contenteditable="true"],[data-task-surface-ignore]')
    if (control && control!==event.currentTarget && event.currentTarget.contains(control)) return
    if (window.getSelection()?.toString()) return
    open()
  }
}
