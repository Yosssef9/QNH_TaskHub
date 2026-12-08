/** Keep JSON for text-only updates, multipart for attached files. */
export const MAX_WORK_UPDATE_FILES = 5
export const MAX_WORK_UPDATE_FILE_BYTES = 10 * 1024 * 1024
export const WORK_UPDATE_FILE_ACCEPT = '.pdf,.png,.jpg,.jpeg,.webp,.txt,.doc,.docx,.xls,.xlsx,.ppt,.pptx'
export function workUpdateBody(field: string, text: string | null, files: readonly File[] = []) {
  if (!files.length) return { [field]: text }
  const form = new FormData()
  form.append(field, text ?? '')
  for (const file of files) form.append('files', file)
  return form
}

/** Only files associated with a currently displayed note are removed from the general list.
 * If a note is soft-deleted, its file is still accessible to the same authorized audience. */
export function unlinkedWorkFiles<T>(files: readonly T[], visibleNoteIds: ReadonlySet<number>, noteId: (file:T)=>number|null|undefined): T[] {
  return files.filter(file=>{const id=noteId(file);return id==null || !visibleNoteIds.has(id)})
}
