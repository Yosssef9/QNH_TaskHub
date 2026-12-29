// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react'
import { expect, it } from 'vitest'
import { moveColumn, normalizeColumnOrder, useColumnOrder } from './column-order'
const defaults=['TITLE','STATUS','OWNER'] as const
it('normalizes obsolete and missing columns and reorders only selected columns',()=>{
 expect(normalizeColumnOrder(defaults,['OWNER','OLD','OWNER','TITLE'])).toEqual(['OWNER','TITLE','STATUS'])
 expect(moveColumn(defaults,'TITLE','OWNER')).toEqual(['STATUS','OWNER','TITLE'])
})
it('persists order by actor and resets independently',()=>{
 localStorage.clear()
 const {result,rerender,unmount}=renderHook(({actor})=>useColumnOrder(actor,'test',defaults),{initialProps:{actor:1}})
 act(()=>result.current.update(['OWNER','TITLE','STATUS']))
 rerender({actor:2});expect(result.current.order).toEqual(defaults)
 rerender({actor:1});expect(result.current.order).toEqual(['OWNER','TITLE','STATUS'])
 unmount()
 const second=renderHook(()=>useColumnOrder(1,'test',defaults))
 expect(second.result.current.order).toEqual(['OWNER','TITLE','STATUS'])
 act(()=>second.result.current.reset());expect(second.result.current.order).toEqual(defaults)
})
