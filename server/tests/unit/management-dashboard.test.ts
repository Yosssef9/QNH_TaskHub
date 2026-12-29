import { describe, expect, it, vi } from 'vitest';
const mock=vi.hoisted(()=>{
  const query=vi.fn();const input=vi.fn();input.mockReturnValue({input,query});return {query,input};
});
vi.mock('../../src/database/sql.js',()=>({getDatabasePool:async()=>({request:()=>mock}),sql:{Int:'int',BigInt:'bigint',Bit:'bit',VarChar:()=>'',NVarChar:()=>''}}));
import { getManagementDashboard, managementDashboardSql } from '../../src/modules/oversight/management-dashboard.repository.js';
import { assignedEmployeePredicate } from '../../src/modules/oversight/oversight.repository.js';
describe('management dashboard query and contract',()=>{
  it('counts overdue tasks by their actual active workflow status for both breakdowns',()=>{
    expect(managementDashboardSql.match(/COUNT\(CASE WHEN attention='OVERDUE' AND status='TODO' THEN 1 END\) AS overdueTodo/g)).toHaveLength(2)
    expect(managementDashboardSql.match(/COUNT\(CASE WHEN attention='OVERDUE' AND status='IN_PROGRESS' THEN 1 END\) AS overdueInProgress/g)).toHaveLength(2)
  });
  it('uses exactly the same task eligibility and group membership checks as oversight discovery',()=>{
    expect(managementDashboardSql).toContain(assignedEmployeePredicate);
    expect(managementDashboardSql).toContain('viewer.user_id=@actor');
    expect(managementDashboardSql).toContain('(@groupId IS NULL AND @ownAllowed=1 AND t.owner_user_id=@actor)');
    expect(managementDashboardSql).toContain('viewer.group_id=@groupId');
    expect(managementDashboardSql).toContain('a.is_active=1');
  });
  it('deduplicates current placement and matches both filters against the same employee',()=>{
    expect(managementDashboardSql).toContain('SELECT DISTINCT taskId,employeeId INTO #employee');
    expect(managementDashboardSql).toContain('st.STATUS=N\'1\'');
    expect(managementDashboardSql).toContain('COALESCE(d.STRUCTURE_NO,0)');
    expect(managementDashboardSql).toContain('(@employeeId IS NULL OR p.employeeId=@employeeId) AND (@departmentId IS NULL OR p.departmentId=@departmentId)');
    expect(managementDashboardSql).toContain('SELECT DISTINCT taskId,departmentId');
    expect(managementDashboardSql).toContain('SELECT DISTINCT taskId,employeeId FROM #placement');
  });
  it('separates selected-day activity from present attention and restricts paging to authorized tasks',()=>{
    expect(managementDashboardSql).toContain('DATEADD(hour,-3,CONVERT(datetime2,@date))');
    expect(managementDashboardSql).toContain('a.created_at_utc>=@dayStart AND a.created_at_utc<@dayEnd');
    expect(managementDashboardSql).toContain("m.status IN ('TODO','IN_PROGRESS')");
    expect(managementDashboardSql).toContain('m.due_date<=DATEADD(day,7,@today)');
    expect(managementDashboardSql).toContain('JOIN #monitor m ON m.id=f.id');
    expect(managementDashboardSql).toContain('INTO #dailyActivity');
    expect(managementDashboardSql).toContain('@feedType');
    expect(managementDashboardSql).toContain('@feedSearch');
    expect(managementDashboardSql).toContain('AS dayHighlightsJson');
  });
  it('keeps alternate facet choices, applies table-only filters and sorts before OFFSET',()=>{
    expect(managementDashboardSql).toContain('FROM #base f JOIN (SELECT DISTINCT taskId,departmentId FROM #placement\n WHERE (@employeeId IS NULL OR employeeId=@employeeId))')
    expect(managementDashboardSql).toContain('FROM #base f JOIN (SELECT DISTINCT taskId,employeeId FROM #placement\n WHERE (@departmentId IS NULL OR departmentId=@departmentId))')
    expect(managementDashboardSql).toContain("ROW_NUMBER() OVER (ORDER BY")
    expect(managementDashboardSql).toContain('FROM #base f JOIN dbo.TM_task_groups g ON g.id=f.taskGroupId AND g.list_id=f.listId AND g.owner_user_id=f.ownerUserId')
    expect(managementDashboardSql).toContain('h.taskId=f.id AND h.id=@taskGroupId')
    expect(managementDashboardSql).toContain('@taskGroupId=0 AND f.taskGroupId IS NULL')
    expect(managementDashboardSql).toContain('OPTION(MAXRECURSION 0)')
    expect(managementDashboardSql).toContain('ORDER BY m.sortRank OFFSET @offset')
    expect(managementDashboardSql).toContain("(@priority='ALL' OR priority=@priority)")
    expect(managementDashboardSql).toContain("(@taskType='ALL' OR taskType=@taskType)")
    expect(managementDashboardSql).toContain("updatedAtUtc<DATEADD(day,1,DATEADD(hour,-3,CONVERT(datetime2,@updatedTo)))")
  });
  it('binds all filters, preserves empty totals and maps rows without exposing storage or audit payloads',async()=>{
    mock.query.mockResolvedValue({recordsets:[[],[],[],[],[],[{tableTotal:21,feedTotal:0,attentionTotal:0}],[],[],[{
      id:'5',title:'Task',level:1,assigneesJson:'[{"id":10,"name":"Employee","code":"2101"}]',departmentsJson:'[{"id":0,"nameAr":null,"nameEn":null}]',assigners:null,dayHighlightsJson:'[{"category":"COMPLETED","count":1}]',listId:'9',taskGroupId:'12',
    }],[{id:'9',name:'Annual plan',ownerName:'Manager'}],[{id:'12',listId:'9',parentId:null,name:'Planning',color:null}]]});
    const data=await getManagementDashboard(42,false,{groupId:7,ownerScope:'OTHERS',date:'2026-12-27',metric:'ALL',search:'x',sort:'UPDATED',attention:'OVERDUE',feedPage:2,feedType:'COMPLETED',feedSearch:'Employee',attentionPage:3,page:2,departmentId:0,employeeId:10,listId:9,taskGroupId:12,sortDirection:'desc',priority:'HIGH',deadline:'CUSTOM',dueFrom:'2026-12-01',dueTo:'2026-12-31',progress:'PARTIAL',updatedFrom:'2026-12-01',taskType:'COLLABORATIVE',permission:'READ_ONLY'});
    expect(mock.input).toHaveBeenCalledWith('actor','int',42);
    expect(mock.input).toHaveBeenCalledWith('listId','bigint',9);
    expect(mock.input).toHaveBeenCalledWith('taskGroupId','bigint',12);
    expect(data.taskGroups[0]).toMatchObject({id:12,listId:9,parentId:null});
    expect(data.items[0]).toMatchObject({listId:9,taskGroupId:12});
    expect(mock.input).toHaveBeenCalledWith('ownAllowed','bit',false);
    expect(mock.input).toHaveBeenCalledWith('departmentId','int',0);
    expect(mock.input).toHaveBeenCalledWith('offset','int',20);
    expect(mock.input).toHaveBeenCalledWith('priority','','HIGH');
    expect(mock.input).toHaveBeenCalledWith('sortDirection','','desc');
    expect(mock.input).toHaveBeenCalledWith('dueFrom','','2026-12-01');
    expect(mock.input).toHaveBeenCalledWith('permission','','READ_ONLY');
    expect(mock.input).toHaveBeenCalledWith('taskType','','COLLABORATIVE');
    expect(mock.input).toHaveBeenCalledWith('feedType','','COMPLETED');
    expect(mock.input).toHaveBeenCalledWith('feedSearch','','Employee');
    expect(data.items[0]?.dayHighlights).toEqual([{category:'COMPLETED',count:1}]);
    expect(mock.input).toHaveBeenCalledWith('feedOffset','int',15);
    expect(mock.input).toHaveBeenCalledWith('attentionOffset','int',30);
    expect(data.summary.total).toBe(0);
    expect(data.counts.tableTotal).toBe(21);
    expect(data.items[0]).toMatchObject({id:5,permission:'READ_ONLY',assignees:[{id:10}],departments:[{id:0}]});
  });
});
