import type { OversightScope } from '@/features/oversight/oversight.api'

export type HomeWorkspace = 'personal' | 'management'

/** A workspace preference never grants access. Only the current server scope does. */
export function resolveHomeWorkspace(
  scope: OversightScope | undefined,
  requested: string | null,
  sessionChoice: string | null,
): HomeWorkspace {
  if (!scope?.canManage) return 'personal'
  if (requested === 'personal' || requested === 'management') return requested
  if (sessionChoice === 'personal' || sessionChoice === 'management') return sessionChoice
  return scope.groups.length > 0 ? 'management' : 'personal'
}
