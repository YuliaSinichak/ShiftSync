import { Suspense } from "react";
import { PageSkeleton } from "@/components/skeletons";
import type { Metadata } from "next";
import { addDays } from "date-fns";
import { ArrowRightLeft } from "lucide-react";
import { getSession } from "@/lib/session";
import { loadShifts, loadTeam } from "@/lib/data";
import { fmt, timeRange, toISO } from "@/lib/dates";
import { Empty, LabelCard, PageTitle, Person, Stamp, buttonClass } from "@/components/ui";
import { TimeOffForm } from "@/components/time-off-form";
import { cancelSwap, cancelTimeOff, claimSwap, decideSwap, decideTimeOff, offerSwap } from "@/app/actions/requests";
import type { Assignment, SwapRequest, TimeOff } from "@/lib/types";

export const metadata: Metadata = { title: "Запити" };

const OFF_STAMP: Record<TimeOff["status"], [string, "blue" | "green" | "red"]> = {
  pending: ["Чекає", "blue"],
  approved: ["Погоджено", "green"],
  rejected: ["Відхилено", "red"],
};
const SWAP_STAMP: Record<SwapRequest["status"], [string, "blue" | "green" | "red" | "pink" | "ink"]> = {
  open: ["Шукає заміну", "pink"],
  claimed: ["Чекає керівника", "blue"],
  approved: ["Погоджено", "green"],
  rejected: ["Відхилено", "red"],
  cancelled: ["Скасовано", "ink"],
};

function range(a: string, b: string) {
  return a === b ? fmt(a, "d MMMM") : `${fmt(a, "d MMM")} – ${fmt(b, "d MMM")}`;
}

async function RequestsPageContent() {
  const s = await getSession();
  const team = await loadTeam(s.supabase, s.workplace.id);
  const byId = new Map(team.map((p) => [p.id, p]));
  const today = toISO(new Date());
  const shifts = await loadShifts(s.supabase, s.workplace.id, toISO(addDays(new Date(), -14)), toISO(addDays(new Date(), 60)), team);
  const shiftById = new Map(shifts.map((x) => [x.id, x]));

  const [{ data: offData }, { data: swapData }] = await Promise.all([
    s.supabase.from("time_off").select("*").order("created_at", { ascending: false }).limit(50),
    s.supabase.from("swap_requests").select("*").order("created_at", { ascending: false }).limit(50),
  ]);
  const offs = (offData ?? []) as TimeOff[];
  const swaps = (swapData ?? []) as SwapRequest[];

  const swapRow = (w: SwapRequest, actions: React.ReactNode) => {
    const sh = shiftById.get(w.shift_id);
    const from = byId.get(w.from_employee);
    const to = w.claimed_by ? byId.get(w.claimed_by) : null;
    const [label, tone] = SWAP_STAMP[w.status];
    return (
      <li key={w.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="min-w-0">
          <p className="font-bold first-letter:uppercase">
            {sh ? `${fmt(sh.date, "EEEE, d MMM")} · ${timeRange(sh.start_time, sh.end_time)}` : "Зміна"}
          </p>
          <p className="text-[14px] text-ink-soft">
            {from?.full_name ?? "—"}
            {to ? ` → ${to.full_name}` : ""}
            {w.note ? ` · «${w.note}»` : ""}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Stamp tone={tone}>{label}</Stamp>
          {actions}
        </div>
      </li>
    );
  };

  if (s.isEmployer) {
    const pendingOff = offs.filter((o) => o.status === "pending");
    const claimed = swaps.filter((w) => w.status === "claimed");
    const history = [...offs.filter((o) => o.status !== "pending")].slice(0, 15);
    return (
      <div className="space-y-5">
        <PageTitle title="Запити" sub="Вихідні та обміни змінами від команди" />
        <div className="grid gap-5 lg:grid-cols-2">
          <LabelCard title={`Вихідні · ${pendingOff.length}`} tone={pendingOff.length ? "pink" : "ink"}>
            {pendingOff.length ? (
              <ul className="divide-y-2 divide-line">
                {pendingOff.map((o) => {
                  const p = byId.get(o.employee_id);
                  const clash = shifts.filter((x) => x.date >= o.start_date && x.date <= o.end_date && x.people.some((pp) => pp.id === o.employee_id));
                  return (
                    <li key={o.id} className="space-y-3 p-4">
                      <Person name={p?.full_name ?? "—"} color={p?.color ?? "#999"} sub={`${range(o.start_date, o.end_date)}${o.reason ? " · " + o.reason : ""}`} />
                      {clash.length > 0 && <p className="text-[13px] font-semibold text-pink-deep">Уже стоїть на змінах: {clash.length}. Після погодження перепризначте їх.</p>}
                      <Decide action={decideTimeOff} id={o.id} />
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="p-4 text-[15px] text-ink-soft">Нових запитів немає.</p>
            )}
          </LabelCard>
          <LabelCard title={`Обміни · ${claimed.length}`} tone={claimed.length ? "pink" : "ink"}>
            {claimed.length ? (
              <ul className="divide-y-2 divide-line">{claimed.map((w) => swapRow(w, <Decide action={decideSwap} id={w.id} />))}</ul>
            ) : (
              <p className="p-4 text-[15px] text-ink-soft">Ніхто не чекає на погодження обміну.</p>
            )}
          </LabelCard>
        </div>
        <LabelCard title="Історія">
          {history.length + swaps.filter((w) => w.status !== "claimed").length === 0 ? (
            <p className="p-4 text-[15px] text-ink-soft">Поки порожньо.</p>
          ) : (
            <ul className="divide-y-2 divide-line">
              {swaps.filter((w) => w.status !== "claimed").slice(0, 10).map((w) => swapRow(w, null))}
              {history.map((o) => {
                const p = byId.get(o.employee_id);
                const [label, tone] = OFF_STAMP[o.status];
                return (
                  <li key={o.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                    <Person name={p?.full_name ?? "—"} color={p?.color ?? "#999"} sub={`Вихідні: ${range(o.start_date, o.end_date)}`} />
                    <Stamp tone={tone}>{label}</Stamp>
                  </li>
                );
              })}
            </ul>
          )}
        </LabelCard>
      </div>
    );
  }

  // Employee
  const { data: myAsgData } = await s.supabase.from("assignments").select("*").eq("employee_id", s.userId);
  const myAsg = ((myAsgData ?? []) as Assignment[])
    .map((a) => ({ a, sh: shiftById.get(a.shift_id) }))
    .filter((x) => x.sh && x.sh.date >= today)
    .sort((x, y) => (x.sh!.date + x.sh!.start_time).localeCompare(y.sh!.date + y.sh!.start_time));
  const active = new Set(swaps.filter((w) => w.status === "open" || w.status === "claimed").map((w) => w.assignment_id));
  const openFromOthers = swaps.filter((w) => w.status === "open" && w.from_employee !== s.userId);
  const mineSwaps = swaps.filter((w) => w.from_employee === s.userId || w.claimed_by === s.userId);
  const myOffs = offs.filter((o) => o.employee_id === s.userId);

  return (
    <div className="space-y-5">
      <PageTitle title="Запити" sub="Віддати чи взяти зміну, попросити вихідні" />

      {openFromOthers.length > 0 && (
        <LabelCard title="Можна взяти" tone="pink">
          <ul className="divide-y-2 divide-line">
            {openFromOthers.map((w) =>
              swapRow(
                w,
                <form action={claimSwap}>
                  <input type="hidden" name="id" value={w.id} />
                  <button className={buttonClass("pink", "min-h-10")}>Беру</button>
                </form>,
              ),
            )}
          </ul>
        </LabelCard>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        <LabelCard title="Мої найближчі зміни">
          {myAsg.length ? (
            <ul className="divide-y-2 divide-line">
              {myAsg.slice(0, 8).map(({ a, sh }) => (
                <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div>
                    <p className="font-bold first-letter:uppercase">{fmt(sh!.date, "EEEE, d MMM")}</p>
                    <p className="text-[14px] text-ink-soft">{timeRange(sh!.start_time, sh!.end_time)}{sh!.position ? ` · ${sh!.position}` : ""}</p>
                  </div>
                  {active.has(a.id) ? (
                    <Stamp tone="pink">Шукаємо заміну</Stamp>
                  ) : (
                    <form action={offerSwap} className="flex items-center gap-2">
                      <input type="hidden" name="assignment_id" value={a.id} />
                      <input name="note" maxLength={200} placeholder="Коментар" aria-label="Коментар до обміну" className="hidden min-h-10 w-36 rounded-lg border-2 border-line px-2 text-[14px] sm:block" />
                      <button className={buttonClass("secondary", "min-h-10")}>
                        <ArrowRightLeft aria-hidden className="size-4" /> Віддати
                      </button>
                    </form>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <div className="p-4">
              <Empty title="Опублікованих змін попереду немає" />
            </div>
          )}
        </LabelCard>

        <LabelCard title="Попросити вихідні">
          <TimeOffForm today={today} />
        </LabelCard>
      </div>

      <LabelCard title="Мої запити">
        {mineSwaps.length + myOffs.length === 0 ? (
          <p className="p-4 text-[15px] text-ink-soft">Ви ще нічого не просили.</p>
        ) : (
          <ul className="divide-y-2 divide-line">
            {mineSwaps.map((w) =>
              swapRow(
                w,
                w.from_employee === s.userId && (w.status === "open" || w.status === "claimed") ? (
                  <form action={cancelSwap}>
                    <input type="hidden" name="id" value={w.id} />
                    <button className="text-[14px] font-semibold text-ink-soft underline">Скасувати</button>
                  </form>
                ) : null,
              ),
            )}
            {myOffs.map((o) => {
              const [label, tone] = OFF_STAMP[o.status];
              return (
                <li key={o.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div>
                    <p className="font-bold">Вихідні: {range(o.start_date, o.end_date)}</p>
                    {o.reason && <p className="text-[14px] text-ink-soft">{o.reason}</p>}
                  </div>
                  <div className="flex items-center gap-3">
                    <Stamp tone={tone}>{label}</Stamp>
                    {o.status === "pending" && (
                      <form action={cancelTimeOff}>
                        <input type="hidden" name="id" value={o.id} />
                        <button className="text-[14px] font-semibold text-ink-soft underline">Скасувати</button>
                      </form>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </LabelCard>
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

// Explicit boundary: the user session and database reads are request-time data.
export default function RequestsPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <RequestsPageContent />
    </Suspense>
  );
}
