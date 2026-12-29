// @vitest-environment jsdom
import '@/test/setup'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useState } from 'react'
import { i18n } from '@/i18n'
import { WorkUpdateFilePicker } from './WorkUpdateFilePicker'

beforeEach(async()=>{await i18n.changeLanguage('en')})
afterEach(()=>vi.restoreAllMocks())
it('opens a locally selected image without an API call and removes the unsaved file immediately',async()=>{
  const create=vi.fn(()=> 'blob:test-image'), revoke=vi.fn()
  const oldCreate=URL.createObjectURL,oldRevoke=URL.revokeObjectURL
  URL.createObjectURL=create;URL.revokeObjectURL=revoke
  try {
    const file=new File(['image data'],'photo.png',{type:'image/png'})
    function Harness(){const [files,setFiles]=useState([file]);return <WorkUpdateFilePicker files={files} onChange={setFiles} disabled={false}/>}
    const {unmount}=render(<Harness/>)
    await waitFor(()=>expect(create).toHaveBeenCalled())
    fireEvent.click(screen.getByRole('button',{name:i18n.t('attachments.previewFile',{name:'photo.png'})}))
    expect(await screen.findByRole('dialog')).toBeVisible()
    await waitFor(()=>expect(screen.getByAltText('photo.png')).toHaveAttribute('src','blob:test-image'))
    fireEvent.click(screen.getByRole('button',{name:i18n.t('common.close')}))
    expect(revoke).toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button',{name:i18n.t('attachments.removeFromUpdate',{name:'photo.png'})}))
    expect(screen.queryByText('photo.png')).not.toBeInTheDocument()
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    unmount()
  } finally { URL.createObjectURL=oldCreate;URL.revokeObjectURL=oldRevoke }
})
it('offers download for unsupported document previews without uploading',()=>{
  const file=new File(['doc'],'report.docx')
  render(<WorkUpdateFilePicker files={[file]} onChange={vi.fn()} disabled={false}/>)
  expect(screen.getByRole('button',{name:i18n.t('attachments.downloadFile',{name:file.name})})).toBeEnabled()
  expect(screen.queryByRole('button',{name:i18n.t('attachments.previewFile',{name:file.name})})).not.toBeInTheDocument()
})
