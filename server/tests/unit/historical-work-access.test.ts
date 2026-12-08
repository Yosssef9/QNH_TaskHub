import {describe,expect,it} from 'vitest';
import {canReadHistoricalWork,directHistoricalScopes} from '../../src/modules/task-details/historical-work-access.js';
const scopes=directHistoricalScopes(459,[
  {assigneeUserId:459,subtaskId:null,isActive:true},
  {assigneeUserId:459,subtaskId:7,isActive:true},
  {assigneeUserId:459,subtaskId:8,isActive:false},
  {assigneeUserId:183,subtaskId:9,isActive:true},
]);
const base={actorId:459,ownerId:274,authorId:459,subtaskId:7,isAssignee:true,externalShare:false,scopes};
describe('Historical authored work authorization',()=>{
  it('includes only current direct scopes',()=>expect([...scopes]).toEqual([null,7]));
  it('allows the author in a current scope',()=>expect(canReadHistoricalWork(base)).toBe(true));
  it('allows the author’s main summary',()=>expect(canReadHistoricalWork({...base,subtaskId:null})).toBe(true));
  it('rejects an inactive scope',()=>expect(canReadHistoricalWork({...base,subtaskId:8})).toBe(false));
  it('rejects another principal’s scope',()=>expect(canReadHistoricalWork({...base,subtaskId:9})).toBe(false));
  it('rejects a peer’s note in the same scope',()=>expect(canReadHistoricalWork({...base,authorId:183})).toBe(false));
  it('rejects viewer and share-only access',()=>{
    expect(canReadHistoricalWork({...base,isAssignee:false})).toBe(false);
    expect(canReadHistoricalWork({...base,externalShare:true})).toBe(false);
  });
  it('allows task owners to see their task’s original work',()=>expect(canReadHistoricalWork({...base,actorId:274,scopes:new Set()})).toBe(true));
});
