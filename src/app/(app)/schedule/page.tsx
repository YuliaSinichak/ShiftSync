import { Suspense } from "react";
import { PageSkeleton } from "@/components/skeletons";
import type { Metadata } from "next";
import Link from "next/link";
import { addDays } from "date-fns";
import { ChevronLeft, ChevronRight, Download } from "lucide-react";
import { getSession } from "@/lib/session";
import { loadShifts, loadTeam } from "@/lib/data";
import { fmt, parseDay, toISO, weekDays, weekStart } from "@/lib/dates";
import { PageTitle, Stamp, buttonClass } from "@/components/ui";
import { PrintButton, ScheduleBoard } from "@/components/schedule-board";
import type { Availability } from "@/lib/types";

export const metadata: Metadata = { title: "Графік" };

async function SchedulePageContent({ searchParams }: PageProps<"/schedule">) {
  const sp = await searchParams;
  const s = await getSession();
  const dayParam = typeof sp.day === "string" ? sp.day : undefined;
  const weekParam = typeof sp.week === "string" ? sp.week : dayParam;
  const start = weekStart(parseDay(weekParam));
  const days = weekDays(start).map(toISO);
  const from = days[0];
  const to = days[6];

  const team = await loadTeam(s.supabase, s.workplace.id);
  const shifts = await loadShifts(s.supabase, s.workplace.id, from, to, team);
  let availability: Availability[] = [];
  if (s.isEmployer) {
    const { data } = await s.supabase.from("availability").select("*").eq("workplace_id", s.workplace.id).gte("date", from).lte("date", to);
    availability = (data ?? []) as Availability[];
  }
  const drafts = shifts.filter((x) => x.status === "draft").length;
  const prev = toISO(addDays(start, -7));
  const next = toISO(addDays(start, 7));
  const thisWeek = toISO(weekStart(new Date()));
  const initialDay = dayParam && days.includes(dayParam) ? dayParam : days.includes(toISO(new Date())) ? toISO(new Date()) : days[0];

  return (
    <div>
      <PageTitle
        title="Графік"
        sub={
          <span className="flex flex-wrap items-center gap-2">
            {fmt(from, "d MMM")} – {fmt(to, "d MMM yyyy")}
            {s.isEmployer && shifts.length > 0 && (drafts ? <Stamp tone="blue">Чернеток: {drafts}</Stamp> : <Stamp tone="green">Опубліковано</Stamp>)}
          </span>
        }
        actions={
          <nav aria-label="Тижні" className="flex items-center gap-1.5 print:hidden">
            <Link href={`/schedule?week=${prev}`} aria-label="Попередній тиждень" className={buttonClass("secondary", "w-11 px-0")}>
              <ChevronLeft aria-hidden className="size-5" />
            </Link>
            {from !== thisWeek && (
              <Link href={`/schedule?week=${thisWeek}`} className={buttonClass("secondary")}>Цей тиждень</Link>
            )}
            <Link href={`/schedule?week=${next}`} aria-label="Наступний тиждень" className={buttonClass("secondary", "w-11 px-0")}>
              <ChevronRight aria-hidden className="size-5" />
            </Link>
            {s.isEmployer && (
              <a href={`/api/export?week=${from}`} className={buttonClass("ghost", "hidden sm:inline-flex")} aria-label="Завантажити CSV">
                <Download aria-hidden className="size-4.5" /> CSV
              </a>
            )}
            <PrintButton />
          </nav>
        }
      />
      <ScheduleBoard
        key={from}
        week={from}
        days={days}
        shifts={shifts}
        team={team.filter((p) => p.role === "employee")}
        availability={availability}
        isEmployer={s.isEmployer}
        userId={s.userId}
        initialDay={initialDay}
        today={toISO(new Date())}
      />
    </div>
  );
}

// Explicit boundary: searchParams and the user session are request-time data.
export default function SchedulePage(props: PageProps<"/schedule">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <SchedulePageContent {...props} />
    </Suspense>
  );
}
