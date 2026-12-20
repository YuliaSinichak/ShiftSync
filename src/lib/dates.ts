import { addDays, format, parseISO, startOfWeek, endOfMonth, startOfMonth, endOfWeek, isValid } from "date-fns";
import { uk } from "date-fns/locale";

export const ISO = "yyyy-MM-dd";

export const toISO = (d: Date) => format(d, ISO);

export function parseDay(value: string | undefined | null): Date {
  if (value && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const d = parseISO(value);
    if (isValid(d)) return d;
  }
  return new Date();
}

export function weekStart(d: Date): Date {
  return startOfWeek(d, { weekStartsOn: 1 });
}

export function weekDays(start: Date): Date[] {
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

export function monthGrid(month: Date): Date[] {
  const from = weekStart(startOfMonth(month));
  const to = endOfWeek(endOfMonth(month), { weekStartsOn: 1 });
  const days: Date[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) days.push(d);
  return days;
}

export const fmt = (d: Date | string, pattern: string) =>
  format(typeof d === "string" ? parseISO(d) : d, pattern, { locale: uk });

export const hhmm = (t: string) => t.slice(0, 5);

export const timeRange = (s: string, e: string) => `${hhmm(s)}–${hhmm(e)}`;

export const WEEKDAY_SHORT = ["ПН", "ВТ", "СР", "ЧТ", "ПТ", "СБ", "НД"];

export function formatHours(h: number): string {
  const rounded = Math.round(h * 10) / 10;
  return `${String(rounded).replace(".", ",")} год`;
}
