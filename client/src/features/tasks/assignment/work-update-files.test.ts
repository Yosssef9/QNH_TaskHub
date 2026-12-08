import { describe, expect, it } from 'vitest'
import { workUpdateBody, unlinkedWorkFiles } from './work-update-files'

describe('Work update attachment payload and presentation',()=>{
  it('preserves existing JSON requests without files',()=>{
    expect(workUpdateBody('note','text')).toEqual({note:'text'})
  })
  it('includes multiple files in one multipart request',()=>{
    const files=[new File(['a'],'a.pdf'),new File(['b'],'b.txt')]
    const body=workUpdateBody('completionSummary','update',files) as FormData
    expect(body.get('completionSummary')).toBe('update')
    expect(body.getAll('files').map(file=>(file as File).name)).toEqual(['a.pdf','b.txt'])
  })
  it('keeps general files and files whose linked note is no longer displayed',()=>{
    const files=[{id:'general',noteId:null},{id:'linked',noteId:4},{id:'historical',noteId:8}]
    expect(unlinkedWorkFiles(files,new Set([4]),file=>file.noteId).map(file=>file.id)).toEqual(['general','historical'])
  })
})
