import { describe, expect, it } from 'vitest';
import { employeeSearch,employeeSearchPredicate } from '../../src/shared/utils/employee-search.js';
describe('employee search',()=>{
  it('normalizes exact codes without losing leading zeros',()=>{
    expect(employeeSearch(' ٠٢١٠١ ')).toEqual({search:'02101',exactCode:true});
    expect(employeeSearch('Hassan')).toEqual({search:'Hassan',exactCode:false});
    expect(employeeSearch(' ')).toEqual({search:null,exactCode:false});
  });
  it('uses literal matching and only code equality for numeric searches',()=>{
    const sql=employeeSearchPredicate('portal',true);
    expect(sql).toContain('@exactCode=1 AND portal.USER_CODE=@search');
    expect(sql).toContain('@exactCode=0');
    expect(sql).toContain('CHARINDEX');
    expect(sql).not.toContain('LIKE');
  });
});
