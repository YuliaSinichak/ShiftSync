import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Assignment, Profile, Shift, ShiftWithPeople } from "./types";
import { shiftHours } from "./scheduler";

export async function loadTeam(supabase: SupabaseClient, workplaceId: string) {
  const { data } = await supabase
    .from("profiles")
    .select("*")
    .eq("workplace_id", workplaceId)
    .order("role", { ascending: false })
    .order("full_name");
  return (data ?? []) as Profile[];
}

/** Shifts in [from, to] with assigned people. RLS hides drafts from employees. */
export async function loadShifts(
  supabase: SupabaseClient,
  workplaceId: string,
  from: string,
  to: string,
  team: Profile[],
): Promise<ShiftWithPeople[]> {
  const { data: shifts } = await supabase
    .from("shifts")
    .select("*")
    .eq("workplace_id", workplaceId)
    .gte("date", from)
    .lte("date", to)
    .order("date")
    .order("start_time");
  const list = (shifts ?? []) as Shift[];
  if (!list.length) return [];
  const { data: asg } = await supabase
    .from("assignments")
    .select("*")
    .in(
      "shift_id",
      list.map((s) => s.id),
    );
  const byId = new Map(team.map((p) => [p.id, p]));
  const people = new Map<string, Profile[]>();
  for (const a of (asg ?? []) as Assignment[]) {
    const p = byId.get(a.employee_id);
    if (p) people.set(a.shift_id, [...(people.get(a.shift_id) ?? []), p]);
  }
  return list.map((s) => ({ ...s, people: people.get(s.id) ?? [] }));
}

export function hoursFor(shifts: ShiftWithPeople[], employeeId: string) {
  return shifts
    .filter((s) => s.people.some((p) => p.id === employeeId))
    .reduce((sum, s) => sum + shiftHours(s.start_time, s.end_time), 0);
}

export function coverage(shifts: ShiftWithPeople[]) {
  const need = shifts.reduce((n, s) => n + s.required_staff, 0);
  const filled = shifts.reduce((n, s) => n + Math.min(s.people.length, s.required_staff), 0);
  return { need, filled, pct: need ? Math.round((filled / need) * 100) : 100, gaps: need - filled };
}
