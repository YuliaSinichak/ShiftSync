import { createAdminClient } from "@/lib/supabase/admin";
import { verifyIntegrationSecret } from "@/lib/integration-auth";

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Telegram bot (via n8n) submits availability for the employee linked to a chat id.
 * Body: { telegram_chat_id, entries: [{ date, start, end, kind? }] } — replaces those dates.
 */
export async function POST(req: Request) {
  if (!verifyIntegrationSecret(req)) return Response.json({ error: "unauthorized" }, { status: 401 });
  let body: { telegram_chat_id?: unknown; entries?: unknown };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "invalid json" }, { status: 400 });
  }
  const chatId = String(body.telegram_chat_id ?? "");
  if (!/^-?\d{1,20}$/.test(chatId)) return Response.json({ error: "telegram_chat_id required" }, { status: 400 });
  if (!Array.isArray(body.entries) || body.entries.length === 0 || body.entries.length > 30) {
    return Response.json({ error: "entries must be a non-empty array (max 30)" }, { status: 400 });
  }
  const entries = body.entries as { date?: string; start?: string; end?: string; kind?: string }[];
  for (const e of entries) {
    if (!DATE_RE.test(e.date ?? "") || !TIME_RE.test(e.start ?? "") || !TIME_RE.test(e.end ?? "") || e.start === e.end) {
      return Response.json({ error: "each entry needs date YYYY-MM-DD, start/end HH:MM" }, { status: 400 });
    }
    if (e.kind && !["available", "preferred", "unavailable"].includes(e.kind)) {
      return Response.json({ error: "kind must be available | preferred | unavailable" }, { status: 400 });
    }
  }

  const db = createAdminClient();
  const { data: person } = await db
    .from("profiles")
    .select("id,workplace_id,full_name")
    .eq("telegram_chat_id", chatId)
    .eq("role", "employee")
    .not("workplace_id", "is", null)
    .maybeSingle();
  if (!person) return Response.json({ error: "no employee linked to this chat id" }, { status: 404 });

  const dates = [...new Set(entries.map((e) => e.date!))];
  await db.from("availability").delete().eq("employee_id", person.id).in("date", dates);
  const { error } = await db.from("availability").insert(
    entries.map((e) => ({
      employee_id: person.id,
      workplace_id: person.workplace_id,
      date: e.date,
      start_time: e.start,
      end_time: e.end,
      kind: e.kind ?? "available",
    })),
  );
  if (error) return Response.json({ error: "save failed" }, { status: 500 });
  return Response.json({ ok: true, saved: entries.length, name: person.full_name.split(" ")[0] });
}
