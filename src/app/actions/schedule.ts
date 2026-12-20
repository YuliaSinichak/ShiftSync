"use server";

import { revalidatePath } from "next/cache";
import { addDays, parseISO } from "date-fns";
import { requireEmployer } from "@/lib/session";
import { loadShifts, loadTeam } from "@/lib/data";
import { buildSchedule, REASON_LABELS, type UncoveredReason } from "@/lib/scheduler";
import { fmt, timeRange, toISO, weekStart } from "@/lib/dates";
import type { ActionState, Availability, TimeOff } from "@/lib/types";

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function readShiftFields(form: FormData) {
  const start = String(form.get("start_time") ?? "");
  const end = String(form.get("end_time") ?? "");
  const required = Number(form.get("required_staff") ?? 1);
  const position = String(form.get("position") ?? "").trim() || null;
  const note = String(form.get("note") ?? "").trim() || null;
  if (!TIME_RE.test(start) || !TIME_RE.test(end)) return { error: "Вкажіть час у форматі ГГ:ХХ." } as const;
  if (start === end) return { error: "Початок і кінець зміни не можуть збігатися." } as const;
  if (!Number.isInteger(required) || required < 1 || required > 20) return { error: "Кількість людей: від 1 до 20." } as const;
  if (position && position.length > 40) return { error: "Посада — до 40 символів." } as const;
  if (note && note.length > 200) return { error: "Нотатка — до 200 символів." } as const;
  return { start, end, required, position, note } as const;
}

export async function createShifts(_: ActionState, form: FormData): Promise<ActionState> {
  const { supabase, workplace } = await requireEmployer();
  const dates = form.getAll("dates").map(String).filter((d) => DATE_RE.test(d));
  if (!dates.length) return { error: "Оберіть хоча б один день." };
  const f = readShiftFields(form);
  if ("error" in f) return { error: f.error };
  const rows = dates.map((date) => ({
    workplace_id: workplace.id,
    date,
    start_time: f.start,
    end_time: f.end,
    required_staff: f.required,
    position: f.position,
    note: f.note,
  }));
  const { error } = await supabase.from("shifts").insert(rows);
  if (error) return { error: "Не вдалося додати зміни." };
  revalidatePath("/", "layout");
  return { ok: true, message: dates.length === 1 ? "Зміну додано." : `Додано змін: ${dates.length}.` };
}

export async function updateShift(_: ActionState, form: FormData): Promise<ActionState> {
  const { supabase, workplace } = await requireEmployer();
  const id = String(form.get("id") ?? "");
  const f = readShiftFields(form);
  if ("error" in f) return { error: f.error };
  const people = form.getAll("people").map(String);

  const { error } = await supabase
    .from("shifts")
    .update({ start_time: f.start, end_time: f.end, required_staff: f.required, position: f.position, note: f.note })
    .eq("id", id)
    .eq("workplace_id", workplace.id);
  if (error) return { error: "Не вдалося зберегти зміну." };

  const { data: current } = await supabase.from("assignments").select("employee_id").eq("shift_id", id);
  const have = new Set((current ?? []).map((r) => r.employee_id as string));
  const want = new Set(people);
  const toRemove = [...have].filter((p) => !want.has(p));
  const toAdd = [...want].filter((p) => !have.has(p));
  if (toRemove.length) await supabase.from("assignments").delete().eq("shift_id", id).in("employee_id", toRemove);
  if (toAdd.length) {
    const { error: e2 } = await supabase
      .from("assignments")
      .insert(toAdd.map((employee_id) => ({ shift_id: id, employee_id, workplace_id: workplace.id })));
    if (e2) return { error: "Зміну збережено, але не вдалося призначити людей." };
  }

  const { data: shift } = await supabase.from("shifts").select("status,date,start_time,end_time").eq("id", id).single();
  if (shift?.status === "published") {
    for (const p of toAdd) {
      await supabase.rpc("notify_user", {
        p_user: p,
        p_title: "Вас додано на зміну",
        p_body: `${fmt(shift.date, "EEEE, d MMMM")} · ${timeRange(shift.start_time, shift.end_time)}`,
        p_link: `/schedule?week=${toISO(weekStart(parseISO(shift.date)))}`,
      });
    }
    for (const p of toRemove) {
      await supabase.rpc("notify_user", {
        p_user: p,
        p_title: "Вашу зміну скасовано",
        p_body: `${fmt(shift.date, "EEEE, d MMMM")} · ${timeRange(shift.start_time, shift.end_time)}`,
        p_link: "/schedule",
      });
    }
  }
  revalidatePath("/", "layout");
  return { ok: true, message: "Зміну збережено." };
}

export async function deleteShift(form: FormData): Promise<void> {
  const { supabase, workplace } = await requireEmployer();
  await supabase.from("shifts").delete().eq("id", String(form.get("id") ?? "")).eq("workplace_id", workplace.id);
  revalidatePath("/", "layout");
}

function weekRange(value: FormDataEntryValue | null) {
  const start = weekStart(parseISO(String(value ?? "")));
  return { from: toISO(start), to: toISO(addDays(start, 6)), start };
}

export type GenerateState =
  | (NonNullable<ActionState> & {
      uncovered?: { label: string; missing: number; reasons: string }[];
      assigned?: number;
    })
  | null;

export async function generateSchedule(_: GenerateState, form: FormData): Promise<GenerateState> {
  const { supabase, workplace } = await requireEmployer();
  const { from, to } = weekRange(form.get("week"));
  const team = (await loadTeam(supabase, workplace.id)).filter((p) => p.role === "employee");
  if (!team.length) return { error: "У команді ще немає працівників. Надішліть їм код запрошення." };

  const shifts = await loadShifts(supabase, workplace.id, from, to, team);
  const drafts = shifts.filter((s) => s.status === "draft");
  if (!drafts.length) return { error: "На цьому тижні немає чернеток змін. Додайте зміни або скопіюйте минулий тиждень." };

  // Rest/overlap must consider neighbours of the week too.
  const ctxFrom = toISO(addDays(parseISO(from), -1));
  const ctxTo = toISO(addDays(parseISO(to), 1));
  const context = await loadShifts(supabase, workplace.id, ctxFrom, ctxTo, team);
  const fixedShifts = context.filter((s) => s.status === "published");

  const [{ data: avail }, { data: off }] = await Promise.all([
    supabase.from("availability").select("*").eq("workplace_id", workplace.id).gte("date", ctxFrom).lte("date", ctxTo),
    supabase.from("time_off").select("*").eq("workplace_id", workplace.id).eq("status", "approved").lte("start_date", to).gte("end_date", from),
  ]);

  const result = buildSchedule({
    employees: team.map((p) => ({ id: p.id, name: p.full_name, maxHoursWeek: p.max_hours_week, position: p.position })),
    shifts: [...drafts, ...fixedShifts].map((s) => ({
      id: s.id,
      date: s.date,
      start: s.start_time,
      end: s.end_time,
      // Published shifts are fixed; they only constrain the rest.
      requiredStaff: s.status === "draft" ? s.required_staff : 0,
      position: s.position,
    })),
    availability: ((avail ?? []) as Availability[]).map((a) => ({
      employeeId: a.employee_id,
      date: a.date,
      start: a.start_time,
      end: a.end_time,
      kind: a.kind,
    })),
    timeOff: ((off ?? []) as TimeOff[]).map((t) => ({ employeeId: t.employee_id, startDate: t.start_date, endDate: t.end_date })),
    fixed: fixedShifts.flatMap((s) => s.people.map((p) => ({ shiftId: s.id, employeeId: p.id }))),
    minRestHours: workplace.min_rest_hours,
  });

  const draftIds = drafts.map((s) => s.id);
  const del = await supabase.from("assignments").delete().in("shift_id", draftIds);
  if (del.error) return { error: "Не вдалося оновити чернетку." };
  if (result.assignments.length) {
    const { error } = await supabase.from("assignments").insert(
      result.assignments.map((a) => ({ shift_id: a.shiftId, employee_id: a.employeeId, workplace_id: workplace.id })),
    );
    if (error) return { error: "Не вдалося зберегти призначення." };
  }

  const byId = new Map(drafts.map((s) => [s.id, s]));
  const uncovered = result.uncovered
    .filter((u) => byId.has(u.shiftId))
    .map((u) => {
      const s = byId.get(u.shiftId)!;
      return {
        label: `${fmt(s.date, "EEEEEE, d MMM")} · ${timeRange(s.start_time, s.end_time)}${s.position ? " · " + s.position : ""}`,
        missing: u.missing,
        reasons:
          Object.entries(u.reasons)
            .map(([r, n]) => `${n} — ${REASON_LABELS[r as UncoveredReason]}`)
            .join("; ") || "немає вільних людей",
      };
    });

  revalidatePath("/", "layout");
  return {
    ok: true,
    assigned: result.assignments.length,
    uncovered,
    message: uncovered.length
      ? `Призначено ${result.assignments.length}. Не вдалося закрити змін: ${uncovered.length}.`
      : `Готово! Усі ${drafts.length} змін закрито, призначень: ${result.assignments.length}.`,
  };
}

export async function copyPreviousWeek(_: ActionState, form: FormData): Promise<ActionState> {
  const { supabase, workplace } = await requireEmployer();
  const { from, to } = weekRange(form.get("week"));
  const prevFrom = toISO(addDays(parseISO(from), -7));
  const prevTo = toISO(addDays(parseISO(to), -7));
  const { data: prev } = await supabase
    .from("shifts")
    .select("date,start_time,end_time,required_staff,position,note")
    .eq("workplace_id", workplace.id)
    .gte("date", prevFrom)
    .lte("date", prevTo);
  if (!prev?.length) return { error: "Минулого тижня змін не було — нічого копіювати." };
  const { error } = await supabase.from("shifts").insert(
    prev.map((s) => ({ ...s, workplace_id: workplace.id, date: toISO(addDays(parseISO(s.date), 7)), status: "draft" })),
  );
  if (error) return { error: "Не вдалося скопіювати зміни." };
  revalidatePath("/", "layout");
  return { ok: true, message: `Скопійовано змін: ${prev.length}. Тепер натисніть «Скласти автоматично».` };
}

export async function publishWeek(_: ActionState, form: FormData): Promise<ActionState> {
  const { supabase, workplace } = await requireEmployer();
  const { from, to } = weekRange(form.get("week"));
  const team = await loadTeam(supabase, workplace.id);
  const shifts = await loadShifts(supabase, workplace.id, from, to, team);
  const drafts = shifts.filter((s) => s.status === "draft");
  if (!drafts.length) return { error: "Немає чернеток для публікації." };

  const { error } = await supabase.from("shifts").update({ status: "published" }).in("id", drafts.map((s) => s.id));
  if (error) return { error: "Не вдалося опублікувати." };

  const weekLabel = `${fmt(from, "d MMM")} – ${fmt(to, "d MMM")}`;
  const notified = new Set<string>();
  for (const s of drafts) for (const p of s.people) notified.add(p.id);
  for (const p of notified) {
    const mine = drafts.filter((s) => s.people.some((x) => x.id === p));
    await supabase.rpc("notify_user", {
      p_user: p,
      p_title: `Графік на ${weekLabel} опубліковано`,
      p_body: `У вас змін: ${mine.length}. Перша — ${fmt(mine[0].date, "EEEEEE, d MMM")} о ${mine[0].start_time.slice(0, 5)}.`,
      p_link: `/schedule?week=${from}`,
    });
  }

  const sent = await sendToN8n(workplace.name, from, to, drafts);
  revalidatePath("/", "layout");
  return {
    ok: true,
    message: `Опубліковано змін: ${drafts.length}. Сповіщено людей: ${notified.size}.${sent === "sent" ? " Розсилку в Telegram запущено." : sent === "failed" ? " Telegram-розсилка не вдалася — перевірте n8n." : ""}`,
  };
}

/** Optional fan-out to n8n (which sends Telegram messages). Only minimal fields leave the app. */
async function sendToN8n(
  workplaceName: string,
  from: string,
  to: string,
  shifts: Awaited<ReturnType<typeof loadShifts>>,
): Promise<"skipped" | "sent" | "failed"> {
  const people = new Map<string, { name: string; telegram_chat_id: string; shifts: { date: string; start: string; end: string; position: string | null }[] }>();
  for (const s of shifts) {
    for (const p of s.people) {
      if (!p.telegram_chat_id) continue;
      const entry = people.get(p.id) ?? { name: p.full_name.split(" ")[0], telegram_chat_id: p.telegram_chat_id, shifts: [] };
      entry.shifts.push({ date: s.date, start: s.start_time.slice(0, 5), end: s.end_time.slice(0, 5), position: s.position });
      people.set(p.id, entry);
    }
  }
  return postToN8n({ event: "schedule.published", workplace: workplaceName, from, to, recipients: [...people.values()] });
}

/** POST an event to the n8n webhook (same URL for all events, routed by `event`). */
async function postToN8n(payload: { event: string } & Record<string, unknown>): Promise<"skipped" | "sent" | "failed"> {
  const url = process.env.N8N_PUBLISH_WEBHOOK_URL;
  const secret = process.env.INTEGRATION_SECRET;
  if (!url || !secret) return "skipped";
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", "x-shiftsync-secret": secret },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(5000),
    });
    return res.ok ? "sent" : "failed";
  } catch {
    return "failed";
  }
}

export async function remindAvailability(form: FormData): Promise<void> {
  const { supabase, workplace } = await requireEmployer();
  const { from, to } = weekRange(form.get("week"));
  const team = (await loadTeam(supabase, workplace.id)).filter((p) => p.role === "employee");
  const { data } = await supabase.from("availability").select("employee_id").eq("workplace_id", workplace.id).gte("date", from).lte("date", to);
  const submitted = new Set((data ?? []).map((r) => r.employee_id as string));
  const missing = team.filter((t) => !submitted.has(t.id));
  for (const p of missing) {
    await supabase.rpc("notify_user", {
      p_user: p.id,
      p_title: "Вкажіть доступність",
      p_body: `Керівник складає графік на ${fmt(from, "d MMM")} – ${fmt(to, "d MMM")}. Позначте, коли можете працювати.`,
      p_link: `/availability?week=${from}`,
    });
  }
  // Telegram copy via n8n, only for people who linked Telegram.
  const recipients = missing
    .filter((p) => p.telegram_chat_id)
    .map((p) => ({ name: p.full_name.split(" ")[0], telegram_chat_id: p.telegram_chat_id }));
  if (recipients.length) {
    await postToN8n({ event: "availability.reminder", workplace: workplace.name, from, to, recipients });
  }
  revalidatePath("/availability");
}
