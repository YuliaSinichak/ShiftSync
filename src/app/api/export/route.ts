import { addDays, parseISO } from "date-fns";
import type { NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { loadShifts, loadTeam } from "@/lib/data";
import { toISO, weekStart } from "@/lib/dates";
import { shiftHours } from "@/lib/scheduler";
import type { Profile } from "@/lib/types";

const cell = (v: string | number) => {
  const s = String(v);
  // Quote, and neutralise spreadsheet formula injection.
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
};

export async function GET(req: NextRequest) {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) return new Response("Unauthorized", { status: 401 });
  const { data: me } = await supabase.from("profiles").select("*").eq("id", userId).single<Profile>();
  if (!me || me.role !== "employer" || !me.workplace_id) return new Response("Forbidden", { status: 403 });

  const start = weekStart(parseISO(req.nextUrl.searchParams.get("week") ?? toISO(new Date())));
  const from = toISO(start);
  const team = await loadTeam(supabase, me.workplace_id);
  const shifts = await loadShifts(supabase, me.workplace_id, from, toISO(addDays(start, 6)), team);

  const rows = [["Дата", "Початок", "Кінець", "Годин", "Посада", "Потрібно", "Призначено", "Люди", "Статус", "Нотатка"]];
  for (const s of shifts) {
    rows.push([
      s.date,
      s.start_time.slice(0, 5),
      s.end_time.slice(0, 5),
      String(shiftHours(s.start_time, s.end_time)).replace(".", ","),
      s.position ?? "",
      String(s.required_staff),
      String(s.people.length),
      s.people.map((p) => p.full_name).join("; "),
      s.status === "published" ? "опубліковано" : "чернетка",
      s.note ?? "",
    ]);
  }
  const csv = "\uFEFF" + rows.map((r) => r.map(cell).join(",")).join("\r\n");
  return new Response(csv, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="shiftsync-${from}.csv"`,
      "cache-control": "private, no-store",
    },
  });
}
