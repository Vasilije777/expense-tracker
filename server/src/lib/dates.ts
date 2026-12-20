export const daysInMonth = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).getUTCDate();

/** "2026-12" -> { gte: 1. dec, lt: 1. jan } (UTC) */
export function monthRange(month?: string) {
  if (!month || !/^\d{4}-\d{2}$/.test(month)) return undefined;
  const [y, m] = month.split("-").map(Number);
  return { gte: new Date(Date.UTC(y, m - 1, 1)), lt: new Date(Date.UTC(y, m, 1)) };
}

export function prevMonth(month: string): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 2, 1));
  return d.toISOString().slice(0, 7);
}

/** Procena potrošnje do kraja meseca na osnovu dosadašnjeg proseka po danu. */
export function forecast(spent: number, dayOfMonth: number, daysInThisMonth: number): number {
  if (dayOfMonth <= 0) return spent;
  return (spent / dayOfMonth) * daysInThisMonth;
}

export function pctChange(current: number, previous: number): number | null {
  if (previous === 0) return null;
  return ((current - previous) / previous) * 100;
}
