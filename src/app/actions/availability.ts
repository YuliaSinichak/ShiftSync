"use server";

import { revalidatePath } from "next/cache";
import { addDays, parseISO } from "date-fns";
import { getSession } from "@/lib/session";
import { toISO, weekStart } from "@/lib/dates";
import type { ActionState } from "@/lib/types";

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const KINDS = new Set(["available", "preferred", "unavailable"]);

type Entry = { date: string; start: string; end: string; kind: string };

/** Replaces my availability for one week with the submitted entries (JSON). */
export async function saveWeekAvailability(_: ActionState, form: FormData): Promise<ActionState> {
  const { supabase, userId, workplace, isEmployer } = await getSession();
  if (isEmployer) return { error: "Доступність вказують працівники." };

  const start = weekStart(parseISO(String(form.get("week") ?? "")));
  const from = toISO(start);
  const to = toISO(addDays(start, 6));

  let entries: Entry[];
  try {
    entries = JSON.parse(String(form.get("entries") ?? "[]"));
    if (!Array.isArray(entries) || entries.length > 70) throw new Error();
  } catch {
    return { error: "Не вдалося прочитати дані. Оновіть сторінку." };
  }
  for (const e of entries) {
    if (typeof e.date !== "string" || e.date < from || e.date > to) return { error: "Дата поза межами тижня." };
    if (!TIME_RE.test(e.start) || !TIME_RE.test(e.end) || e.start === e.end) return { error: "Перевірте час: початок і кінець мають відрізнятися." };
    if (!KINDS.has(e.kind)) return { error: "Невідомий тип доступності." };
  }

  const del = await supabase.from("availability").delete().eq("employee_id", userId).gte("date", from).lte("date", to);
  if (del.error) return { error: "Не вдалося зберегти." };
  if (entries.length) {
    const { error } = await supabase.from("availability").insert(
      entries.map((e) => ({
        employee_id: userId,
        workplace_id: workplace.id,
        date: e.date,
        start_time: e.start,
        end_time: e.end,
        kind: e.kind,
      })),
    );
    if (error) return { error: "Не вдалося зберегти." };
  }
  revalidatePath("/availability");
  revalidatePath("/dashboard");
  return { ok: true, message: entries.length ? "Доступність збережено. Керівник її побачить." : "Тиждень очищено." };
}
