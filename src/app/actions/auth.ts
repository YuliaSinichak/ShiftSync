"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import type { ActionState } from "@/lib/types";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function safeNext(value: FormDataEntryValue | null) {
  const v = typeof value === "string" ? value : "";
  return v.startsWith("/") && !v.startsWith("//") ? v : "/dashboard";
}

export async function signIn(_: ActionState, form: FormData): Promise<ActionState> {
  const email = String(form.get("email") ?? "").trim();
  const password = String(form.get("password") ?? "");
  if (!EMAIL_RE.test(email) || !password) return { error: "Введіть email і пароль." };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { error: "Невірний email або пароль." };
  redirect(safeNext(form.get("next")));
}

export async function signUp(_: ActionState, form: FormData): Promise<ActionState> {
  const fullName = String(form.get("full_name") ?? "").trim();
  const email = String(form.get("email") ?? "").trim();
  const password = String(form.get("password") ?? "");
  const role = form.get("role") === "employer" ? "employer" : "employee";

  if (fullName.length < 2) return { error: "Вкажіть імʼя (хоча б 2 літери)." };
  if (!EMAIL_RE.test(email)) return { error: "Перевірте email." };
  if (password.length < 8) return { error: "Пароль має містити щонайменше 8 символів." };

  const supabase = await createClient();
  const origin = (await headers()).get("origin") ?? "";
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { full_name: fullName, role }, emailRedirectTo: `${origin}/auth/confirm` },
  });
  if (error) {
    return { error: error.message.includes("registered") ? "Цей email вже зареєстровано. Увійдіть." : "Не вдалося зареєструватися. Спробуйте ще раз." };
  }
  if (!data.session) return { message: "Майже готово! Підтвердіть email за посиланням у листі, потім увійдіть." };
  redirect("/onboarding");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
