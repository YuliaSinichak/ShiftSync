import type { NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { verifyIntegrationSecret } from "@/lib/integration-auth";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 86_400_000;

/**
 * n8n feed: published shifts with the people's first name + Telegram chat id.
 * Only people who linked Telegram are included.
 *   ?date=YYYY-MM-DD                 one day (daily reminder)
 *   ?from=YYYY-MM-DD&to=YYYY-MM-DD   range, max 31 days (bot "my week")
 *   &telegram_chat_id=123            optional: only that person's shifts
 */
export async function GET(req: NextRequest) {
  if (!verifyIntegrationSecret(req)) return Response.json({ error: "unauthorized" }, { status: 401 });
  const q = req.nextUrl.searchParams;
  const date = q.get("date");
  const from = date ?? q.get("from") ?? "";
  const to = date ?? q.get("to") ?? "";
  if (!DATE_RE.test(from) || !DATE_RE.test(to)) {
    return Response.json({ error: "pass date=YYYY-MM-DD or from=…&to=…" }, { status: 400 });
  }
  const span = (Date.parse(to) - Date.parse(from)) / DAY_MS;
  if (!(span >= 0 && span <= 31)) return Response.json({ error: "range must be 0–31 days" }, { status: 400 });
  const chatFilter = q.get("telegram_chat_id");
  if (chatFilter !== null && !/^-?\d{1,20}$/.test(chatFilter)) {
    return Response.json({ error: "bad telegram_chat_id" }, { status: 400 });
  }

  const db = createAdminClient();
  const { data, error } = await db
    .from("shifts")
    .select("id,date,start_time,end_time,position,note,workplaces(name),assignments(profiles(full_name,telegram_chat_id))")
    .gte("date", from)
    .lte("date", to)
    .eq("status", "published")
    .order("date")
    .order("start_time");
  if (error) return Response.json({ error: "query failed" }, { status: 500 });

  type Row = {
    id: string;
    date: string;
    start_time: string;
    end_time: string;
    position: string | null;
    note: string | null;
    workplaces: { name: string } | null;
    assignments: { profiles: { full_name: string; telegram_chat_id: string | null } | null }[];
  };
  const reminders = ((data ?? []) as unknown as Row[]).flatMap((s) =>
    s.assignments
      .map((a) => a.profiles)
      .filter((p): p is { full_name: string; telegram_chat_id: string } => !!p?.telegram_chat_id)
      .filter((p) => chatFilter === null || p.telegram_chat_id === chatFilter)
      .map((p) => ({
        telegram_chat_id: p.telegram_chat_id,
        name: p.full_name.split(" ")[0],
        workplace: s.workplaces?.name ?? "",
        date: s.date,
        start: s.start_time.slice(0, 5),
        end: s.end_time.slice(0, 5),
        position: s.position,
        note: s.note,
      })),
  );
  return Response.json({ from, to, count: reminders.length, reminders });
}
