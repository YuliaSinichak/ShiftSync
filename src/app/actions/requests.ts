"use server";

import { revalidatePath } from "next/cache";
import { getSession, requireEmployer } from "@/lib/session";
import { fmt } from "@/lib/dates";
import type { ActionState } from "@/lib/types";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const done = () => {
  revalidatePath("/", "layout");
};

export async function requestTimeOff(_: ActionState, form: FormData): Promise<ActionState> {
  const { supabase, userId, workplace, profile, isEmployer } = await getSession();
  if (isEmployer) return { error: "Запит на вихідні створюють працівники." };
  const start = String(form.get("start_date") ?? "");
  const end = String(form.get("end_date") ?? "") || start;
  const reason = String(form.get("reason") ?? "").trim() || null;
  if (!DATE_RE.test(start) || !DATE_RE.test(end)) return { error: "Оберіть дати." };
  if (end < start) return { error: "Кінцева дата не може бути раніше початкової." };
  if (reason && reason.length > 200) return { error: "Причина — до 200 символів." };
  const { error } = await supabase
    .from("time_off")
    .insert({ employee_id: userId, workplace_id: workplace.id, start_date: start, end_date: end, reason });
  if (error) return { error: "Не вдалося надіслати запит." };
  await supabase.rpc("notify_employers", {
    p_title: "Запит на вихідні",
    p_body: `${profile.full_name}: ${fmt(start, "d MMM")}${end !== start ? " – " + fmt(end, "d MMM") : ""}`,
    p_link: "/requests",
  });
  done();
  return { ok: true, message: "Запит надіслано керівнику." };
}

export async function cancelTimeOff(form: FormData) {
  const { supabase, userId } = await getSession();
  await supabase.from("time_off").delete().eq("id", String(form.get("id"))).eq("employee_id", userId).eq("status", "pending");
  done();
}

export async function decideTimeOff(form: FormData) {
  const { supabase } = await requireEmployer();
  const id = String(form.get("id"));
  const status = form.get("decision") === "approve" ? "approved" : "rejected";
  const { data } = await supabase.from("time_off").update({ status }).eq("id", id).eq("status", "pending").select("*").single();
  if (data) {
    await supabase.rpc("notify_user", {
      p_user: data.employee_id,
      p_title: status === "approved" ? "Вихідні погоджено" : "Вихідні відхилено",
      p_body: `${fmt(data.start_date, "d MMM")}${data.end_date !== data.start_date ? " – " + fmt(data.end_date, "d MMM") : ""}`,
      p_link: "/requests",
    });
  }
  done();
}

export async function offerSwap(form: FormData) {
  const { supabase, userId, workplace, profile } = await getSession();
  const assignmentId = String(form.get("assignment_id"));
  const note = String(form.get("note") ?? "").trim().slice(0, 200) || null;
  const { data: a } = await supabase.from("assignments").select("id,shift_id").eq("id", assignmentId).eq("employee_id", userId).single();
  if (!a) return;
  await supabase.from("swap_requests").insert({
    workplace_id: workplace.id,
    assignment_id: a.id,
    shift_id: a.shift_id,
    from_employee: userId,
    note,
  });
  const { data: team } = await supabase.from("profiles").select("id").eq("workplace_id", workplace.id).eq("role", "employee").neq("id", userId);
  for (const t of team ?? []) {
    await supabase.rpc("notify_user", {
      p_user: t.id,
      p_title: "Хтось віддає зміну",
      p_body: `${profile.full_name.split(" ")[0]} шукає заміну. Можете взяти?`,
      p_link: "/requests",
    });
  }
  done();
}

export async function claimSwap(form: FormData) {
  const { supabase, profile } = await getSession();
  const id = String(form.get("id"));
  const { error } = await supabase.rpc("claim_swap", { p_swap: id });
  if (!error) {
    await supabase.rpc("notify_employers", {
      p_title: "Обмін чекає на погодження",
      p_body: `${profile.full_name} готов(а) взяти зміну.`,
      p_link: "/requests",
    });
  }
  done();
}

export async function cancelSwap(form: FormData) {
  const { supabase } = await getSession();
  await supabase.rpc("cancel_swap", { p_swap: String(form.get("id")) });
  done();
}

export async function decideSwap(form: FormData) {
  const { supabase } = await requireEmployer();
  await supabase.rpc("decide_swap", { p_swap: String(form.get("id")), p_approve: form.get("decision") === "approve" });
  done();
}

export async function markAllRead() {
  const { supabase, userId } = await getSession();
  await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", userId).is("read_at", null);
  done();
}

export async function clearNotifications() {
  const { supabase, userId } = await getSession();
  await supabase.from("notifications").delete().eq("user_id", userId).not("read_at", "is", null);
  done();
}
