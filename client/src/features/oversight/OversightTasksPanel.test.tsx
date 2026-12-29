// @vitest-environment jsdom
import '@/test/setup'
import { render,screen,waitFor,within,fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient,QueryClientProvider } from '@tanstack/react-query'
import { beforeEach,describe,expect,it,vi } from 'vitest'
import { i18n } from '@/i18n'
import { ThemeContext } from '@/app/providers/theme-context'
import { MuiDateProvider } from '@/app/providers/MuiDateProvider'
import { OversightTasksPanel } from './OversightTasksPanel'
import { sampleDashboard,sampleScope } from './management-dashboard.fixture'
import { getManagementDashboard } from './oversight.api'
vi.mock('./oversight.api',()=>({getManagementDashboard:vi.fn()}))
vi.mock('@/features/tasks/components/TaskDetailsDrawer',()=>({TaskDetailsDrawer:({taskId}:{taskId:number})=><div>Drawer {taskId}</div>}))
vi.mock('@/features/tasks/hooks/use-tasks',()=>({useTaskDetails:()=>({isPending:false,isError:false,data:{activity:[],subtasks:[],attachments:[],completionSummaryEntries:[]}})}))
function show(){return render(<QueryClientProvider client={new QueryClient({defaultOptions:{queries:{retry:false}}})}><ThemeContext.Provider value={{theme:'light',resolvedTheme:'light',setTheme:()=>{}}}><MuiDateProvider><OversightTasksPanel scope={sampleScope} actorId={1}/></MuiDateProvider></ThemeContext.Provider></QueryClientProvider>)}
beforeEach(async()=>{await i18n.changeLanguage('en');vi.mocked(getManagementDashboard).mockResolvedValue(sampleDashboard)})
describe('management dashboard',()=>{
  it('shows progressive loading count instead of monitoring pagination',async()=>{
    show();await screen.findByText('Daily executive summary')
    expect(screen.getByText(`Showing ${sampleDashboard.items.length} of ${sampleDashboard.counts.tableTotal} tasks`)).toBeInTheDocument()
    expect(getManagementDashboard).toHaveBeenCalledWith(expect.objectContaining({page:1}))
    const table=screen.getByRole('table')
    expect(table.parentElement).toHaveClass('relative','overscroll-contain')
    expect(table.parentElement!.lastElementChild).toHaveClass('relative')
    const monitoring=screen.getByRole('heading',{name:'Task monitoring'}).parentElement!.parentElement!
    expect(monitoring.parentElement!.lastElementChild).toBe(monitoring)

  })
  it('renders all full dashboard sections and uses a selected single group',async()=>{
    show();expect(await screen.findByText('Daily executive summary')).toBeInTheDocument();
    for(const title of ['Requires attention','Task breakdown','Task status distribution','Task monitoring'])expect(screen.getByText(title)).toBeInTheDocument()
    const daily=screen.getByRole('heading',{name:'Daily executive summary'}).parentElement!.parentElement!
    const attention=screen.getByRole('heading',{name:'Requires attention'}).parentElement!.parentElement!
    const breakdown=screen.getByRole('heading',{name:'Task breakdown'}).parentElement!.parentElement!
    const distribution=screen.getByRole('heading',{name:'Task status distribution'}).parentElement!.parentElement!
    expect(daily.parentElement).toBe(breakdown.parentElement)
    expect(attention.parentElement).toBe(distribution.parentElement)
    expect(daily.parentElement).toBe(attention.parentElement)
    expect([...daily.parentElement!.children]).toEqual([daily,attention,breakdown,distribution])
    expect(getManagementDashboard).toHaveBeenCalledWith(expect.objectContaining({groupId:3}))
    expect(screen.queryByText(/view all/i)).not.toBeInTheDocument()
  })
  it('filters monitoring via metric and preserves ability to type search',async()=>{
    const user=userEvent.setup();show();await screen.findByText('Daily executive summary')
    await user.click(screen.getByRole('button',{name:'Updated on report date 12'}))
    await waitFor(()=>expect(getManagementDashboard).toHaveBeenLastCalledWith(expect.objectContaining({metric:'UPDATED'})))
    const search=screen.getByRole('searchbox',{name:'Search tasks, people, departments, lists or groups'})
    await user.type(search,'patient')
    expect(search).toHaveValue('patient')
    await waitFor(()=>expect(getManagementDashboard).toHaveBeenLastCalledWith(expect.objectContaining({search:'patient'})),{timeout:5000})
  })
  it('searches both analytics tabs locally and preserves the original bar proportions',async()=>{
    const user=userEvent.setup();show();await screen.findByText('Daily executive summary')
    const panel=screen.getByRole('heading',{name:'Task breakdown'}).parentElement!.parentElement!
    const search=within(panel).getByRole('searchbox',{name:'Search departments'})
    const weight=within(panel).getByRole('button',{name:/Nursing/}).querySelector<HTMLElement>('[data-segment="todo"]')!.style.flexGrow
    const calls=vi.mocked(getManagementDashboard).mock.calls.length
    await user.type(search,'التمريض')
    expect(search).toHaveValue('التمريض')
    await waitFor(()=>{
      expect(within(panel).queryByRole('button',{name:/Quality Management/})).not.toBeInTheDocument()
      expect(within(panel).getByRole('button',{name:/Nursing/})).toBeInTheDocument()
    })
    expect(within(panel).getByRole('button',{name:/Nursing/}).querySelector<HTMLElement>('[data-segment="todo"]')!.style.flexGrow).toBe(weight)
    await user.click(within(panel).getByRole('button',{name:'Employee'}))
    const employeeSearch=await within(panel).findByRole('searchbox',{name:'Search employee name or code'})
    expect(employeeSearch).toHaveValue('')
    await user.type(employeeSearch,'3001')
    await waitFor(()=>{
      expect(within(panel).queryByRole('button',{name:/Omar Ali/})).not.toBeInTheDocument()
      expect(within(panel).getByRole('button',{name:/Sara Ahmed/})).toBeInTheDocument()
    })
    expect(within(panel).getByRole('button',{name:/Sara Ahmed/})).toBeInTheDocument()
    await user.clear(employeeSearch);await user.type(employeeSearch,'not-found')
    expect(await within(panel).findByText('No matching results')).toBeInTheDocument()
    expect(vi.mocked(getManagementDashboard).mock.calls.length).toBe(calls)
  })
  it('renders a disjoint red overdue segment in both department and employee bars',async()=>{
    const user=userEvent.setup();show();await screen.findByText('Daily executive summary')
    const department=screen.getByRole('button',{name:/Quality Management/})
    expect(department.querySelector('[data-segment="overdue"]')).toHaveAttribute('data-count','2')
    expect(department.querySelector('[data-segment="todo"]')).toHaveAttribute('data-count','2')
    const segments=[...department.querySelectorAll<HTMLElement>('[data-segment]')]
    expect(segments.every(segment=>Number(segment.style.flexGrow)===Number(segment.dataset.count))).toBe(true)
    expect(segments[0]!.parentElement).toHaveClass('w-full','min-w-0')
    expect(segments.every(segment=>segment.classList.contains('basis-0'))).toBe(true)
    expect([...department.querySelectorAll('[data-count]')].reduce((n,el)=>n+Number(el.getAttribute('data-count')),0)).toBe(18)
    await user.click(screen.getByRole('button',{name:'Employee'}))
    const employee=await screen.findByRole('button',{name:/Sara Ahmed/})
    expect(employee.querySelector('[data-segment="overdue"]')).toHaveAttribute('data-count','3')
    expect(employee.querySelector('[data-segment="todo"]')).toHaveAttribute('data-count','1')
    expect([...employee.querySelectorAll('[data-count]')].reduce((n,el)=>n+Number(el.getAttribute('data-count')),0)).toBe(20)
  })
  it('selects and clears a chart filter, retains alternate categories, and sorts the complete result via API',async()=>{
    const user=userEvent.setup();show();await screen.findByText('Daily executive summary')
    const department=screen.getByRole('button',{name:/Quality Management/})
    await user.click(department)
    await waitFor(()=>expect(getManagementDashboard).toHaveBeenLastCalledWith(expect.objectContaining({departmentId:1,page:1})))
    expect(screen.getByRole('button',{name:/Nursing/})).toBeVisible()
    expect(department).toHaveAttribute('aria-pressed','true')
    await user.click(screen.getByRole('button',{name:'Remove filter: Quality Management'}))
    await waitFor(()=>expect(vi.mocked(getManagementDashboard).mock.lastCall?.[0].departmentId).toBeUndefined())
    const header=within(screen.getByRole('table')).getByRole('button',{name:'Task'})
    await user.click(header)
    await waitFor(()=>expect(getManagementDashboard).toHaveBeenLastCalledWith(expect.objectContaining({sort:'TITLE',sortDirection:'asc',page:1})))
    await user.click(header)
    await waitFor(()=>expect(getManagementDashboard).toHaveBeenLastCalledWith(expect.objectContaining({sort:'TITLE',sortDirection:'desc',page:1})))
  })
  it('opens the entire monitoring row and not only the title',async()=>{
    show();await screen.findByText('Daily executive summary')
    const row=within(screen.getByRole('table')).getAllByRole('row')[1]!
    fireEvent.click(within(row).getByText('Quality Management'))
    expect(screen.getByText('Drawer 1')).toBeInTheDocument()
  })
  it('navigates report days and hides zero pagination',async()=>{
    const user=userEvent.setup();vi.mocked(getManagementDashboard).mockResolvedValue({...sampleDashboard,feed:[],attention:[],items:[],counts:{tableTotal:0,feedTotal:0,attentionTotal:0}})
    show();await screen.findByText('Daily executive summary')
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
    const original=vi.mocked(getManagementDashboard).mock.lastCall?.[0].date
    await user.click(screen.getByRole('button',{name:'Previous report day'}))
    await waitFor(()=>expect(vi.mocked(getManagementDashboard).mock.lastCall?.[0].date).not.toBe(original))
    await user.click(screen.getByRole('button',{name:'Today'}))
    await waitFor(()=>expect(getManagementDashboard).toHaveBeenLastCalledWith(expect.objectContaining({date:original})))
  })
  it('searches the full daily activity feed and filters by activity category',async()=>{
    const user=userEvent.setup();show();await screen.findByText('Daily executive summary')
    const search=screen.getByRole('searchbox',{name:'Search tasks, names or departments'})
    await user.type(search,'Sara')
    await waitFor(()=>expect(getManagementDashboard).toHaveBeenLastCalledWith(expect.objectContaining({feedSearch:'Sara',feedPage:1})))
    await user.click(screen.getByRole('combobox',{name:'Activity type'}))
    await user.click(screen.getByRole('option',{name:'Completions'}))
    await waitFor(()=>expect(getManagementDashboard).toHaveBeenLastCalledWith(expect.objectContaining({feedType:'COMPLETED',feedPage:1})))
  })
  it('opens existing task drawer without navigating',async()=>{
    show();await screen.findByText('Daily executive summary')
    const expand=screen.getByRole('button',{name:'Expand updates: Patient journey improvement'})
    await userEvent.click(expand)
    expect(expand).toHaveAttribute('aria-expanded','true')
    expect(screen.queryByText('Drawer 1')).not.toBeInTheDocument()
    const card=expand.closest('article')!
    await userEvent.click(within(card).getByRole('button',{name:'Open task details'}))
    expect(screen.getByText('Drawer 1')).toBeInTheDocument()
  })
  it('displays a full task hierarchy and sends group and list filters before paging',async()=>{
    const user=userEvent.setup();show();await screen.findByText('Daily executive summary')
    const hierarchy=within(screen.getByRole('table')).getByText('Strategic › Planning')
    const location=hierarchy.closest('td')!
    const list=within(location).getByText('Annual plan')
    expect(hierarchy.parentElement).toHaveClass('font-semibold')
    expect(list.parentElement).toHaveClass('text-xs','text-muted-foreground')
    expect(hierarchy.compareDocumentPosition(list)&Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    await user.click(screen.getByRole('button',{name:'More filters'}))
    const lists=screen.getByRole('combobox',{name:'Task list'})
    await user.click(lists)
    await user.click(screen.getByRole('option',{name:/Annual plan/}))
    await waitFor(()=>expect(getManagementDashboard).toHaveBeenLastCalledWith(expect.objectContaining({listId:1,page:1})))
    await user.click(screen.getByRole('combobox',{name:'Group / nested group'}))
    await user.click(screen.getAllByRole('option',{name:/Strategic/}).find(el=>el.textContent?.startsWith('Strategic'))!)
    await waitFor(()=>expect(getManagementDashboard).toHaveBeenLastCalledWith(expect.objectContaining({listId:1,taskGroupId:10,page:1})))
    await user.click(screen.getByRole('button',{name:/More filters/}))
    expect(screen.getByRole('button',{name:/More filters/})).toHaveAttribute('aria-expanded','false')
    expect(screen.getByRole('button',{name:/Remove filter: Strategic/})).toBeInTheDocument()
  })
  it('retains the prior report with its original date while a new date is fetching',async()=>{
    const user=userEvent.setup();show();await screen.findByText('Daily executive summary')
    vi.mocked(getManagementDashboard).mockImplementationOnce(()=>new Promise(()=>{}))
    await user.click(screen.getByRole('button',{name:'Previous report day'}))
    expect(await screen.findByText(/showing previous report/i)).toBeInTheDocument()
    expect(screen.getByText('Daily executive summary')).toBeInTheDocument()
    expect(screen.getByRole('table')).toBeInTheDocument()
  })

})


