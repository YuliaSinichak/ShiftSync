// Pure shift-scheduling algorithm. No I/O: inputs in, assignments out.
// Greedy fill ordered by scarcity, choosing the least-loaded eligible person.

export type SchedEmployee = {
  id: string;
  name: string;
  maxHoursWeek: number;
  position: string | null;
};

export type SchedShift = {
  id: string;
  date: string; // YYYY-MM-DD
  start: string; // HH:MM or HH:MM:SS
  end: string; // end <= start means the shift ends next day
  requiredStaff: number;
  position: string | null;
};

export type SchedAvailability = {
  employeeId: string;
  date: string;
  start: string;
  end: string;
  kind: "available" | "preferred" | "unavailable";
};

export type SchedTimeOff = { employeeId: string; startDate: string; endDate: string };

export type FixedAssignment = { shiftId: string; employeeId: string };

export type ScheduleInput = {
  employees: SchedEmployee[];
  shifts: SchedShift[];
  availability: SchedAvailability[];
  timeOff: SchedTimeOff[];
  /** Assignments that must stay (e.g. on published shifts). They count toward hours and rest. */
  fixed: FixedAssignment[];
  minRestHours: number;
};

export type UncoveredReason =
  | "no_availability"
  | "time_off"
  | "position"
  | "max_hours"
  | "rest"
  | "overlap";

export type UncoveredShift = {
  shiftId: string;
  missing: number;
  reasons: Partial<Record<UncoveredReason, number>>;
};

export type ScheduleResult = {
  assignments: FixedAssignment[];
  uncovered: UncoveredShift[];
  hoursByEmployee: Record<string, number>;
};

const DAY = 24 * 60;

export function toMinutes(t: string): number {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + (m || 0);
}

function dayNumber(date: string): number {
  return Math.round(Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10)) / 86_400_000);
}

/** Absolute [start, end) in minutes since epoch day 0; overnight handled. */
export function interval(date: string, start: string, end: string): [number, number] {
  const base = dayNumber(date) * DAY;
  const s = base + toMinutes(start);
  let e = base + toMinutes(end);
  if (e <= s) e += DAY;
  return [s, e];
}

export function shiftHours(start: string, end: string): number {
  let d = toMinutes(end) - toMinutes(start);
  if (d <= 0) d += DAY;
  return d / 60;
}

type Iv = [number, number];

function mergeIntervals(list: Iv[]): Iv[] {
  const sorted = [...list].sort((a, b) => a[0] - b[0]);
  const out: Iv[] = [];
  for (const iv of sorted) {
    const last = out[out.length - 1];
    if (last && iv[0] <= last[1]) last[1] = Math.max(last[1], iv[1]);
    else out.push([iv[0], iv[1]]);
  }
  return out;
}

const covers = (ivs: Iv[], [s, e]: Iv) => ivs.some(([a, b]) => a <= s && b >= e);
const overlaps = (a: Iv, b: Iv) => a[0] < b[1] && b[0] < a[1];

export function buildSchedule(input: ScheduleInput): ScheduleResult {
  const restMin = input.minRestHours * 60;
  const shiftById = new Map(input.shifts.map((s) => [s.id, s]));
  const ivOf = new Map(input.shifts.map((s) => [s.id, interval(s.date, s.start, s.end)]));

  const okIv = new Map<string, Iv[]>();
  const prefIv = new Map<string, Iv[]>();
  const blockIv = new Map<string, Iv[]>();
  for (const a of input.availability) {
    const iv = interval(a.date, a.start, a.end);
    const target = a.kind === "unavailable" ? blockIv : okIv;
    target.set(a.employeeId, [...(target.get(a.employeeId) ?? []), iv]);
    if (a.kind === "preferred") prefIv.set(a.employeeId, [...(prefIv.get(a.employeeId) ?? []), iv]);
  }
  for (const [k, v] of okIv) okIv.set(k, mergeIntervals(v));
  for (const [k, v] of prefIv) prefIv.set(k, mergeIntervals(v));

  const hours: Record<string, number> = Object.fromEntries(input.employees.map((e) => [e.id, 0]));
  const busy = new Map<string, Iv[]>(input.employees.map((e) => [e.id, []]));
  const assigned = new Map<string, Set<string>>(input.shifts.map((s) => [s.id, new Set()]));
  const result: FixedAssignment[] = [];

  const take = (shiftId: string, employeeId: string) => {
    const s = shiftById.get(shiftId);
    const iv = ivOf.get(shiftId);
    if (!s || !iv || !busy.has(employeeId)) return;
    hours[employeeId] += shiftHours(s.start, s.end);
    busy.get(employeeId)!.push(iv);
    assigned.get(shiftId)!.add(employeeId);
  };
  for (const f of input.fixed) take(f.shiftId, f.employeeId);

  const onTimeOff = (empId: string, date: string) =>
    input.timeOff.some((t) => t.employeeId === empId && t.startDate <= date && date <= t.endDate);

  const check = (emp: SchedEmployee, s: SchedShift): UncoveredReason | null => {
    const iv = ivOf.get(s.id)!;
    if (onTimeOff(emp.id, s.date)) return "time_off";
    if (s.position && emp.position && s.position.toLowerCase() !== emp.position.toLowerCase()) return "position";
    if ((blockIv.get(emp.id) ?? []).some((b) => overlaps(b, iv))) return "no_availability";
    if (!covers(okIv.get(emp.id) ?? [], iv)) return "no_availability";
    const mine = busy.get(emp.id)!;
    if (mine.some((b) => overlaps(b, iv))) return "overlap";
    if (mine.some((b) => iv[0] - b[1] < restMin && b[0] - iv[1] < restMin)) return "rest";
    if (hours[emp.id] + shiftHours(s.start, s.end) > emp.maxHoursWeek + 1e-9) return "max_hours";
    return null;
  };

  // Scarce shifts first: fewer eligible people -> earlier; then chronological.
  const eligibleCount = (s: SchedShift) => input.employees.filter((e) => check(e, s) === null).length;
  const order = [...input.shifts].sort(
    (a, b) => eligibleCount(a) - eligibleCount(b) || ivOf.get(a.id)![0] - ivOf.get(b.id)![0] || a.id.localeCompare(b.id),
  );

  const uncovered: UncoveredShift[] = [];
  for (const s of order) {
    const set = assigned.get(s.id)!;
    while (set.size < s.requiredStaff) {
      const iv = ivOf.get(s.id)!;
      const candidates = input.employees
        .filter((e) => !set.has(e.id) && check(e, s) === null)
        .map((e) => ({
          e,
          score:
            hours[e.id] / Math.max(1, e.maxHoursWeek) -
            (covers(prefIv.get(e.id) ?? [], iv) ? 0.25 : 0),
        }))
        .sort((a, b) => a.score - b.score || a.e.id.localeCompare(b.e.id));
      const pick = candidates[0]?.e;
      if (!pick) break;
      take(s.id, pick.id);
      result.push({ shiftId: s.id, employeeId: pick.id });
    }
    if (set.size < s.requiredStaff) {
      const reasons: UncoveredShift["reasons"] = {};
      for (const e of input.employees) {
        if (set.has(e.id)) continue;
        const r = check(e, s);
        if (r) reasons[r] = (reasons[r] ?? 0) + 1;
      }
      uncovered.push({ shiftId: s.id, missing: s.requiredStaff - set.size, reasons });
    }
  }

  uncovered.sort((a, b) => ivOf.get(a.shiftId)![0] - ivOf.get(b.shiftId)![0]);
  return { assignments: result, uncovered, hoursByEmployee: hours };
}

export const REASON_LABELS: Record<UncoveredReason, string> = {
  no_availability: "не вказали доступність",
  time_off: "у відпустці / вихідні",
  position: "інша посада",
  max_hours: "вичерпано ліміт годин",
  rest: "замало відпочинку між змінами",
  overlap: "вже на іншій зміні",
};
