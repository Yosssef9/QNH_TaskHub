import { matchesSelectSearch } from '@/components/shared/select-search'

export function matchesTaskAssigneeSearch(
  user: { userName: string; userCode: string; email?: string | null },
  search: string,
): boolean {
  return matchesSelectSearch({label:user.userName, employeeCode:user.userCode, description:user.email??'', value:user.userCode}, search)
}
