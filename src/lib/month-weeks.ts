import { addDays, endOfMonth, format, getDay } from 'date-fns'

/* TRAK-699: the player's month on Events (MonthGrid). */

const iso = (date: Date) => format(date, 'yyyy-MM-dd')

/** The month's weeks, Monday first: each a row of 7 days, null before the 1st and after the last day. */
export function monthWeeks(month: Date): (string | null)[][] {
  const first = new Date(month.getFullYear(), month.getMonth(), 1)
  const lead = (getDay(first) + 6) % 7
  const days = Array.from({ length: endOfMonth(first).getDate() }, (_, i) => iso(addDays(first, i)))
  const cells = [...Array<null>(lead).fill(null), ...days]
  while (cells.length % 7) cells.push(null)
  return Array.from({ length: cells.length / 7 }, (_, row) => cells.slice(row * 7, row * 7 + 7))
}
