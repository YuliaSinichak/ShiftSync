import { Suspense } from "react";
import { PageSkeleton } from "@/components/skeletons";
import type { Metadata } from "next";
import Link from "next/link";
import { addDays } from "date-fns";
import { ChevronLeft, ChevronRight, Send } from "lucide-react";
import { getSession } from "@/lib/session";
import { loadTeam } from "@/lib/data";
import { fmt, hhmm, parseDay, toISO, weekDays, weekStart, WEEKDAY_SHORT } from "@/lib/dates";
import { toMinutes } from "@/lib/scheduler";
import { AvailabilityEditor, type Entry } from "@/components/availability-editor";
import { LabelCard, Notice, PageTitle, Person, buttonClass, cn, Empty } from "@/components/ui";
import { remindAvailability } from "@/app/actions/schedule";
import type { Availability } from "@/lib/types";

export const metadata: Metadata = { title: "Доступність" };

const toEntry = (a: Availability): Entry => ({ date: a.date, start: hhmm(a.start_time), end: hhmm(a.end_time), kind: a.kind });

async function AvailabilityPageContent({ searchParams }: PageProps<"/availability">) {
  const sp = await searchParams;
  const s = await getSession();
  // Default: next week — that's the one being planned.
  const start = weekStart(typeof sp.week === "string" ? parseDay(sp.week) : addDays(new Date(), 7));
  const days = weekDays(start).map(toISO);
  const from = days[0];
  const to = days[6];
  const prev = toISO(addDays(start, -7));
  const next = toISO(addDays(start, 7));

  const nav = (
    <nav aria-label="Тижні" className="flex gap-1.5">
      <Link href={`/availability?week=${prev}`} aria-label="Попередній тиждень" className={buttonClass("secondary", "w-11 px-0")}>
        <ChevronLeft aria-hidden className="size-5" />
      </Link>
      <Link href={`/availability?week=${next}`} aria-label="Наступний тиждень" className={buttonClass("secondary", "w-11 px-0")}>
        <ChevronRight aria-hidden className="size-5" />
      </Link>
    </nav>
  );
  const range = `${fmt(from, "d MMM")} – ${fmt(to, "d MMM")}`;

  if (!s.isEmployer) {
    const { data } = await s.supabase
      .from("availability")
      .select("*")
      .eq("employee_id", s.userId)
      .gte("date", prev)
      .lte("date", to)
      .order("date")
      .order("start_time");
    const list = (data ?? []) as Availability[];
    return (
      <div className="space-y-4">
        <PageTitle title="Коли я можу працювати" sub={range} actions={nav} />
        {sp.welcome === "1" && <Notice tone="success">Ви в команді! Позначте, коли можете працювати наступного тижня, — графік складеться з урахуванням цього.</Notice>}
        <p className="max-w-[65ch] text-[15px] text-ink-soft">
          Торкніться частини дня або додайте свій час. Зірочка означає «дуже хочу цю зміну» — алгоритм віддасть їй перевагу. Дні без позначок вважаються вихідними.
        </p>
        <AvailabilityEditor
          key={from}
          week={from}
          days={days}
          initial={list.filter((a) => a.date >= from).map(toEntry)}
          previous={list.filter((a) => a.date < from).map(toEntry)}
        />
      </div>
    );
  }

  const team = (await loadTeam(s.supabase, s.workplace.id)).filter((p) => p.role === "employee");
  const { data } = await s.supabase.from("availability").select("*").eq("workplace_id", s.workplace.id).gte("date", from).lte("date", to);
  const list = (data ?? []) as Availability[];
  const missing = team.filter((p) => !list.some((a) => a.employee_id === p.id));
  const BAR_FROM = 6 * 60;
  const SPAN = 18 * 60;

  return (
    <div className="space-y-5">
      <PageTitle title="Доступність команди" sub={range} actions={nav} />
      {team.length === 0 ? (
        <Empty title="У команді ще немає працівників" action={<Link href="/team" className={buttonClass()}>Запросити</Link>}>
          Надішліть код запрошення, і тут зʼявиться, коли кожен може працювати.
        </Empty>
      ) : (
        <>
          {missing.length > 0 && (
            <Notice tone="warn">
              <span className="flex flex-wrap items-center justify-between gap-2">
                <span>Ще не вказали: {missing.map((m) => m.full_name).join(", ")}.</span>
                <form action={remindAvailability}>
                  <input type="hidden" name="week" value={from} />
                  <button className="inline-flex items-center gap-1.5 font-bold underline">
                    <Send aria-hidden className="size-4" /> Нагадати
                  </button>
                </form>
              </span>
            </Notice>
          )}
          <div className="label-card overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-left">
              <thead>
                <tr className="border-b-2 border-ink">
                  <th scope="col" className="label-head w-[200px] px-4 py-3">Працівник</th>
                  {days.map((d, i) => (
                    <th key={d} scope="col" className="px-2 py-3 text-center">
                      <span className="block text-[11px] font-extrabold">{WEEKDAY_SHORT[i]}</span>
                      <span className="text-[15px] font-bold">{fmt(d, "d")}</span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {team.map((p) => (
                  <tr key={p.id} className="border-b border-line last:border-0">
                    <th scope="row" className="px-4 py-3 font-normal">
                      <Person name={p.full_name} color={p.color} sub={p.position ?? undefined} />
                    </th>
                    {days.map((d) => {
                      const mine = list.filter((a) => a.employee_id === p.id && a.date === d);
                      const label = mine.length
                        ? mine.map((a) => (a.kind === "unavailable" ? "не може" : `${hhmm(a.start_time)}–${hhmm(a.end_time)}${a.kind === "preferred" ? " (хоче)" : ""}`)).join(", ")
                        : "—";
                      return (
                        <td key={d} className="px-1.5 py-3 align-middle">
                          <div className="relative h-7 overflow-hidden rounded-md bg-ground" title={label}>
                            {mine.map((a) => {
                              const st = Math.max(0, toMinutes(a.start_time) - BAR_FROM);
                              const en = Math.min(SPAN, Math.max(st + 15, toMinutes(a.end_time) - BAR_FROM));
                              return (
                                <span
                                  key={a.id}
                                  className={cn("ink absolute inset-y-0", a.kind === "unavailable" ? "bg-red/70" : a.kind === "preferred" ? "bg-yellow" : "")}
                                  style={{ left: `${(st / SPAN) * 100}%`, width: `${((en - st) / SPAN) * 100}%`, background: a.kind === "available" ? p.color : undefined }}
                                />
                              );
                            })}
                          </div>
                          <span className="mt-1 block truncate text-center text-[11px] font-semibold text-ink-soft">{label}</span>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <LabelCard title="Як читати">
            <ul className="flex flex-wrap gap-x-5 gap-y-2 p-4 text-[13px] font-semibold">
              <li className="flex items-center gap-2"><span className="h-3 w-6 rounded bg-blue" /> може (колір людини)</li>
              <li className="flex items-center gap-2"><span className="h-3 w-6 rounded bg-yellow" /> дуже хоче</li>
              <li className="flex items-center gap-2"><span className="h-3 w-6 rounded bg-red/70" /> не може</li>
              <li className="text-ink-soft">Смужка — день з 06:00 до 24:00</li>
            </ul>
          </LabelCard>
        </>
      )}
    </div>
  );
}

// Explicit boundary: searchParams and the user session are request-time data.
export default function AvailabilityPage(props: PageProps<"/availability">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AvailabilityPageContent {...props} />
    </Suspense>
  );
}
