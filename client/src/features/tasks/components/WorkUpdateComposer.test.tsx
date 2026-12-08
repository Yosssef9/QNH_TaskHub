// @vitest-environment jsdom
import '@/test/setup'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { i18n } from '@/i18n'
import { WorkUpdateComposer } from './WorkUpdateComposer'

beforeEach(async () => { await i18n.changeLanguage('en') })
afterEach(async () => { await i18n.changeLanguage('ar') })

describe('Shared work update composer', () => {
  it('submits text and files together and clears the draft only after success', () => {
    const onAdd = vi.fn<(text: string, done: () => void, files: File[]) => void>()
    render(<WorkUpdateComposer main pending={false} maxLength={10000} onAdd={onAdd} />)
    const input = screen.getByRole('textbox')
    const file = new File(['data'], 'evidence.txt')
    fireEvent.change(input, { target: { value: '  Update  ' } })
    fireEvent.change(screen.getByLabelText(i18n.t('attachments.addToUpdate')), { target: { files: [file] } })
    fireEvent.click(screen.getByRole('button', { name: i18n.t('tasks.assignment.addSummary') }))
    expect(onAdd).toHaveBeenCalledWith('Update', expect.any(Function), [file])
    expect(input).toHaveValue('  Update  ')
    expect(screen.getByText('evidence.txt')).toBeInTheDocument()
    act(() => onAdd.mock.calls[0]![1]())
    expect(input).toHaveValue('')
    expect(screen.queryByText('evidence.txt')).not.toBeInTheDocument()
  })
  it('blocks empty updates and disables text and files during a pending save', () => {
    const onAdd = vi.fn()
    const { rerender } = render(<WorkUpdateComposer main={false} pending={false} maxLength={4000} onAdd={onAdd} />)
    const save = screen.getByRole('button', { name: i18n.t('tasks.assignment.addNote') })
    expect(save).toBeDisabled()
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Draft' } })
    expect(save).toBeEnabled()
    rerender(<WorkUpdateComposer main={false} pending maxLength={4000} onAdd={onAdd} />)
    expect(save).toBeDisabled()
    expect(screen.getByRole('textbox')).toBeDisabled()
    expect(screen.getByLabelText(i18n.t('attachments.addToUpdate'))).toBeDisabled()
    expect(onAdd).not.toHaveBeenCalled()
  })
  it('uses the original Arabic main-task and subtask terminology and length limits', async () => {
    await i18n.changeLanguage('ar')
    const { rerender } = render(<WorkUpdateComposer main pending={false} maxLength={10000} onAdd={vi.fn()} />)
    expect(screen.getByRole('textbox')).toHaveAttribute('maxlength', '10000')
    expect(screen.getByRole('button', { name: i18n.t('tasks.assignment.addSummary') })).toBeInTheDocument()
    rerender(<WorkUpdateComposer main={false} pending={false} maxLength={4000} onAdd={vi.fn()} />)
    expect(screen.getByRole('textbox')).toHaveAttribute('maxlength', '4000')
    expect(screen.getByRole('button', { name: i18n.t('tasks.assignment.addNote') })).toBeInTheDocument()
  })
})
