import { describe, expect, it } from "vitest";
import { buildSchedule, shiftHours, type ScheduleInput } from "./scheduler";

const base = (over: Partial<ScheduleInput> = {}): ScheduleInput => ({
  employees: [
    { id: "a", name: "A", maxHoursWeek: 40, position: null },
    { id: "b", name: "B", maxHoursWeek: 40, position: null },
  ],
  shifts: [],
  availability: [],
  timeOff: [],
  fixed: [],
  minRestHours: 10,
  ...over,
});

const allDay = (employeeId: string, date: string) => ({
  employeeId,
  date,
  start: "00:00",
  end: "23:59",
  kind: "available" as const,
});

describe("shiftHours", () => {
  it("handles overnight shifts", () => {
    expect(shiftHours("22:00", "06:00")).toBe(8);
    expect(shiftHours("08:00", "14:30")).toBe(6.5);
  });
});

describe("buildSchedule", () => {
  it("assigns only people whose availability covers the shift", () => {
    const r = buildSchedule(
      base({
        shifts: [{ id: "s1", date: "2026-12-21", start: "08:00", end: "14:00", requiredStaff: 1, position: null }],
        availability: [{ employeeId: "b", date: "2026-12-21", start: "07:00", end: "15:00", kind: "available" }],
      }),
    );
    expect(r.assignments).toEqual([{ shiftId: "s1", employeeId: "b" }]);
    expect(r.uncovered).toHaveLength(0);
  });

  it("reports uncovered shifts with reasons", () => {
    const r = buildSchedule(
      base({
        shifts: [{ id: "s1", date: "2026-12-21", start: "08:00", end: "14:00", requiredStaff: 2, position: null }],
        availability: [allDay("a", "2026-12-21")],
        timeOff: [{ employeeId: "b", startDate: "2026-12-20", endDate: "2026-12-22" }],
      }),
    );
    expect(r.assignments).toHaveLength(1);
    expect(r.uncovered).toEqual([{ shiftId: "s1", missing: 1, reasons: { time_off: 1 } }]);
  });

  it("spreads hours fairly", () => {
    const days = ["2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24"];
    const r = buildSchedule(
      base({
        shifts: days.map((d, i) => ({ id: `s${i}`, date: d, start: "08:00", end: "14:00", requiredStaff: 1, position: null })),
        availability: days.flatMap((d) => [allDay("a", d), allDay("b", d)]),
      }),
    );
    expect(r.hoursByEmployee).toEqual({ a: 12, b: 12 });
  });

  it("respects max hours and minimum rest", () => {
    const r = buildSchedule(
      base({
        employees: [{ id: "a", name: "A", maxHoursWeek: 8, position: null }],
        shifts: [
          { id: "late", date: "2026-12-21", start: "16:00", end: "23:00", requiredStaff: 1, position: null },
          { id: "early", date: "2026-12-22", start: "06:00", end: "12:00", requiredStaff: 1, position: null },
        ],
        availability: [allDay("a", "2026-12-21"), allDay("a", "2026-12-22")],
      }),
    );
    expect(r.assignments).toHaveLength(1);
    expect(r.uncovered[0].reasons).toMatchObject({});
    expect(r.uncovered).toHaveLength(1);
  });

  it("never assigns over an unavailable block or a different position", () => {
    const r = buildSchedule(
      base({
        employees: [
          { id: "a", name: "A", maxHoursWeek: 40, position: "Бариста" },
          { id: "b", name: "B", maxHoursWeek: 40, position: "Касир" },
        ],
        shifts: [{ id: "s1", date: "2026-12-21", start: "08:00", end: "14:00", requiredStaff: 1, position: "бариста" }],
        availability: [
          allDay("a", "2026-12-21"),
          { employeeId: "a", date: "2026-12-21", start: "12:00", end: "13:00", kind: "unavailable" },
          allDay("b", "2026-12-21"),
        ],
      }),
    );
    expect(r.assignments).toHaveLength(0);
    expect(r.uncovered[0].reasons).toEqual({ no_availability: 1, position: 1 });
  });

  it("keeps fixed assignments and counts them toward hours", () => {
    const r = buildSchedule(
      base({
        employees: [{ id: "a", name: "A", maxHoursWeek: 10, position: null }],
        shifts: [
          { id: "pub", date: "2026-12-21", start: "08:00", end: "14:00", requiredStaff: 1, position: null },
          { id: "s2", date: "2026-12-23", start: "08:00", end: "14:00", requiredStaff: 1, position: null },
        ],
        availability: [allDay("a", "2026-12-23")],
        fixed: [{ shiftId: "pub", employeeId: "a" }],
      }),
    );
    expect(r.assignments).toHaveLength(0);
    expect(r.uncovered[0]).toMatchObject({ shiftId: "s2", reasons: { max_hours: 1 } });
  });

  it("prefers people who marked the time as preferred", () => {
    const r = buildSchedule(
      base({
        shifts: [{ id: "s1", date: "2026-12-21", start: "08:00", end: "14:00", requiredStaff: 1, position: null }],
        availability: [
          allDay("a", "2026-12-21"),
          { employeeId: "b", date: "2026-12-21", start: "08:00", end: "14:00", kind: "preferred" },
        ],
      }),
    );
    expect(r.assignments).toEqual([{ shiftId: "s1", employeeId: "b" }]);
  });
});
