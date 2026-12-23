// @vitest-environment jsdom
import '@/test/setup'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { i18n } from '@/i18n'
import { TaskTeamIndicator } from './TaskTeamIndicator'

const summary = {
  teamTask:true, teamMemberCount:4, mainAssigneeCount:2, mainCompletedCount:1,
  teamRoster:[
    {userId:573,userName:'Yasser Hamza',userCode:'2101',email:'yasser@qnhospital.com.sa',mainAssignee:true},
    {userId:750,userName:'Sami Mubarak',userCode:'2174',email:'sami@qnhospital.com.sa',mainAssignee:true},
    {userId:801,userName:'Ahmed Ali',userCode:'2205',email:null,mainAssignee:false},
    {userId:802,userName:'Sara Saleh',userCode:'2206',email:'sara@qnhospital.com.sa',mainAssignee:false},
  ],
}
const searchableSummary = { ...summary, teamMemberCount: 5, teamRoster: [...summary.teamRoster,
  {userId:803,userName:'Fifth Member',userCode:'2207',email:'fifth@example.test',mainAssignee:false},
] }
beforeEach(async()=>{await i18n.changeLanguage('en')})
afterEach(async()=>{await i18n.changeLanguage('ar')})

describe('collaborative task card',()=>{
  it('shows team count, three initials plus overflow, and aggregate progress',()=>{
    render(<TaskTeamIndicator summary={summary} subtaskTotal={3} subtaskCompleted={2}/>)
    expect(screen.getByText('Team · 4')).toBeInTheDocument()
    expect(screen.getByText('+1')).toBeInTheDocument()
    expect(screen.getByText('Main assignments 1/2 completed')).toBeInTheDocument()
    expect(screen.getByText('Subtasks 2/3 completed')).toBeInTheDocument()
    expect(screen.queryByText('Ahmed Ali')).not.toBeInTheDocument()
  })
  it('uses a single bounded team summary in condensed mode and preserves roster details', async()=>{
    const user=userEvent.setup()
    render(<TaskTeamIndicator summary={summary} compact condensed />)
    const trigger=screen.getByRole('button',{name:'View assigned team'})
    expect(trigger).toHaveTextContent('4')
    expect(screen.queryByText('Team · 4')).not.toBeInTheDocument()
    expect(screen.queryByText('+1')).not.toBeInTheDocument()
    await user.click(trigger)
    expect(await screen.findByText('Yasser Hamza')).toBeInTheDocument()
    expect(screen.getByText('Main assignments 1/2 completed')).toBeInTheDocument()
  })
  it('opens a searchable directory including user codes, emails, and main/subtask scope',async()=>{
    const user=userEvent.setup()
    render(<TaskTeamIndicator summary={searchableSummary}/>)
    await user.click(screen.getByRole('button',{name:'View assigned team'}))
    expect(await screen.findByText('Yasser Hamza')).toBeInTheDocument()
    expect(screen.getByText('Code: 2101 · Main task')).toBeInTheDocument()
    expect(screen.getByText('Code: 2205 · Subtask only')).toBeInTheDocument()
    await user.type(screen.getByRole('textbox',{name:'Search name, code or email…'}),'sara@')
    expect(screen.getByText('Sara Saleh')).toBeInTheDocument()
    expect(screen.queryByText('Yasser Hamza')).not.toBeInTheDocument()
  })
  it.each([false, true])('does not open on hover or focus (condensed=%s)', async condensed => {
    const user = userEvent.setup()
    render(<TaskTeamIndicator summary={searchableSummary} condensed={condensed}/>)
    const trigger = screen.getByRole('button', { name: 'View assigned team' })
    await user.hover(trigger)
    await user.tab()
    expect(trigger).toHaveFocus()
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 400)) })
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
  })
  it('opens a single-assignee roster on click and toggles closed', async () => {
    const user = userEvent.setup()
    render(<TaskTeamIndicator summary={{ teamTask: false, teamMemberCount: 1, teamRoster: [summary.teamRoster[0]!] }}/>)
    const trigger = screen.getByRole('button', { name: 'View assigned team' })
    await user.hover(trigger)
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 150)) })
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
    await user.click(trigger)
    expect(await screen.findByText('Code: 2101 · Main task')).toBeInTheDocument()
    await user.unhover(trigger)
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 350)) })
    expect(trigger).toHaveAttribute('aria-expanded', 'true')
    await user.click(trigger)
    await waitFor(() => expect(trigger).toHaveAttribute('aria-expanded', 'false'))
  })
  it.each(['{Enter}', ' '])('supports keyboard activation and Escape dismissal (%s)', async key => {
    const user = userEvent.setup()
    render(<TaskTeamIndicator summary={searchableSummary}/>)
    const trigger = screen.getByRole('button', { name: 'View assigned team' })
    await user.tab()
    expect(trigger).toHaveFocus()
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
    await user.keyboard(key)
    const search = await screen.findByRole('textbox', { name: 'Search name, code or email…' })
    await user.type(search, 'sara@')
    await user.keyboard('{Escape}')
    await waitFor(() => expect(trigger).toHaveAttribute('aria-expanded', 'false'))
    await waitFor(() => expect(trigger).toHaveFocus())
    await user.keyboard('{Enter}')
    expect(await screen.findByRole('textbox')).toHaveValue('')
  })
  it('dismisses on outside click without reopening on restored focus', async () => {
    const user = userEvent.setup()
    render(<><TaskTeamIndicator summary={summary}/><button type="button">Outside</button></>)
    const trigger = screen.getByRole('button', { name: 'View assigned team' })
    await user.click(trigger)
    expect(trigger).toHaveAttribute('aria-expanded', 'true')
    await user.click(screen.getByRole('button', { name: 'Outside' }))
    await waitFor(() => expect(trigger).toHaveAttribute('aria-expanded', 'false'))
  })
})
