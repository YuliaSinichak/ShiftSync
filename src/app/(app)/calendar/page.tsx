import { Suspense } from "react";
import { PageSkeleton } from "@/components/skeletons";
import type { Metadata } from "next";
import Link from "next/link";
import { addMonths, format, isSameMonth, startOfMonth } from "date-fns";
import { ChevronLeft, ChevronRight, CalendarPlus } from "lucide-react";
import { getSession } from "@/lib/session";
import { loadShifts, loadTeam } from "@/lib/data";
import { fmt, monthGrid, timeRange, toISO, weekStart, WEEKDAY_SHORT, formatHours } from "@/lib/dates";
import { shiftHours } from "@/lib/scheduler";
import { Empty, LabelCard, PageTitle, buttonClass, cn } from "@/components/ui";
import type { TimeOff } from "@/lib/types";

export const metadata: Metadata = { title: "Календар" };

async function CalendarPageContent({ searchParams }: PageProps<"/calendar">) {
  const sp = await searchParams;
  const s = await getSession();
  const m = typeof sp.month === "string" && /^\d{4}-\d{2}$/.test(sp.month) ? new Date(`${sp.month}-01T12:00:00`) : new Date();
  const month = startOfMonth(m);
  const grid = monthGrid(month);
  const from = toISO(grid[0]);
  const to = toISO(grid[grid.length - 1]);

  const team = await loadTeam(s.supabase, s.workplace.id);
  const all = await loadShifts(s.supabase, s.workplace.id, from, to, team);
  const shifts = s.isEmployer ? all : all.filter((x) => x.people.some((p) => p.id === s.userId));
  const { data: offData } = await s.supabase
    .from("time_off")
    .select("*")
    .eq("status", "approved")
    .lte("start_date", to)
    .gte("end_date", from);
  const off = (offData ?? []) as TimeOff[];
  const byId = new Map(team.map((p) => [p.id, p]));
  const today = toISO(new Date());
  const monthShifts = shifts.filter((x) => isSameMonth(new Date(`${x.date}T12:00:00`), month));
  const monthHours = monthShifts.reduce(
    (n, x) => n + shiftHours(x.start_time, x.end_time) * (s.isEmployer ? x.people.length : 1),
    0,
  );

  return (
    <div className="space-y-5">
      <PageTitle
        title={fmt(month, "LLLL yyyy").replace(/^./, (c) => c.toUpperCase())}
        sub={s.isEmployer ? `Змін: ${monthShifts.length} · ${formatHours(monthHours)} роботи команди` : `Мої зміни: ${monthShifts.length} · ${formatHours(monthHours)}`}
        actions={
          <nav aria-label="Місяці" className="flex gap-1.5">
            <Link href={`/calendar?month=${format(addMonths(month, -1), "yyyy-MM")}`} aria-label="Попередній місяць" className={buttonClass("secondary", "w-11 px-0")}>
              <ChevronLeft aria-hidden className="size-5" />
            </Link>
            <Link href={`/calendar?month=${format(new Date(), "yyyy-MM")}`} className={buttonClass("secondary")}>Сьогодні</Link>
            <Link href={`/calendar?month=${format(addMonths(month, 1), "yyyy-MM")}`} aria-label="Наступний місяць" className={buttonClass("secondary", "w-11 px-0")}>
              <ChevronRight aria-hidden className="size-5" />
            </Link>
            {!s.isEmployer && (
              <a href="/api/ics" className={buttonClass("ghost", "hidden sm:inline-flex")}>
                <CalendarPlus aria-hidden className="size-4.5" /> .ics
              </a>
            )}
          </nav>
        }
      />

      <div className="label-card overflow-hidden">
        <div className="grid grid-cols-7 border-b-2 border-ink">
          {WEEKDAY_SHORT.map((d) => (
            <div key={d} className="py-2 text-center text-[11px] font-extrabold">{d}</div>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {grid.map((d, i) => {
            const iso = toISO(d);
            const inMonth = isSameMonth(d, month);
            const list = shifts.filter((x) => x.date === iso);
            const offs = off.filter((o) => o.start_date <= iso && iso <= o.end_date);
            const gaps = s.isEmployer && list.some((x) => x.people.length < x.required_staff);
            return (
              <Link
                key={iso}
                href={`/schedule?week=${toISO(weekStart(d))}&day=${iso}`}
                aria-label={`${fmt(d, "d MMMM")}: змін ${list.length}${gaps ? ", є непокриті" : ""}`}
                className={cn(
                  "group relative flex min-h-[68px] flex-col gap-1 border-line p-1.5 transition-colors hover:bg-blue-wash sm:min-h-[112px] sm:p-2",
                  i % 7 !== 6 && "border-r",
                  i < grid.length - 7 && "border-b",
                  !inMonth && "bg-ground/70 text-ink-soft",
                  offs.length > 0 && "bg-yellow-wash",
                )}
              >
                <span
                  className={cn(
                    "grid size-7 place-items-center rounded-full text-[13px] font-bold",
                    iso === today && "bg-pink text-white",
                  )}
                >
                  {fmt(d, "d")}
                </span>
                {/* Phone: ink dots. Desktop: time labels in the person's ink. */}
                <span className="flex flex-wrap gap-0.5 sm:hidden">
                  {list.slice(0, 4).map((x) => (
                    <span
                      key={x.id}
                      className={cn("h-1.5 w-3 rounded-full", x.people.length < x.required_staff && s.isEmployer ? "border border-dashed border-pink bg-transparent" : "")}
                      style={{ background: x.people.length >= x.required_staff || !s.isEmployer ? (s.isEmployer ? x.people[0]?.color : s.profile.color) : undefined }}
                    />
                  ))}
                </span>
                <span className="hidden space-y-1 sm:block">
                  {list.slice(0, 3).map((x) => (
                    <span key={x.id} className="flex items-center gap-1 text-[11px] font-semibold">
                      <span aria-hidden className="flex">
                        {(s.isEmployer ? x.people : x.people.filter((p) => p.id === s.userId)).slice(0, 3).map((p, k) => (
                          <span key={p.id} className="ink size-2.5 rounded-full" style={{ background: p.color, marginLeft: k ? -4 : 0 }} />
                        ))}
                        {s.isEmployer && x.people.length < x.required_staff && <span className="size-2.5 rounded-full border-2 border-dashed border-pink" style={{ marginLeft: x.people.length ? -4 : 0 }} />}
                      </span>
                      {timeRange(x.start_time, x.end_time)}
                    </span>
                  ))}
                  {list.length > 3 && <span className="text-[11px] font-semibold text-ink-soft">ще {list.length - 3}</span>}
                  {offs.slice(0, 2).map((o) => (
                    <span key={o.id} className="block truncate text-[11px] font-semibold">
                      {s.isEmployer ? `${byId.get(o.employee_id)?.full_name.split(" ")[0] ?? ""} · вихідний` : "Вихідний"}
                    </span>
                  ))}
                </span>
              </Link>
            );
          })}
        </div>
      </div>

      <LabelCard title={s.isEmployer ? "Найближчі зміни" : "Мої зміни цього місяця"}>
        {monthShifts.filter((x) => x.date >= today).length ? (
          <ul className="divide-y-2 divide-line">
            {monthShifts
              .filter((x) => x.date >= today)
              .slice(0, 12)
              .map((x) => (
                <li key={x.id} className="grid grid-cols-[56px_1fr_auto] items-center gap-3 px-4 py-3">
                  <span className="text-[12px] font-extrabold uppercase">
                    {fmt(x.date, "EEEEEE")}
                    <span className="block text-[20px] leading-none">{fmt(x.date, "d")}</span>
                  </span>
                  <span className="min-w-0">
                    <span className="block font-extrabold">{timeRange(x.start_time, x.end_time)}</span>
                    <span className="block truncate text-[13px] text-ink-soft">
                      {s.isEmployer ? x.people.map((p) => p.full_name.split(" ")[0]).join(", ") || "нікого" : x.position ?? "Зміна"}
                    </span>
                  </span>
                  {s.isEmployer && x.people.length < x.required_staff ? (
                    <span className="text-[13px] font-bold text-pink-deep">бракує {x.required_staff - x.people.length}</span>
                  ) : (
                    <span className="text-[13px] text-ink-soft">{formatHours(shiftHours(x.start_time, x.end_time))}</span>
                  )}
                </li>
              ))}
          </ul>
        ) : (
          <div className="p-4">
            <Empty title="Попереду змін немає">Коли зʼявиться опублікований графік, зміни будуть тут.</Empty>
          </div>
        )}
      </LabelCard>
    </div>
  );
}

// Explicit boundary: searchParams and the user session are request-time data.
export default function CalendarPage(props: PageProps<"/calendar">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <CalendarPageContent {...props} />
    </Suspense>
  );
}
