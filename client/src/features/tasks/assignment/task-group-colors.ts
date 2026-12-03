import type { CSSProperties } from 'react'

export const DEFAULT_GROUP_COLOR = '#287BC1'
export const GROUP_COLOR_PALETTE = [
  { value: '#287BC1', label: 'blue' }, { value: '#098B70', label: 'teal' },
  { value: '#8562BD', label: 'purple' }, { value: '#D99127', label: 'amber' },
  { value: '#D05C77', label: 'rose' }, { value: '#64748B', label: 'slate' },
  { value: '#169EB5', label: 'cyan' },
] as const

export function validGroupColor(value: unknown): value is string {
  return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)
}

export function effectiveGroupColor(override: unknown, parentColor = DEFAULT_GROUP_COLOR): string {
  return validGroupColor(override) ? override.toUpperCase() : parentColor
}

export function groupColorStyle(color: string): CSSProperties {
  return { '--group-color': effectiveGroupColor(color) } as CSSProperties
}
