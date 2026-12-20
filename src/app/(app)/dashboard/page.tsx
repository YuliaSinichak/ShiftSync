import { Suspense } from "react";
import { PageSkeleton } from "@/components/skeletons";
import type { Metadata } from "next";
import Link from "next/link";
import { addDays, differenceInMinutes, parseISO } from "date-fns";
import { CalendarPlus, ArrowRightLeft, Sparkles, Send, Clock } from "lucide-react";
import { getSession } from "@/lib/session";
import { coverage, hoursFor, loadShifts, loadTeam } from "@/lib/data";
import { fmt, formatHours, timeRange, toISO, weekDays, weekStart } from "@/lib/dates";
import { shiftHours } from "@/lib/scheduler";
import { WeekInk, InkLegend } from "@/components/week-ink";
import { ButtonLink, Chip, Empty, LabelCard, Notice, PageTitle, Person, Stamp, buttonClass } from "@/components/ui";
import { claimSwap, decideSwap, decideTimeOff, offerSwap } from "@/app/actions/requests";
import { remindAvailability } from "@/app/actions/schedule";
import type { ShiftWithPeople, SwapRequest, TimeOff } from "@/lib/types";

export const metadata: Metadata = { title: "Головна" };

function countdown(s: ShiftWithPeople) {
  const start = parseISO(`${s.date}T${s.start_time}`);
  const mins = differenceInMinutes(start, new Date());
  if (mins <= 0) return { top: "зараз", big: "на зміні" };
  if (mins < 60) return { top: "через", big: `${mins} хв` };
  if (mins < 48 * 60) return { top: "через", big: `${Math.round(mins / 60)} год` };
  return { top: "через", big: `${Math.round(mins / 1440)} дн` };
}

async function DashboardPageContent({ searchParams }: PageProps<"/dashboard">) {
  const sp = await searchParams;
  const s = await getSession();
  const team = await loadTeam(s.supabase, s.workplace.id);
  const start = weekStart(new Date());
  const days = weekDays(start);
  const from = toISO(start);
  const to = toISO(addDays(start, 13));
  const shifts = await loadShifts(s.supabase, s.workplace.id, from, to, team);
  const thisWeek = shifts.filter((x) => x.date <= toISO(days[6]));
  const first = s.profile.full_name.split(" ")[0];

  return s.isEmployer ? (
    <EmployerHome s={s} team={team} days={days} shifts={thisWeek} nextWeekShifts={shifts.filter((x) => x.date > toISO(days[6]))} first={first} welcome={sp.welcome === "1"} />
  ) : (
    <EmployeeHome s={s} days={days} shifts={shifts} thisWeek={thisWeek} first={first} />
  );
}

type S = Awaited<ReturnType<typeof getSession>>;

async function EmployeeHome({ s, days, shifts, thisWeek, first }: { s: S; days: Date[]; shifts: ShiftWithPeople[]; thisWeek: ShiftWithPeople[]; first: string }) {
  const now = new Date();
  const mine = shifts
    .filter((x) => x.people.some((p) => p.id === s.userId))
    .filter((x) => {
      const end = parseISO(`${x.date}T${x.end_time}`);
      return (x.end_time <= x.start_time ? addDays(end, 1) : end) > now;
    });
  const next = mine[0];
  const hours = hoursFor(thisWeek, s.userId);

  const nextWeekFrom = toISO(addDays(days[0], 7));
  const nextWeekTo = toISO(addDays(days[0], 13));
  const [{ count: availCount }, { data: swaps }, { data: myAsg }] = await Promise.all([
    s.supabase.from("availability").select("id", { count: "exact", head: true }).eq("employee_id", s.userId).gte("date", nextWeekFrom).lte("date", nextWeekTo),
    s.supabase.from("swap_requests").select("*").eq("status", "open").neq("from_employee", s.userId),
    next ? s.supabase.from("assignments").select("id").eq("shift_id", next.id).eq("employee_id", s.userId).single() : Promise.resolve({ data: null }),
  ]);
  const openSwaps = (swaps ?? []) as SwapRequest[];
  const swapShifts = openSwaps.map((w) => ({ w, shift: shifts.find((x) => x.id === w.shift_id) })).filter((x) => x.shift);
  const cd = next ? countdown(next) : null;
  const mates = next ? next.people.filter((p) => p.id !== s.userId) : [];

  return (
    <div className="space-y-5">
      <PageTitle title={`Привіт, ${first}`} sub={fmt(new Date(), "EEEE, d MMMM")} />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <div className="space-y-5">
          {next && cd ? (
            <LabelCard title="Наступна зміна" aside={<Stamp>Опубліковано</Stamp>} className="animate-rise">
              <div className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 p-4">
                <p className="text-[40px] leading-none font-extrabold tracking-[-0.03em]">{timeRange(next.start_time, next.end_time)}</p>
                <p className="row-span-2 text-right text-[13px] font-semibold">
                  {cd.top}
                  <span className="block text-[22px] font-extrabold">{cd.big}</span>
                </p>
                <p className="text-[15px] font-semibold first-letter:uppercase">{fmt(next.date, "EEEE, d MMMM")}</p>
                <div className="col-span-2 mt-3 flex flex-wrap gap-2">
                  {next.position && <Chip>{next.position}</Chip>}
                  {mates.length > 0 && <Chip>з {mates.map((m) => m.full_name.split(" ")[0]).join(", ")}</Chip>}
                  <Chip>{formatHours(shiftHours(next.start_time, next.end_time))}</Chip>
                </div>
                {next.note && <p className="col-span-2 mt-2 text-[14px] text-ink-soft">Нотатка: {next.note}</p>}
              </div>
              <div className="flex flex-wrap gap-2 border-t-2 border-ink p-3">
                <a href="/api/ics" className={buttonClass("secondary", "flex-1")}>
                  <CalendarPlus aria-hidden className="size-4.5" /> У мій календар
                </a>
                {myAsg && (
                  <form action={offerSwap} className="flex-1">
                    <input type="hidden" name="assignment_id" value={(myAsg as { id: string }).id} />
                    <button className={buttonClass("secondary", "w-full")}>
                      <ArrowRightLeft aria-hidden className="size-4.5" /> Віддати зміну
                    </button>
                  </form>
                )}
              </div>
            </LabelCard>
          ) : (
            <Empty title="Найближчих змін немає" action={<ButtonLink href="/availability">Вказати доступність</ButtonLink>}>
              Коли керівник опублікує графік, ваша наступна зміна зʼявиться тут.
            </Empty>
          )}

          {!availCount && (
            <Notice tone="warn">
              <span className="flex flex-wrap items-center justify-between gap-2">
                <span>Ви ще не вказали доступність на наступний тиждень.</span>
                <Link href={`/availability?week=${nextWeekFrom}`} className="font-bold underline">Вказати зараз</Link>
              </span>
            </Notice>
          )}
        </div>

        <LabelCard title={`Мій тиждень · ${formatHours(hours)} з ${s.profile.max_hours_week}`}>
          <div className="p-3 sm:p-4">
            <WeekInk
              days={days}
              shifts={thisWeek}
              focusId={s.userId}
              showGaps={false}
              extraGaps={swapShifts.map(({ shift }) => ({ date: shift!.date, start: shift!.start_time, end: shift!.end_time }))}
              hrefFor={(d) => `/schedule?week=${toISO(days[0])}&day=${d}`}
            />
            <InkLegend
              items={[
                { name: "Ви", color: s.profile.color },
                ...[...new Map(thisWeek.filter((x) => x.people.some((p) => p.id === s.userId)).flatMap((x) => x.people).filter((p) => p.id !== s.userId).map((p) => [p.id, p])).values()].map((p) => ({ name: p.full_name.split(" ")[0], color: p.color })),
              ]}
              gapLabel={swapShifts.length ? "Можна взяти" : undefined}
            />
          </div>
        </LabelCard>
      </div>

      {swapShifts.length > 0 && (
        <LabelCard title="Колеги віддають зміни" tone="pink">
          <ul className="divide-y-2 divide-line">
            {swapShifts.map(({ w, shift }) => {
              const who = shift!.people.find((p) => p.id === w.from_employee);
              return (
                <li key={w.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div>
                    <p className="font-bold first-letter:uppercase">{fmt(shift!.date, "EEEE, d MMM")} · {timeRange(shift!.start_time, shift!.end_time)}</p>
                    <p className="text-[14px] text-ink-soft">{who?.full_name ?? "Колега"}{w.note ? ` · «${w.note}»` : ""}</p>
                  </div>
                  <form action={claimSwap}>
                    <input type="hidden" name="id" value={w.id} />
                    <button className={buttonClass("pink")}>Беру</button>
                  </form>
                </li>
              );
            })}
          </ul>
        </LabelCard>
      )}

      {mine.length > 1 && (
        <LabelCard title="Далі в графіку">
          <ul className="divide-y-2 divide-line">
            {mine.slice(1, 6).map((x) => (
              <li key={x.id} className="grid grid-cols-[64px_1fr_auto] items-center gap-3 px-4 py-3">
                <span className="text-[12px] font-extrabold uppercase">
                  {fmt(x.date, "EEEEEE")}
                  <span className="block text-[22px] leading-none">{fmt(x.date, "d")}</span>
                </span>
                <span>
                  <span className="block text-[17px] font-extrabold">{timeRange(x.start_time, x.end_time)}</span>
                  <span className="text-[13px] text-ink-soft">{x.position ?? "Зміна"}</span>
                </span>
                <span className="text-[13px] font-semibold text-ink-soft">{formatHours(shiftHours(x.start_time, x.end_time))}</span>
              </li>
            ))}
          </ul>
        </LabelCard>
      )}
    </div>
  );
}

async function EmployerHome({
  s,
  team,
  days,
  shifts,
  nextWeekShifts,
  first,
  welcome,
}: {
  s: S;
  team: Awaited<ReturnType<typeof loadTeam>>;
  days: Date[];
  shifts: ShiftWithPeople[];
  nextWeekShifts: ShiftWithPeople[];
  first: string;
  welcome: boolean;
}) {
  const staff = team.filter((p) => p.role === "employee");
  const cov = coverage(shifts);
  const drafts = [...shifts, ...nextWeekShifts].filter((x) => x.status === "draft").length;
  const scheduledHours = shifts.reduce((n, x) => n + shiftHours(x.start_time, x.end_time) * x.people.length, 0);
  const today = toISO(new Date());
  const todays = shifts.filter((x) => x.date === today);
  const nextFrom = toISO(addDays(days[0], 7));
  const nextTo = toISO(addDays(days[0], 13));

  const [{ data: off }, { data: swaps }, { data: avail }] = await Promise.all([
    s.supabase.from("time_off").select("*").eq("status", "pending").order("start_date"),
    s.supabase.from("swap_requests").select("*").eq("status", "claimed"),
    s.supabase.from("availability").select("employee_id").gte("date", nextFrom).lte("date", nextTo),
  ]);
  const submitted = new Set((avail ?? []).map((r) => r.employee_id as string));
  const missing = staff.filter((p) => !submitted.has(p.id));
  const byId = new Map(team.map((p) => [p.id, p]));
  const pendingOff = (off ?? []) as TimeOff[];
  const claimed = (swaps ?? []) as SwapRequest[];

  const facts = [
    { label: "Покриття тижня", value: `${cov.pct}%`, tone: cov.gaps ? "text-pink-deep" : "text-green-deep" },
    { label: "Непокритих місць", value: String(cov.gaps), tone: cov.gaps ? "text-pink-deep" : "" },
    { label: "Годин у графіку", value: String(Math.round(scheduledHours)), tone: "" },
    { label: "Чернеток", value: String(drafts), tone: drafts ? "text-blue" : "" },
  ];

  return (
    <div className="space-y-5">
      <PageTitle
        title={`Добрий день, ${first}`}
        sub={`${fmt(days[0], "d MMM")} – ${fmt(days[6], "d MMM")} · ${staff.length} у команді`}
        actions={
          <>
            <ButtonLink href={`/schedule?week=${nextFrom}`} variant="secondary">Наступний тиждень</ButtonLink>
            <ButtonLink href="/schedule">
              <Sparkles aria-hidden className="size-4.5" /> Скласти графік
            </ButtonLink>
          </>
        }
      />

      {welcome && (
        <Notice tone="success">
          Заклад створено! Відкрийте <Link href="/team" className="font-bold underline">Команду</Link>, щоб скопіювати код запрошення для працівників.
        </Notice>
      )}

      <dl className="label-card grid grid-cols-2 divide-line sm:grid-cols-4 sm:divide-x-2 max-sm:[&>div:nth-child(-n+2)]:border-b-2 max-sm:[&>div:nth-child(odd)]:border-r-2 max-sm:[&>div]:border-line">
        {facts.map((f) => (
          <div key={f.label} className="px-4 py-3">
            <dt className="label-head text-ink-soft">{f.label}</dt>
            <dd className={`mt-1 text-[28px] leading-none font-extrabold ${f.tone}`}>{f.value}</dd>
          </div>
        ))}
      </dl>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <LabelCard title="Покриття цього тижня" aside={<Link href="/schedule" className="text-[14px] font-semibold text-blue underline">Відкрити</Link>}>
          <div className="p-3 sm:p-4">
            <WeekInk days={days} shifts={shifts} hrefFor={(d) => `/schedule?day=${d}`} />
            <InkLegend items={staff.slice(0, 8).map((p) => ({ name: p.full_name.split(" ")[0], color: p.color }))} gapLabel="Ніхто не взяв" />
          </div>
        </LabelCard>

        <LabelCard title="Сьогодні на зміні" aside={<span className="text-[13px] font-semibold">{fmt(new Date(), "d MMM")}</span>}>
          {todays.length ? (
            <ul className="divide-y-2 divide-line">
              {todays.map((x) => (
                <li key={x.id} className="px-4 py-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[17px] font-extrabold">{timeRange(x.start_time, x.end_time)}</p>
                    {x.people.length < x.required_staff ? <Stamp>Бракує {x.required_staff - x.people.length}</Stamp> : <Stamp tone="green">Укомплектовано</Stamp>}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-3">
                    {x.people.map((p) => (
                      <Person key={p.id} name={p.full_name} color={p.color} sub={p.position ?? undefined} />
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="p-4 text-[15px] text-ink-soft">Сьогодні змін немає.</p>
          )}
        </LabelCard>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <LabelCard title="Чекають рішення" tone={pendingOff.length + claimed.length ? "pink" : "ink"}>
          {pendingOff.length + claimed.length === 0 ? (
            <p className="p-4 text-[15px] text-ink-soft">Усі запити оброблено.</p>
          ) : (
            <ul className="divide-y-2 divide-line">
              {pendingOff.map((r) => {
                const p = byId.get(r.employee_id);
                return (
                  <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                    <Person name={p?.full_name ?? "—"} color={p?.color ?? "#999"} sub={`Вихідні ${fmt(r.start_date, "d MMM")}${r.end_date !== r.start_date ? " – " + fmt(r.end_date, "d MMM") : ""}`} />
                    <Decide action={decideTimeOff} id={r.id} />
                  </li>
                );
              })}
              {claimed.map((w) => {
                const from = byId.get(w.from_employee);
                const to = w.claimed_by ? byId.get(w.claimed_by) : null;
                return (
                  <li key={w.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                    <Person name={`${from?.full_name.split(" ")[0]} → ${to?.full_name.split(" ")[0]}`} color={to?.color ?? "#999"} sub="Обмін зміною" />
                    <Decide action={decideSwap} id={w.id} />
                  </li>
                );
              })}
            </ul>
          )}
        </LabelCard>

        <LabelCard title="Доступність на наступний тиждень" aside={<span className="text-[13px] font-semibold">{staff.length - missing.length} з {staff.length}</span>}>
          <div className="p-4">
            <div className="h-3 overflow-hidden rounded-full bg-line" role="progressbar" aria-valuemin={0} aria-valuemax={staff.length} aria-valuenow={staff.length - missing.length} aria-label="Скільки людей вказали доступність">
              <div className="h-full rounded-full bg-green transition-[width] duration-500" style={{ width: `${staff.length ? ((staff.length - missing.length) / staff.length) * 100 : 0}%` }} />
            </div>
            {missing.length > 0 ? (
              <>
                <p className="mt-3 text-[14px] text-ink-soft">Ще не вказали: {missing.map((m) => m.full_name).join(", ")}</p>
                <form action={remindAvailability} className="mt-3">
                  <input type="hidden" name="week" value={nextFrom} />
                  <button className={buttonClass("secondary")}>
                    <Send aria-hidden className="size-4.5" /> Нагадати їм
                  </button>
                </form>
              </>
            ) : (
              <p className="mt-3 flex items-center gap-2 text-[14px] font-semibold text-green-deep">
                <Clock aria-hidden className="size-4.5" /> {staff.length ? "Усі вказали — можна складати графік." : "У команді ще немає працівників."}
              </p>
            )}
          </div>
        </LabelCard>
      </div>
    </div>
  );
}

function Decide({ action, id }: { action: (f: FormData) => Promise<void>; id: string }) {
  return (
    <form action={action} className="flex gap-2">
      <input type="hidden" name="id" value={id} />
      <button name="decision" value="reject" className={buttonClass("danger", "min-h-10 px-3")}>Відхилити</button>
      <button name="decision" value="approve" className={buttonClass("primary", "min-h-10 px-3")}>Погодити</button>
    </form>
  );
}

// Explicit boundary: searchParams and the user session are request-time data.
export default function DashboardPage(props: PageProps<"/dashboard">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <DashboardPageContent {...props} />
    </Suspense>
  );
}
