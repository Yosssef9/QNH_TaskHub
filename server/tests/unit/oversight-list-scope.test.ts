import { beforeEach, describe, expect, it, vi } from 'vitest';
const {query,input,request}=vi.hoisted(()=>{
  const query=vi.fn();
  const input=vi.fn();
  const request=vi.fn(()=>({input,query}));
  input.mockReturnValue({input,query});
  return {query,input,request};
});
vi.mock('../../src/database/sql.js',()=>({getDatabasePool:async()=>({request}),sql:{Int:'int',Bit:'bit',BigInt:'bigint',NVarChar:()=>'',VarChar:()=>''}}));
import { oversightRepository } from '../../src/modules/oversight/oversight.repository.js';
describe('management list scope',()=>{
  beforeEach(()=>{vi.clearAllMocks();query.mockResolvedValue({recordset:[]});});
  it('denies nonmembers without assign-others permission before querying tasks',async()=>{
    expect(await oversightRepository.tasks(100,1,'','ALL')).toMatchObject({canManage:false,items:[]});
    expect(query).toHaveBeenCalledTimes(1);
  });
  it('denies guessed group IDs even to a manager',async()=>{
    expect(await oversightRepository.tasks(100,1,'','ALL',{groupId:999,ownAllowed:true})).toMatchObject({items:[]});
    expect(query).toHaveBeenCalledTimes(1);
  });
  it('restricts nongroup managers to their own externally assigned tasks and applies filters before paging',async()=>{
    await oversightRepository.tasks(100,2,'project','ACTIVE',{ownAllowed:true,ownerScope:'MINE'});
    expect(query).toHaveBeenCalledTimes(2);
    const sql=String(query.mock.calls[1]?.[0]);
    expect(sql).toContain('@groupId IS NULL AND @ownAllowed=1 AND t.owner_user_id=@actor');
    expect(sql).toContain('viewer.user_id=@actor');
    expect(sql).toContain('(@ownerId IS NULL OR t.owner_user_id=@ownerId)');
    expect(sql.indexOf('@ownerScope=')).toBeLessThan(sql.indexOf('OFFSET @offset'));
    expect(input).toHaveBeenCalledWith('offset','int',20);
  });
});
