export function inPeriod(date: string, from: string, to: string) {
  return (!from || date >= from) && (!to || date <= to)
}
export function selectedUnpaid<T extends { id: string; paid: boolean }>(
  rows: T[],
  selected: string[],
) {
  const ids = new Set(selected)
  return rows.filter((row) => ids.has(row.id) && !row.paid)
}
