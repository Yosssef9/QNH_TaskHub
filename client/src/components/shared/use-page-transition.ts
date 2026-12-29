import { useLayoutEffect, useRef } from 'react'

/** Animate committed pages only; never clone interactive rows or remount headers. */
export function usePageTransition(page: number, pending: boolean, scopeKey?: string) {
  const ref = useRef<HTMLDivElement>(null)
  const previous = useRef(page)
  const previousScope = useRef(scopeKey)
  const height = useRef(0)
  useLayoutEffect(() => {
    const node = ref.current
    if (!node) return
    if (previousScope.current !== scopeKey) {
      previousScope.current = scopeKey
      node.style.minHeight = ""
      height.current = 0
    }
    if (!pending && previous.current === page) {
      height.current = node.clientHeight
    }
  }, [page, pending, scopeKey])
  useLayoutEffect(() => {
    if (pending || previous.current === page) return
    previous.current = page
    const node = ref.current
    if (!node) return
    if (scopeKey !== undefined && height.current > 0) node.style.minHeight = `${height.current}px`
    node.scrollTop = 0
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    const rows = node.querySelectorAll<HTMLElement>('tbody, [data-page-rows]')
    const animations = Array.from(rows).flatMap(row => typeof row.animate === 'function'
      ? [row.animate([{ opacity: 0.35 }, { opacity: 1 }], { duration: 180, easing: 'ease-out' })] : [])
    return () => animations.forEach(animation => animation.cancel())
  }, [page, pending, scopeKey])
  return ref
}
