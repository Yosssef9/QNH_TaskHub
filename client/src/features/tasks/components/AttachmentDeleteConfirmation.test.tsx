// @vitest-environment jsdom
import '@/test/setup'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { i18n } from '@/i18n'
import { AttachmentDeleteConfirmation } from './AttachmentDeleteConfirmation'

beforeEach(async()=>{await i18n.changeLanguage('en')})
it('displays the exact saved filename and confirms only when allowed, not during deletion',()=>{
  const onConfirm=vi.fn(),onCancel=vi.fn()
  const {rerender}=render(<AttachmentDeleteConfirmation name="report.pdf" pending={false} allowed onConfirm={onConfirm} onCancel={onCancel}/>)
  expect(screen.getByRole('alertdialog')).toHaveTextContent('report.pdf')
  expect(onConfirm).not.toHaveBeenCalled()
  fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button',{name:'Cancel'}))
  expect(onCancel).toHaveBeenCalledOnce()
  expect(onConfirm).not.toHaveBeenCalled()
  rerender(<AttachmentDeleteConfirmation name="report.pdf" pending={false} allowed={false} onConfirm={onConfirm} onCancel={onCancel}/>)
  expect(within(screen.getByRole('alertdialog')).getByRole('button',{name:'Delete'})).toBeDisabled()
  rerender(<AttachmentDeleteConfirmation name="report.pdf" pending allowed onConfirm={onConfirm} onCancel={onCancel}/>)
  expect(within(screen.getByRole('alertdialog')).getByRole('button',{name:'Cancel'})).toBeDisabled()
  rerender(<AttachmentDeleteConfirmation name="report.pdf" pending={false} allowed onConfirm={onConfirm} onCancel={onCancel}/>)
  fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button',{name:'Delete'}))
  expect(onConfirm).toHaveBeenCalledOnce()
})
