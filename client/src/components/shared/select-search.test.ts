import { describe, expect, it } from 'vitest'
import { matchesSelectSearch } from './select-search'
const users = [
  {label:'Example Employee',value:20,employeeCode:'2101'},
  {label:'Another Employee',value:2101,employeeCode:'21'},
  {label:'موظف تجريبي',value:201,employeeCode:'02101'},
  {label:'Employee 2101',value:2108,employeeCode:'2108'},
]
describe('shared selector search',()=>{
  it('matches only exact employee code, not IDs, names or similar codes',()=>{
    expect(users.filter(user=>matchesSelectSearch(user,'2101'))).toEqual([users[0]])
    expect(users.filter(user=>matchesSelectSearch(user,'٢١٠١'))).toEqual([users[0]])
    expect(users.filter(user=>matchesSelectSearch(user,'02101'))).toEqual([users[2]])
  })
  it('searches literal partial names and nonemployee labels',()=>{
    expect(matchesSelectSearch(users[0]!,'example emp')).toBe(true)
    expect(matchesSelectSearch(users[2]!,'تجريبي')).toBe(true)
    expect(matchesSelectSearch({label:'Item 21010',value:1},'2101')).toBe(true)
    expect(matchesSelectSearch({label:'Item 20',value:2101},'2101')).toBe(false)
  })
})
