// @vitest-environment jsdom
import '@/test/setup'
import { act, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { i18n } from '@/i18n'
import { ConfirmModal } from './ConfirmModal'

describe('ConfirmModal loading label', () => {
  it('follows the active language and preserves the loading guard', async () => {
    const previousLanguage = i18n.language
    const onConfirm = vi.fn()
    const onCancel = vi.fn()
    try {
      await i18n.changeLanguage('ar')
      const { rerender } = render(<ConfirmModal open loading onConfirm={onConfirm} onCancel={onCancel} />)
      expect(screen.getByRole('button', { name: 'يرجى الانتظار…' })).toBeDisabled()
      expect(screen.queryByRole('button', { name: 'Please wait…' })).not.toBeInTheDocument()
      await act(async () => { await i18n.changeLanguage('en') })
      expect(screen.getByRole('button', { name: 'Please wait…' })).toBeDisabled()
      rerender(<ConfirmModal open confirmText="Delete" onConfirm={onConfirm} onCancel={onCancel} />)
      expect(screen.getByRole('button', { name: 'Delete' })).toBeEnabled()
    } finally {
      await act(async () => { await i18n.changeLanguage(previousLanguage) })
    }
  })
})
