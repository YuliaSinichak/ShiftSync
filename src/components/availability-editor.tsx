"use client";

import { useActionState, useMemo, useState } from "react";
import { addDays, format, parseISO } from "date-fns";
import { Copy, Plus, Star, Trash2, X } from "lucide-react";
import { saveWeekAvailability } from "@/app/actions/availability";
import { fmt, WEEKDAY_SHORT } from "@/lib/dates";
import { toMinutes } from "@/lib/scheduler";
import type { AvailabilityKind } from "@/lib/types";
import { buttonClass, cn, inputClass } from "./ui";
import { FormMessage, SubmitButton } from "./form-bits";

export type Entry = { date: string; start: string; end: string; kind: AvailabilityKind };

const PRESETS = [
  { label: "Ранок", start: "08:00", end: "14:00" },
  { label: "День", start: "12:00", end: "18:00" },
  { label: "Вечір", start: "16:00", end: "22:00" },
  { label: "Увесь день", start: "07:00", end: "23:00" },
];

const KIND_STYLE: Record<AvailabilityKind, { bar: string; chip: string; label: string }> = {
  available: { bar: "bg-green", chip: "border-green bg-green-wash text-green-deep", label: "можу" },
  preferred: { bar: "bg-yellow", chip: "border-ink bg-yellow text-ink", label: "дуже хочу" },
  unavailable: { bar: "bg-red", chip: "border-red bg-red-wash text-red-deep", label: "не можу" },
};

const BAR_FROM = 6 * 60;
const BAR_SPAN = 18 * 60;

export function AvailabilityEditor({ week, days, initial, previous }: { week: string; days: string[]; initial: Entry[]; previous: Entry[] }) {
  const [entries, setEntries] = useState<Entry[]>(initial);
  const [custom, setCustom] = useState<string | null>(null);
  const [cs, setCs] = useState("09:00");
  const [ce, setCe] = useState("17:00");
  const [state, action] = useActionState(saveWeekAvailability, null);
  const dirty = useMemo(() => JSON.stringify(entries) !== JSON.stringify(initial), [entries, initial]);
  const totalHours = entries
    .filter((e) => e.kind !== "unavailable")
    .reduce((n, e) => n + Math.max(0, toMinutes(e.end) - toMinutes(e.start)) / 60, 0);

  const toggle = (date: string, start: string, end: string, kind: AvailabilityKind = "available") =>
    setEntries((list) => {
      const exists = list.find((e) => e.date === date && e.start === start && e.end === end);
      if (exists) return list.filter((e) => e !== exists);
      const cleaned = kind === "unavailable" ? list.filter((e) => e.date !== date) : list.filter((e) => !(e.date === date && e.kind === "unavailable"));
      return [...cleaned, { date, start, end, kind }].sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
    });

  const update = (target: Entry, patch: Partial<Entry> | null) =>
    setEntries((list) => (patch ? list.map((e) => (e === target ? { ...e, ...patch } : e)) : list.filter((e) => e !== target)));

  const copyPrevious = () =>
    setEntries(previous.map((e) => ({ ...e, date: format(addDays(parseISO(e.date), 7), "yyyy-MM-dd") })));

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="week" value={week} />
      <input type="hidden" name="entries" value={JSON.stringify(entries)} />

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={copyPrevious} disabled={!previous.length} className={buttonClass("secondary")}>
          <Copy aria-hidden className="size-4.5" /> Як минулого тижня
        </button>
        <button type="button" onClick={() => setEntries(days.slice(0, 5).map((date) => ({ date, start: "08:00", end: "18:00", kind: "available" as const })))} className={buttonClass("ghost")}>
          Будні 08–18
        </button>
        <button type="button" onClick={() => setEntries([])} disabled={!entries.length} className={buttonClass("ghost")}>
          <Trash2 aria-hidden className="size-4.5" /> Очистити
        </button>
        <span className="ml-auto text-[14px] font-semibold text-ink-soft">Разом ~{Math.round(totalHours)} год доступності</span>
      </div>

      <ul className="space-y-2.5">
        {days.map((date, i) => {
          const mine = entries.filter((e) => e.date === date);
          const blocked = mine.some((e) => e.kind === "unavailable");
          return (
            <li key={date} className={cn("label-card p-3 sm:p-4", blocked && "border-red")}>
              <div className="grid gap-3 sm:grid-cols-[120px_1fr]">
                <div className="flex items-baseline gap-2 sm:block">
                  <p className="text-[12px] font-extrabold">{WEEKDAY_SHORT[i]}</p>
                  <p className="text-[20px] leading-tight font-extrabold">{fmt(date, "d MMM")}</p>
                </div>
                <div className="min-w-0 space-y-2.5">
                  {/* time-of-day bar 06:00–24:00 */}
                  <div className="relative h-3 overflow-hidden rounded-full bg-ground" aria-hidden>
                    {mine.map((e, k) => {
                      const s = Math.max(0, toMinutes(e.start) - BAR_FROM);
                      const en = Math.min(BAR_SPAN, Math.max(s + 15, toMinutes(e.end) - BAR_FROM));
                      return (
                        <span
                          key={k}
                          className={cn("ink absolute inset-y-0 rounded-full opacity-90", KIND_STYLE[e.kind].bar)}
                          style={{ left: `${(s / BAR_SPAN) * 100}%`, width: `${((en - s) / BAR_SPAN) * 100}%` }}
                        />
                      );
                    })}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {PRESETS.map((p) => {
                      const on = mine.some((e) => e.start === p.start && e.end === p.end && e.kind !== "unavailable");
                      return (
                        <button
                          key={p.label}
                          type="button"
                          aria-pressed={on}
                          onClick={() => toggle(date, p.start, p.end)}
                          className={cn(
                            "min-h-11 rounded-full border-2 px-3 text-[14px] font-semibold transition-colors",
                            on ? "border-green bg-green text-white" : "border-line bg-stock hover:border-ink-soft",
                          )}
                        >
                          {p.label}
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      aria-pressed={blocked}
                      onClick={() => toggle(date, "00:00", "23:59", "unavailable")}
                      className={cn("min-h-11 rounded-full border-2 px-3 text-[14px] font-semibold", blocked ? "border-red bg-red text-white" : "border-line bg-stock hover:border-red")}
                    >
                      Не можу
                    </button>
                    <button
                      type="button"
                      onClick={() => setCustom(custom === date ? null : date)}
                      aria-expanded={custom === date}
                      className="inline-flex min-h-11 items-center gap-1 rounded-full px-3 text-[14px] font-semibold text-blue hover:bg-blue-wash"
                    >
                      <Plus aria-hidden className="size-4" /> Свій час
                    </button>
                  </div>
                  {custom === date && (
                    <div className="flex flex-wrap items-end gap-2 rounded-xl bg-ground p-2.5">
                      <label className="text-[13px] font-semibold">
                        З
                        <input type="time" value={cs} onChange={(e) => setCs(e.target.value)} className={cn(inputClass, "mt-1 w-32")} />
                      </label>
                      <label className="text-[13px] font-semibold">
                        До
                        <input type="time" value={ce} onChange={(e) => setCe(e.target.value)} className={cn(inputClass, "mt-1 w-32")} />
                      </label>
                      <button
                        type="button"
                        disabled={!cs || !ce || cs === ce}
                        onClick={() => {
                          toggle(date, cs, ce);
                          setCustom(null);
                        }}
                        className={buttonClass("primary")}
                      >
                        Додати
                      </button>
                    </div>
                  )}
                  {mine.length > 0 && (
                    <ul className="flex flex-wrap gap-1.5">
                      {mine.map((e, k) => (
                        <li key={k} className={cn("inline-flex min-h-9 items-center gap-1 rounded-full border-2 pl-3 text-[13px] font-bold", KIND_STYLE[e.kind].chip)}>
                          {e.kind === "unavailable" ? "Цілий день — не можу" : `${e.start}–${e.end} · ${KIND_STYLE[e.kind].label}`}
                          {e.kind !== "unavailable" && (
                            <button
                              type="button"
                              onClick={() => update(e, { kind: e.kind === "preferred" ? "available" : "preferred" })}
                              aria-label={e.kind === "preferred" ? "Зняти позначку «дуже хочу»" : "Позначити «дуже хочу»"}
                              className="grid size-8 place-items-center rounded-full hover:bg-ink/10"
                            >
                              <Star aria-hidden className={cn("size-4", e.kind === "preferred" && "fill-current")} />
                            </button>
                          )}
                          <button type="button" onClick={() => update(e, null)} aria-label="Прибрати" className="mr-0.5 grid size-8 place-items-center rounded-full hover:bg-ink/10">
                            <X aria-hidden className="size-4" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ul>

      <div className="sticky bottom-20 z-20 lg:bottom-4">
        <div className="label-card flex flex-wrap items-center justify-between gap-3 p-3 shadow-[0_8px_24px_rgba(22,33,58,0.14)]">
          <span className="text-[14px] font-semibold">{dirty ? "Є незбережені зміни" : "Усе збережено"}</span>
          <SubmitButton variant="pink" pendingText="Зберігаю…" disabled={!dirty}>
            Зберегти тиждень
          </SubmitButton>
        </div>
        <div className="mt-2">
          <FormMessage state={state} />
        </div>
      </div>
    </form>
  );
}
