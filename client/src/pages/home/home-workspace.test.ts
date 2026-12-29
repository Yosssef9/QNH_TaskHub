import { describe, expect, it } from 'vitest'
import { sampleScope } from '@/features/oversight/management-dashboard.fixture'
import { resolveHomeWorkspace } from './home-workspace'

describe('home workspace default', () => {
  const assignmentOnly = { ...sampleScope, groups: [] }
  const ordinary = { ...assignmentOnly, ownAllowed: false, canManage: false }
  const readOnlyMember = {
    ...sampleScope,
    ownAllowed: false,
    groups: sampleScope.groups.map(group => ({ ...group, permission: 'READ_ONLY' as const })),
  }

  it('opens management for active group members regardless of edit or assignment rights', () => {
    expect(resolveHomeWorkspace(sampleScope, null, null)).toBe('management')
    expect(resolveHomeWorkspace(readOnlyMember, null, null)).toBe('management')
    expect(resolveHomeWorkspace({ ...sampleScope, groups: [...sampleScope.groups, { ...sampleScope.groups[0]!, id: 4 }] }, null, null)).toBe('management')
  })

  it('keeps personal as the default for assignment-only and ordinary users', () => {
    expect(resolveHomeWorkspace(assignmentOnly, null, null)).toBe('personal')
    expect(resolveHomeWorkspace(ordinary, null, null)).toBe('personal')
  })

  it('honors explicit links before the current session choice', () => {
    expect(resolveHomeWorkspace(sampleScope, 'personal', 'management')).toBe('personal')
    expect(resolveHomeWorkspace(sampleScope, 'management', 'personal')).toBe('management')
    expect(resolveHomeWorkspace(assignmentOnly, 'management', null)).toBe('management')
  })

  it('honors manual session choices and ignores invalid values', () => {
    expect(resolveHomeWorkspace(sampleScope, null, 'personal')).toBe('personal')
    expect(resolveHomeWorkspace(assignmentOnly, null, 'management')).toBe('management')
    expect(resolveHomeWorkspace(sampleScope, 'invalid', 'invalid')).toBe('management')
  })

  it('never derives access from a URL or stored choice', () => {
    expect(resolveHomeWorkspace(ordinary, 'management', 'management')).toBe('personal')
    expect(resolveHomeWorkspace(undefined, 'management', 'management')).toBe('personal')
  })
})
