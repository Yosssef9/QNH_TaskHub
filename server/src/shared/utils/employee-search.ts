/** Employee codes are text identifiers; preserve leading zeros. */
export function employeeSearch(value?: string | null) {
  const search = (value ?? '').trim().normalize('NFKC').replace(/[٠-٩۰-۹]/g, digit =>
    String('٠١٢٣٤٥٦٧٨٩'.includes(digit) ? '٠١٢٣٤٥٦٧٨٩'.indexOf(digit) : '۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)),
  ) || null;
  return { search, exactCode: search !== null && /^\d+$/.test(search) };
}
export function employeeSearchPredicate(alias: 'portal', includeEmail = false) {
  return `(@search IS NULL OR (@exactCode=1 AND ${alias}.USER_CODE=@search)
    OR (@exactCode=0 AND (CHARINDEX(LOWER(@search),LOWER(${alias}.USER_CODE))>0
      OR CHARINDEX(LOWER(@search),LOWER(${alias}.USER_NAME))>0
      ${includeEmail ? `OR CHARINDEX(LOWER(@search),LOWER(${alias}.email))>0` : ''})))`;
}
