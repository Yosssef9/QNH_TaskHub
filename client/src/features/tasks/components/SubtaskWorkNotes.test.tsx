// @vitest-environment jsdom
import '@/test/setup'
import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { i18n } from '@/i18n'
import type { Subtask } from '../types/task.types'
import { SubtaskWorkNotes } from './SubtaskWorkNotes'

const date = '2026-10-28T07:00:00Z'
const item: Subtask = {
  id:7, taskId:40, title:'Subtask', description:null, priority:'MEDIUM', isCompleted:false,
  dueDate:null, displayOrder:0, createdAtUtc:date, updatedAtUtc:null, completedAtUtc:null,
  workNoteEntries:[{id:1,subtaskId:7,authorUserId:200,authorName:'Original author',content:'Original note',createdAtUtc:date,editedAtUtc:null,editVersion:0}],
}
function actions() {
  return {actorId:200,canAdd:true,pending:false,onAdd:vi.fn(),onEdit:vi.fn(),onDelete:vi.fn()}
}
beforeEach(async()=>{await i18n.changeLanguage('en')})
afterEach(async()=>{await i18n.changeLanguage('ar')})

describe('Subtask work note history',()=>{
  it('displays historical author, content and original timestamp exactly once without mutation controls',()=>{
    const {container}=render(<SubtaskWorkNotes item={item} historical actions={actions()} />)
    expect(screen.getByText('Previous work notes (read-only)')).toBeInTheDocument()
    expect(screen.getByText('Original author')).toBeInTheDocument()
    expect(screen.getAllByText('Original note')).toHaveLength(1)
    expect(container.querySelector('time')).toHaveAttribute('datetime',date)
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })
  it('renders no empty history panel',()=>{
    const {container}=render(<SubtaskWorkNotes item={{...item,workNoteEntries:[]}} historical />)
    expect(container.firstChild).toBeNull()
  })
  it('localizes historical notes for Arabic users',async()=>{
    await i18n.changeLanguage('ar')
    render(<SubtaskWorkNotes item={item} historical />)
    expect(screen.getByText('ملاحظات التنفيذ السابقة (للقراءة فقط)')).toBeInTheDocument()
  })
  it('preserves the ordinary note composer and author controls',()=>{
    const callbacks=actions()
    render(<SubtaskWorkNotes item={item} actions={callbacks} />)
    expect(screen.getByText('Work Notes')).toBeInTheDocument()
    const textbox=screen.getByRole('textbox')
    fireEvent.change(textbox,{target:{value:' New note '}})
    fireEvent.click(screen.getByRole('button',{name:i18n.t('tasks.assignment.addNote')}))
    expect(callbacks.onAdd).toHaveBeenCalledWith('New note',expect.any(Function),[])
    expect(screen.getByRole('button',{name:i18n.t('tasks.workNoteActions.edit')})).toBeInTheDocument()
    expect(screen.getByRole('button',{name:i18n.t('tasks.workNoteActions.delete')})).toBeInTheDocument()
  })
})



describe('Attachments in a new subtask note',()=>{
  it('passes all selected files with the comment and preserves the draft until success',()=>{
    const callbacks=actions()
    render(<SubtaskWorkNotes item={item} actions={callbacks} />)
    const textbox=screen.getByRole('textbox')
    fireEvent.change(textbox,{target:{value:'Work with evidence'}})
    const files=[new File(['a'],'a.pdf'),new File(['b'],'b.txt')]
    fireEvent.change(screen.getByLabelText(i18n.t('attachments.addToUpdate')),{target:{files}})
    expect(screen.getByText('a.pdf')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button',{name:i18n.t('tasks.assignment.addNote')}))
    expect(callbacks.onAdd).toHaveBeenCalledWith('Work with evidence',expect.any(Function),files)
    expect(screen.getByText('b.txt')).toBeInTheDocument()
  })
})
