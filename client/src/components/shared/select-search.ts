/** Normalize Arabic/Persian digits without treating employee codes as numbers. */
export function normalizeSelectSearch(value: string): string {
  return value.trim().normalize('NFKC').replace(/[٠-٩۰-۹]/g, digit =>
    String('٠١٢٣٤٥٦٧٨٩'.includes(digit) ? '٠١٢٣٤٥٦٧٨٩'.indexOf(digit) : '۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)),
  ).toLocaleLowerCase()
}

export function matchesSelectSearch(option: {
  label: string; description?: string; employeeCode?: string; value: string | number
}, query: string): boolean {
  const term = normalizeSelectSearch(query)
  if (!term) return true
  // Employee codes are identifiers, never fuzzy or internal database IDs.
  if (option.employeeCode !== undefined && /^\d+$/.test(term)) {
    return normalizeSelectSearch(option.employeeCode) === term
  }
  const fields = [option.label, option.description ?? '', option.employeeCode ?? ''].map(normalizeSelectSearch)
  return term.split(/\s+/).every(token => fields.some(field => field.includes(token)))
}
