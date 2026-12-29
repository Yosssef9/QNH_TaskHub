// @vitest-environment jsdom
import '@/test/setup'
import {render,screen,within} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {QueryClient,QueryClientProvider} from '@tanstack/react-query'
import {beforeEach,expect,it,vi} from 'vitest'
import {i18n} from '@/i18n'
import {DailyTaskCard,DayEvents} from './DailyExecutiveSummary'
import {collaborativeApi} from '@/features/tasks/assignment/collaboration.api'
import {downloadAttachment} from '@/features/tasks/api/tasks.api'
import {sampleDashboard} from './management-dashboard.fixture'
import type {TaskActivity,TaskAttachment,TaskCompletionSummaryEntry} from '@/features/tasks/types/task.types'
const history:TaskActivity[]=[
  {id:1,actorUserId:10,actorName:'History actor',activityType:'CREATED',eventData:null,createdAtUtc:'2026-12-28T05:00:00Z'},
  ...Array.from({length:8},(_,i):TaskActivity=>({id:i+2,actorUserId:10,actorName:'History actor',activityType:'COLLAB_ASSIGNED',eventData:{assigneeName:'Historical employee '+(i+1),assigneeUserId:i+100},createdAtUtc:'2026-12-28T05:00:05Z'})),
  {id:10,actorUserId:10,actorName:'History actor',activityType:'TAGS_CHANGED',eventData:null,createdAtUtc:'2026-12-28T05:00:10Z'},
  {id:11,actorUserId:10,actorName:'History actor',activityType:'STATUS_CHANGED',eventData:{from:'TODO',to:'IN_PROGRESS'},createdAtUtc:'2026-12-28T05:00:15Z'}
]
const summary:TaskCompletionSummaryEntry={id:7,editVersion:1,editedAtUtc:null,authorUserId:4,authorName:'Youssef Ibrahim',content:'Updated budget.',createdAtUtc:'2026-12-28T06:00:00Z'}
const file=(name:string,id:string,at:string,linked=false):TaskAttachment=>({id,originalFileName:name,uploadedAtUtc:at,taskId:1,subtaskId:null,mimeType:'application/pdf',fileExtension:'.pdf',sizeBytes:100,uploadedByUserId:4,uploadedByName:'Youssef Ibrahim',...(linked?{completionSummaryEntryId:7}:{})})
const files=[file('linked.pdf','1','2026-12-28T06:00:00Z',true),file('general.pdf','2','2026-12-28T06:01:00Z'),file('out-of-day.pdf','3','2026-12-27T06:00:00Z',true),{...file('subtask.pdf','4','2026-12-28T06:05:00Z'),subtaskWorkNoteEntryId:7,subtaskId:4}]
const subtasks=[{id:4,title:'Subtask with same entry ID',workNoteEntries:[{...summary,subtaskId:4,content:'Subtask work.',createdAtUtc:'2026-12-28T06:05:00Z'}]}]
vi.mock('@/features/tasks/api/tasks.api',()=>({downloadAttachment:vi.fn().mockResolvedValue(undefined),getAttachmentPreview:vi.fn()}))
vi.mock('@/features/tasks/assignment/collaboration.api',()=>({collaborativeApi:{
  view:vi.fn().mockResolvedValue({notes:[{id:7,assignmentId:55,note:'Collaborative work.',createdAtUtc:'2026-12-28T06:10:00Z',editedAtUtc:null,authorName:'Collaborator',authorUserId:6,editVersion:1}],files:[{id:'5',workEntryId:7,assignmentId:55,originalFileName:'collab.pdf',uploadedAtUtc:'2026-12-28T06:10:00Z'}]}),
  download:vi.fn().mockResolvedValue(undefined),
}}))
vi.mock('@/features/tasks/hooks/use-tasks',()=>({useTaskDetails:(id:number)=>({isPending:false,isError:false,data:{activity:history,subtasks,completionSummaryEntries:[summary],attachments:files,collaborationActive:id===999}})}))
beforeEach(async()=>{await i18n.changeLanguage('en')})
it('shows a compact card, a consolidated historical roster and one shared actor heading',async()=>{
  const task={...sampleDashboard.feed[0]!,eventCount:11,dayHighlights:[{category:'ASSIGNED' as const,count:8},{category:'CREATED' as const,count:1}]}
  const onOpen=vi.fn(),onToggle=vi.fn()
  const user=userEvent.setup()
  const wrap=(expanded:boolean)=><QueryClientProvider client={client}><DailyTaskCard task={task} date="2026-12-28" departments="Finance" owner="Owner" onOpen={onOpen} expanded={expanded} onToggle={onToggle}/></QueryClientProvider>
  const client=new QueryClient({defaultOptions:{queries:{retry:false}}})
  const {rerender}=render(wrap(false))
  expect(screen.getByText(/8 assignment changes/)).toBeVisible()
  expect(screen.queryByText('History actor')).not.toBeInTheDocument()
  await user.click(screen.getByRole('button',{name:/Expand updates/}))
  expect(onToggle).toHaveBeenCalledOnce();expect(onOpen).not.toHaveBeenCalled()
  rerender(wrap(true))
  const changes=screen.getByRole('button',{name:'Recorded changes (11)'})
  expect(changes).toHaveAttribute('aria-expanded','false')
  await user.click(changes)
  expect(changes).toHaveAttribute('aria-expanded','true')
  expect(await screen.findByText('Assigned 8 employees')).toBeVisible()
  expect(screen.getAllByText('History actor')).toHaveLength(1)
  const secondary=screen.getByRole('button',{name:'1 additional changes'})
  expect(secondary).toHaveAttribute('aria-expanded','false')
  await user.click(secondary)
  expect(secondary).toHaveAttribute('aria-expanded','true')
  await user.click(screen.getByRole('button',{name:i18n.t('tasks.teamCards.viewTeam')}))
  expect(await screen.findByText('Historical employee 8')).toBeVisible()
  expect(screen.queryByText('Sara Ahmed')).not.toBeInTheDocument()
  await user.keyboard('{Escape}')
  await user.click(within(screen.getByRole('article')).getByRole('button',{name:'Open task details'}))
  expect(onOpen).toHaveBeenCalledOnce()
})

it('keeps tasks in independent accessible containers and isolates mixed-script work metadata and linked files',async()=>{
  await i18n.changeLanguage('ar')
  const client=new QueryClient({defaultOptions:{queries:{retry:false}}})
  const task={...sampleDashboard.feed[0]!,title:'متابعة المشروع Finance'}
  const next={...task,id:task.id+100,title:'المهمة التالية'}
  const onOpen=vi.fn(),onToggle=vi.fn()
  render(<QueryClientProvider client={client}><section dir="rtl">
    <DailyTaskCard task={task} date="2026-12-28" departments="Finance" owner="Youssef Ibrahim" onOpen={onOpen} expanded onToggle={onToggle}/>
    <DailyTaskCard task={next} date="2026-12-28" departments="Finance" owner="Youssef Ibrahim" onOpen={onOpen} expanded={false} onToggle={onToggle}/>
  </section></QueryClientProvider>)
  const [first,second]=screen.getAllByRole('article')
  expect(first?.parentElement).toBe(second?.parentElement)
  const firstToggle=within(first!).getByRole('button',{name:i18n.t('management.expandUpdates',{title:task.title})})
  const secondToggle=within(second!).getByRole('button',{name:i18n.t('management.expandUpdates',{title:next.title})})
  expect(firstToggle).toHaveAttribute('aria-expanded','true')
  expect(secondToggle).toHaveAttribute('aria-expanded','false')
  expect(firstToggle.getAttribute('aria-controls')).not.toBe(secondToggle.getAttribute('aria-controls'))
  const note=within(first!).getByText('Updated budget.').closest('li')!
  expect(within(note).getByText('Youssef Ibrahim').tagName).toBe('BDI')
  expect(note.querySelector('time')).toHaveAttribute('datetime','2026-12-28T06:00:00Z')
  expect(within(note).getByRole('button',{name:i18n.t('attachments.downloadFile',{name:'linked.pdf'})})).toBeVisible()
  expect(within(note).queryByText('general.pdf')).not.toBeInTheDocument()
  expect(within(first!).getAllByText('linked.pdf')).toHaveLength(1)
  expect(within(first!).getByText('general.pdf')).toBeVisible()
  expect(within(first!).queryByText('out-of-day.pdf')).not.toBeInTheDocument()
  expect(within(second!).queryByText('Updated budget.')).not.toBeInTheDocument()
  await userEvent.click(secondToggle)
  expect(onToggle).toHaveBeenCalledOnce()
  expect(onOpen).not.toHaveBeenCalled()
})


it('keeps completion, subtask and collaborative links distinct even when entry IDs overlap and uses existing download APIs',async()=>{
  const client=new QueryClient({defaultOptions:{queries:{retry:false}}})
  render(<QueryClientProvider client={client}><DayEvents taskId={999} date="2026-12-28"/></QueryClientProvider>)
  const collab=(await screen.findByText('Collaborative work.')).closest('li')!
  const subtask=screen.getByText('Subtask work.').closest('li')!
  const summaryRow=screen.getByText('Updated budget.').closest('li')!
  const button=(row:HTMLElement,name:string)=>within(row).getByRole('button',{name:i18n.t('attachments.downloadFile',{name})})
  expect(button(collab,'collab.pdf')).toBeVisible()
  expect(button(subtask,'subtask.pdf')).toBeVisible()
  expect(button(summaryRow,'linked.pdf')).toBeVisible()
  expect(within(summaryRow).queryByText('subtask.pdf')).not.toBeInTheDocument()
  expect(within(collab).queryByText('linked.pdf')).not.toBeInTheDocument()
  expect(screen.getAllByText('collab.pdf')).toHaveLength(1)
  expect(screen.getAllByText('subtask.pdf')).toHaveLength(1)
  await userEvent.click(button(collab,'collab.pdf'))
  expect(collaborativeApi.download).toHaveBeenCalledWith('5','collab.pdf')
  await userEvent.click(button(summaryRow,'linked.pdf'))
  expect(downloadAttachment).toHaveBeenCalledWith(files[0])
})

it('keeps recorded changes collapsed independently while work remains visible',async()=>{
  const client=new QueryClient({defaultOptions:{queries:{retry:false}}})
  const user=userEvent.setup()
  render(<QueryClientProvider client={client}><DayEvents taskId={1} date="2026-12-28"/><DayEvents taskId={2} date="2026-12-28"/></QueryClientProvider>)
  const [first,second]=screen.getAllByRole('button',{name:'Recorded changes (11)'})
  expect(first).toHaveAttribute('aria-expanded','false')
  expect(second).toHaveAttribute('aria-expanded','false')
  expect(first!.getAttribute('aria-controls')).not.toBe(second!.getAttribute('aria-controls'))
  await user.click(first!)
  expect(first).toHaveAttribute('aria-expanded','true')
  expect(second).toHaveAttribute('aria-expanded','false')
  await user.click(first!)
  expect(first).toHaveAttribute('aria-expanded','false')
  for(const note of screen.getAllByText('Updated budget.'))expect(note).toBeVisible()
})
