"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSession, getUserSession, requireEmployer } from "@/lib/session";
import type { ActionState } from "@/lib/types";

export async function createWorkplace(_: ActionState, form: FormData): Promise<ActionState> {
  const name = String(form.get("name") ?? "").trim();
  if (name.length < 2 || name.length > 80) return { error: "Назва має містити від 2 до 80 символів." };
  const { supabase, isEmployer } = await getUserSession();
  if (!isEmployer) return { error: "Створити заклад може лише роботодавець." };
  const { error } = await supabase.rpc("create_workplace", { p_name: name });
  if (error) return { error: "Не вдалося створити заклад. Можливо, він у вас уже є." };
  redirect("/dashboard?welcome=1");
}

export async function joinWorkplace(_: ActionState, form: FormData): Promise<ActionState> {
  const code = String(form.get("code") ?? "").trim().toUpperCase();
  if (!/^[A-F0-9]{8}$/.test(code)) return { error: "Код складається з 8 символів (цифри та літери A–F)." };
  const { supabase } = await getUserSession();
  const { error } = await supabase.rpc("join_workplace", { p_code: code });
  if (error) return { error: "Код не знайдено. Перепитайте його в керівника." };
  redirect("/availability?welcome=1");
}

export async function regenerateInvite(): Promise<void> {
  const { supabase } = await requireEmployer();
  await supabase.rpc("regenerate_invite_code");
  revalidatePath("/team");
}

export async function updateWorkplace(_: ActionState, form: FormData): Promise<ActionState> {
  const { supabase, workplace } = await requireEmployer();
  const name = String(form.get("name") ?? "").trim();
  const rest = Number(form.get("min_rest_hours"));
  if (name.length < 2 || name.length > 80) return { error: "Назва має містити від 2 до 80 символів." };
  if (!Number.isInteger(rest) || rest < 0 || rest > 24) return { error: "Відпочинок між змінами: від 0 до 24 годин." };
  const { error } = await supabase.from("workplaces").update({ name, min_rest_hours: rest }).eq("id", workplace.id);
  if (error) return { error: "Не вдалося зберегти." };
  revalidatePath("/", "layout");
  return { message: "Налаштування закладу збережено." };
}

export async function updateEmployee(_: ActionState, form: FormData): Promise<ActionState> {
  const { supabase, workplace } = await requireEmployer();
  const id = String(form.get("id") ?? "");
  const position = String(form.get("position") ?? "").trim() || null;
  const maxHours = Number(form.get("max_hours_week"));
  if (!Number.isInteger(maxHours) || maxHours < 1 || maxHours > 80) return { error: "Ліміт годин: від 1 до 80." };
  if (position && position.length > 40) return { error: "Посада — до 40 символів." };
  const { error } = await supabase
    .from("profiles")
    .update({ position, max_hours_week: maxHours })
    .eq("id", id)
    .eq("workplace_id", workplace.id);
  if (error) return { error: "Не вдалося зберегти." };
  revalidatePath("/team");
  return { message: "Збережено." };
}

export async function removeEmployee(form: FormData): Promise<void> {
  const { supabase } = await requireEmployer();
  await supabase.rpc("remove_employee", { p_employee: String(form.get("id") ?? "") });
  revalidatePath("/team");
}

const COLOR_RE = /^#[0-9A-Fa-f]{6}$/;

export async function updateProfile(_: ActionState, form: FormData): Promise<ActionState> {
  const { supabase, userId } = await getSession();
  const fullName = String(form.get("full_name") ?? "").trim();
  const color = String(form.get("color") ?? "");
  const tg = String(form.get("telegram_chat_id") ?? "").trim() || null;
  if (fullName.length < 2 || fullName.length > 80) return { error: "Імʼя — від 2 до 80 символів." };
  if (!COLOR_RE.test(color)) return { error: "Оберіть колір зі списку." };
  if (tg && !/^-?\d{1,20}$/.test(tg)) return { error: "Telegram chat ID складається лише з цифр." };
  const { error } = await supabase
    .from("profiles")
    .update({ full_name: fullName, color, telegram_chat_id: tg })
    .eq("id", userId);
  if (error) return { error: "Не вдалося зберегти профіль." };
  revalidatePath("/", "layout");
  return { message: "Профіль збережено." };
}
