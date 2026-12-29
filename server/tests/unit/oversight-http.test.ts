import express, {type RequestHandler} from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthMeData } from '../../src/modules/auth/auth.types.js';
import { errorMiddleware } from '../../src/middleware/error.middleware.js';
import { oversightAdminRouter, oversightRouter } from '../../src/modules/oversight/oversight.routes.js';
import * as dashboard from '../../src/modules/oversight/management-dashboard.repository.js';
import { oversightRepository } from '../../src/modules/oversight/oversight.repository.js';

const actor = vi.hoisted(()=>({role:'USER' as 'USER'|'ADMIN'}));
vi.mock('../../src/middleware/verifyPortalJwt.middleware.js',()=>({verifyPortalJwt:((_req,_res,next)=>next()) as RequestHandler}));
vi.mock('../../src/middleware/resolveTaskHubAccess.middleware.js',()=>({resolveTaskHubAccess:((req,_res,next)=>{
  req.authContext={user:{userId:200},access:{roleCode:actor.role,permissions:[]}} as AuthMeData;next();
}) as RequestHandler}));
function app(){
  const value=express();value.use(express.json());
  value.use('/admin/oversight',oversightAdminRouter);value.use('/oversight',oversightRouter);
  value.use(errorMiddleware);return value;
}
beforeEach(()=>{
  actor.role='USER';
  vi.spyOn(oversightRepository,'scopeData').mockResolvedValue({groups:[],ownAllowed:false,canManage:false});
  vi.spyOn(oversightRepository,'adminData').mockResolvedValue({groups:[],users:[]});
  vi.spyOn(oversightRepository,'tasks').mockResolvedValue({groups:[],items:[],total:0,page:1,ownAllowed:false,canManage:false});
  vi.spyOn(oversightRepository,'save').mockResolvedValue({id:1,name:'Board',version:1,members:[]});
  vi.spyOn(oversightRepository,'remove').mockResolvedValue({id:1});
});
describe('Oversight HTTP authorization and validation',()=>{

  it('validates the dashboard filters and binds authenticated scope',async()=>{
    const reportDate=new Date(Date.now()+3*60*60*1000).toISOString().slice(0,10);
    const stub=vi.spyOn(dashboard,'getManagementDashboard').mockResolvedValue({} as Awaited<ReturnType<typeof dashboard.getManagementDashboard>>);
    expect((await request(app()).get('/oversight/dashboard?date=2026-02-30')).status).toBe(400);
    expect((await request(app()).get('/oversight/dashboard?date=9999-01-01')).status).toBe(400);
    expect((await request(app()).get('/oversight/dashboard?date='+reportDate+'&metric=BOGUS')).status).toBe(400);
    expect((await request(app()).get('/oversight/dashboard?date='+reportDate+'&departmentId=-1')).status).toBe(400);
    expect((await request(app()).get('/oversight/dashboard?date='+reportDate+'&departmentId=0&groupId=3&actor=999&ownAllowed=true')).status).toBe(200);
    expect((await request(app()).get('/oversight/dashboard?date='+reportDate+'&sort=INVALID')).status).toBe(400);
    expect((await request(app()).get('/oversight/dashboard?date='+reportDate+'&priority=BAD')).status).toBe(400);
    expect((await request(app()).get('/oversight/dashboard?date='+reportDate+'&deadline=CUSTOM&dueFrom=2026-12-31&dueTo=2026-12-01')).status).toBe(400);
    expect((await request(app()).get('/oversight/dashboard?date='+reportDate+'&sort=PROGRESS&sortDirection=desc&taskType=COLLABORATIVE&permission=EDIT')).status).toBe(200);
    expect(stub).toHaveBeenLastCalledWith(200,false,expect.objectContaining({sort:'PROGRESS',sortDirection:'desc',taskType:'COLLABORATIVE',permission:'EDIT'}));
    expect(stub).toHaveBeenCalledWith(200,false,expect.objectContaining({departmentId:0,groupId:3,metric:'ALL'}));
    stub.mockRestore();
  });
  it('denies normal users access to group configuration',async()=>{
    expect((await request(app()).get('/admin/oversight')).status).toBe(403);
    expect((await request(app()).post('/admin/oversight').send({name:'Board',members:[{userId:200,permission:'EDIT'}]})).status).toBe(403);
    expect(oversightRepository.save).not.toHaveBeenCalled();
  });
  it('uses authenticated id rather than client supplied id',async()=>{
    const response=await request(app()).get('/oversight/tasks?actor=999&page=1');
    expect(response.status).toBe(200);
    expect(response.headers['cache-control']).toContain('no-store');
    expect(oversightRepository.tasks).toHaveBeenCalledWith(200,1,'','ALL',{ownerScope:'ALL',ownAllowed:false});
  });
  it('validates filters and uses authenticated authorization for own work',async()=>{
    expect((await request(app()).get('/oversight/tasks?groupId=12&ownerId=201&ownerScope=OTHERS&ownAllowed=true')).status).toBe(200);
    expect(oversightRepository.tasks).toHaveBeenCalledWith(200,1,'','ALL',{groupId:12,ownerId:201,ownerScope:'OTHERS',ownAllowed:false});
    expect((await request(app()).get('/oversight/tasks?groupId=0')).status).toBe(400);
    expect((await request(app()).get('/oversight/scope')).status).toBe(200);
    expect(oversightRepository.scopeData).toHaveBeenCalledWith(200,false);
  });
  it('validates permissions and duplicate membership',async()=>{
    actor.role='ADMIN';
    for(const members of [[{userId:200,permission:'OWNER'}],[{userId:200,permission:'EDIT'},{userId:200,permission:'READ_ONLY'}]]) {
      expect((await request(app()).post('/admin/oversight').send({name:'Board',members})).status).toBe(400);
    }
    expect(oversightRepository.save).not.toHaveBeenCalled();
  });
  it('accepts individually configured membership only by admin',async()=>{
    actor.role='ADMIN';
    const body={name:'Board',members:[{userId:200,permission:'EDIT'},{userId:300,permission:'READ_ONLY'}]};
    expect((await request(app()).post('/admin/oversight').send(body)).status).toBe(201);
    expect(oversightRepository.save).toHaveBeenCalledWith(200,body);
  });
});
