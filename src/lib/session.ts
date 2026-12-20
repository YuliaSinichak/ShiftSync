import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { io } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type { Profile, Workplace } from "@/lib/types";

/** Loads user + profile + workplace once per request. */
const load = cache(async () => {
  // Auth reads the current time (Date.now) and the user's cookies, so this must
  // run at request time. io() has to come BEFORE any Supabase auth call.
  await io();
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub as string | undefined;
  if (!userId) return { supabase, userId: null, profile: null, workplace: null, error: null };

  const { data: profile, error } = await supabase.from("profiles").select("*").eq("id", userId).single<Profile>();
  let workplace: Workplace | null = null;
  if (profile?.workplace_id) {
    const { data } = await supabase.from("workplaces").select("*").eq("id", profile.workplace_id).single<Workplace>();
    workplace = data;
  }
  return { supabase, userId, profile, workplace, error };
});

/** Signed-in user, workplace optional (used by onboarding). */
export async function getUserSession() {
  const s = await load();
  if (!s.userId) redirect("/login");
  // Signed in but no profile row (migration not applied, or user predates it).
  // Sending this user to /login would bounce straight back (proxy) in a loop.
  if (!s.profile) {
    const q = new URLSearchParams();
    if (s.error?.code) q.set("code", s.error.code.slice(0, 20));
    if (s.error?.message) q.set("msg", s.error.message.slice(0, 200));
    redirect(`/account-problem${q.size ? `?${q}` : ""}`);
  }
  return { ...s, userId: s.userId, profile: s.profile, isEmployer: s.profile.role === "employer" };
}

/** Signed-in user with a workplace; otherwise sends to onboarding. */
export async function getSession() {
  const s = await getUserSession();
  if (!s.workplace) redirect("/onboarding");
  return { ...s, workplace: s.workplace };
}

export async function requireEmployer() {
  const s = await getSession();
  if (!s.isEmployer) redirect("/dashboard");
  return s;
}
