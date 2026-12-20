import { addDays } from "date-fns";
import { createClient } from "@/lib/supabase/server";
import { toISO } from "@/lib/dates";

const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
const stamp = (date: string, time: string) => `${date.replace(/-/g, "")}T${time.slice(0, 5).replace(":", "")}00`;

export async function GET() {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) return new Response("Unauthorized", { status: 401 });

  const { data: asg } = await supabase.from("assignments").select("shift_id").eq("employee_id", userId);
  const ids = (asg ?? []).map((a) => a.shift_id);
  const { data: shifts } = ids.length
    ? await supabase
        .from("shifts")
        .select("id,date,start_time,end_time,position,note,status")
        .in("id", ids)
        .eq("status", "published")
        .gte("date", toISO(addDays(new Date(), -30)))
    : { data: [] };
  const { data: wp } = await supabase.from("profiles").select("workplaces(name,timezone)").eq("id", userId).single();
  const place = (wp?.workplaces as unknown as { name: string; timezone: string } | null) ?? { name: "ShiftSync", timezone: "Europe/Kyiv" };

  const now = new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//ShiftSync//UK",
    "CALSCALE:GREGORIAN",
    `X-WR-CALNAME:${esc("Зміни · " + place.name)}`,
  ];
  for (const s of shifts ?? []) {
    const endDate = s.end_time <= s.start_time ? toISO(addDays(new Date(`${s.date}T12:00:00`), 1)) : s.date;
    lines.push(
      "BEGIN:VEVENT",
      `UID:${s.id}@shiftsync`,
      `DTSTAMP:${now}`,
      `DTSTART;TZID=${place.timezone}:${stamp(s.date, s.start_time)}`,
      `DTEND;TZID=${place.timezone}:${stamp(endDate, s.end_time)}`,
      `SUMMARY:${esc(`Зміна${s.position ? " · " + s.position : ""} · ${place.name}`)}`,
      ...(s.note ? [`DESCRIPTION:${esc(s.note)}`] : []),
      "BEGIN:VALARM",
      "TRIGGER:-PT1H",
      "ACTION:DISPLAY",
      "DESCRIPTION:Зміна через годину",
      "END:VALARM",
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return new Response(lines.join("\r\n"), {
    headers: {
      "content-type": "text/calendar; charset=utf-8",
      "content-disposition": 'attachment; filename="shiftsync.ics"',
      "cache-control": "private, no-store",
    },
  });
}
