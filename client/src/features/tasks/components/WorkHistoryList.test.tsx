// @vitest-environment jsdom
import '@/test/setup'
import {render,screen} from '@testing-library/react'
import {afterEach,beforeEach,describe,expect,it} from 'vitest'
import {i18n} from '@/i18n'
import {WorkHistoryList} from './WorkHistoryList'
import type {WorkHistoryEntry} from '../assignment/work-history'
const original:WorkHistoryEntry={id:1,key:'original:1',assignmentId:null,authorUserId:459,authorName:'Original author',content:'Historical summary',createdAtUtc:'2026-10-28T07:00:00Z',editedAtUtc:null,editVersion:0}
beforeEach(async()=>{await i18n.changeLanguage('en')})
afterEach(async()=>{await i18n.changeLanguage('ar')})
describe('Work history display',()=>{
  it('never shows a misleading empty state when historical notes exist',()=>{
    render(<WorkHistoryList entries={[original]} legacy={null} main />)
    expect(screen.getByText('Historical summary')).toBeInTheDocument()
    expect(screen.queryByText('No work updates yet.')).not.toBeInTheDocument()
    expect(screen.getByText('Read-only history')).toBeInTheDocument()
  })
  it('renders legacy content instead of a misleading empty state',()=>{
    render(<WorkHistoryList entries={[]} legacy="Legacy work" main />)
    expect(screen.getByText('Legacy work')).toBeInTheDocument()
    expect(screen.queryByText('No work updates yet.')).not.toBeInTheDocument()
  })
  it('shows the empty state only if there is no authorized content',()=>{
    render(<WorkHistoryList entries={[]} legacy={null} main />)
    expect(screen.getByText('No work updates yet.')).toBeInTheDocument()
  })
})
