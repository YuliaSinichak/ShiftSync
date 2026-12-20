"use client";

import { useActionState, useEffect, useMemo, useRef, useState } from "react";
import { CalendarPlus, Copy, Plus, Printer, Send, Sparkles, Trash2, X } from "lucide-react";
import {
  copyPreviousWeek,
  createShifts,
  deleteShift,
  generateSchedule,
  publishWeek,
  updateShift,
  type GenerateState,
} from "@/app/actions/schedule";
import { fmt, formatHours, timeRange, WEEKDAY_SHORT } from "@/lib/dates";
import { shiftHours, toMinutes } from "@/lib/scheduler";
import type { Availability, Profile, ShiftWithPeople } from "@/lib/types";
import { Field, Notice, buttonClass, cn, inputClass } from "./ui";
import { FormMessage, SubmitButton } from "./form-bits";

export function PrintButton() {
  return (
    <button type="button" onClick={() => window.print()} className={buttonClass("ghost", "hidden sm:inline-flex")} aria-label="Друкувати графік">
      <Printer aria-hidden className="size-4.5" />
    </button>
  );
}

type Props = {
  week: string;
  days: string[];
  shifts: ShiftWithPeople[];
  team: Profile[];
  availability: Availability[];
  isEmployer: boolean;
  userId: string;
  initialDay: string;
  today: string;
};

export function ScheduleBoard({ week, days, shifts, team, availability, isEmployer, userId, initialDay, today: todayIso }: Props) {
  const [day, setDay] = useState(initialDay);
  const [onlyMine, setOnlyMine] = useState(false);
  const [editing, setEditing] = useState<ShiftWithPeople | null>(null);
  const [adding, setAdding] = useState(false);

  const visible = onlyMine ? shifts.filter((s) => s.people.some((p) => p.id === userId)) : shifts;
  const hoursByPerson = useMemo(() => {
    const m = new Map<string, number>();
    for (const s of shifts) for (const p of s.people) m.set(p.id, (m.get(p.id) ?? 0) + shiftHours(s.start_time, s.end_time));
    return m;
  }, [shifts]);

  return (
    <div className="space-y-4">
      {isEmployer ? (
        <EmployerToolbar week={week} hasShifts={shifts.length > 0} onAdd={() => setAdding((v) => !v)} adding={adding} />
      ) : (
        <label className="inline-flex min-h-11 cursor-pointer items-center gap-2.5 rounded-xl border-2 border-line bg-stock px-3 text-[15px] font-semibold print:hidden">
          <input type="checkbox" checked={onlyMine} onChange={(e) => setOnlyMine(e.target.checked)} className="size-4.5 accent-pink" />
          Лише мої зміни
        </label>
      )}

      {isEmployer && adding && <AddShiftPanel days={days} defaultDay={day} onDone={() => setAdding(false)} />}

      {/* Mobile day picker */}
      <div role="tablist" aria-label="День тижня" className="grid grid-cols-7 gap-1 lg:hidden print:hidden">
        {days.map((d, i) => {
          const n = visible.filter((s) => s.date === d).length;
          const gap = visible.some((s) => s.date === d && s.people.length < s.required_staff);
          return (
            <button
              key={d}
              role="tab"
              aria-selected={d === day}
              onClick={() => setDay(d)}
              className={cn(
                "flex min-h-16 flex-col items-center justify-center rounded-xl border-2 text-center transition-colors",
                d === day ? "border-pink bg-pink-wash" : "border-line bg-stock",
              )}
            >
              <span className="text-[11px] font-extrabold">{WEEKDAY_SHORT[i]}</span>
              <span className="text-[17px] font-bold">{fmt(d, "d")}</span>
              <span aria-hidden className="mt-0.5 flex h-1.5 gap-0.5">
                {Array.from({ length: Math.min(n, 3) }, (_, k) => (
                  <span key={k} className={cn("size-1.5 rounded-full", gap && k === 0 ? "bg-pink" : "bg-blue")} />
                ))}
              </span>
            </button>
          );
        })}
      </div>

      <div className="grid gap-3 lg:grid-cols-7 lg:gap-2.5 print:grid-cols-7">
        {days.map((d, i) => {
          const list = visible.filter((s) => s.date === d);
          const today = d === todayIso;
          return (
            <section
              key={d}
              aria-label={fmt(d, "EEEE, d MMMM")}
              className={cn("min-w-0 lg:block print:block", d === day ? "block" : "hidden")}
            >
              <header className={cn("mb-2 hidden items-baseline justify-between border-b-2 pb-1.5 lg:flex print:flex", today ? "border-pink" : "border-ink")}>
                <span className="text-[12px] font-extrabold">{WEEKDAY_SHORT[i]}</span>
                <span className={cn("text-[20px] font-extrabold", today && "text-pink-deep")}>{fmt(d, "d")}</span>
              </header>
              <h2 className="mb-2 text-[17px] font-extrabold first-letter:uppercase lg:hidden print:hidden">{fmt(d, "EEEE, d MMMM")}</h2>
              <div className="space-y-2">
                {list.map((s) => (
                  <ShiftCard
                    key={s.id}
                    shift={s}
                    mine={s.people.some((p) => p.id === userId)}
                    isEmployer={isEmployer}
                    onOpen={isEmployer ? () => setEditing(s) : undefined}
                  />
                ))}
                {list.length === 0 && (
                  <p className="rounded-xl border-2 border-dashed border-line px-3 py-4 text-center text-[13px] text-ink-soft">
                    {isEmployer ? "Немає змін" : onlyMine ? "Вихідний" : "Змін немає"}
                  </p>
                )}
                {isEmployer && (
                  <button
                    type="button"
                    onClick={() => {
                      setDay(d);
                      setAdding(true);
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                    className="flex min-h-10 w-full items-center justify-center gap-1.5 rounded-xl text-[13px] font-semibold text-ink-soft hover:bg-ink/5 print:hidden"
                  >
                    <Plus aria-hidden className="size-4" /> Зміна
                  </button>
                )}
              </div>
            </section>
          );
        })}
      </div>

      {isEmployer && team.length > 0 && (
        <section aria-label="Години команди" className="label-card p-4 print:hidden">
          <h2 className="label-head mb-3">Години за тиждень</h2>
          <ul className="grid gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
            {team.map((p) => {
              const h = hoursByPerson.get(p.id) ?? 0;
              const pct = Math.min(100, (h / p.max_hours_week) * 100);
              return (
                <li key={p.id}>
                  <div className="flex items-center justify-between text-[14px]">
                    <span className="flex items-center gap-2 font-semibold">
                      <span aria-hidden className="size-3 rounded-[3px]" style={{ background: p.color }} />
                      {p.full_name}
                    </span>
                    <span className={cn("font-semibold", h > p.max_hours_week ? "text-red-deep" : "text-ink-soft")}>
                      {formatHours(h)} / {p.max_hours_week}
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 rounded-full bg-line">
                    <div className="ink h-full rounded-full" style={{ width: `${pct}%`, background: p.color }} />
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {editing && (
        <ShiftEditor
          key={editing.id}
          shift={editing}
          team={team}
          availability={availability}
          hoursByPerson={hoursByPerson}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}

function ShiftCard({ shift, mine, isEmployer, onOpen }: { shift: ShiftWithPeople; mine: boolean; isEmployer: boolean; onOpen?: () => void }) {
  const missing = Math.max(0, shift.required_staff - shift.people.length);
  const body = (
    <>
      {isEmployer && shift.status === "draft" && <span className="block text-[10px] font-extrabold tracking-wide text-blue uppercase">чернетка</span>}
      <span className="block text-[16px] leading-tight font-extrabold">{timeRange(shift.start_time, shift.end_time)}</span>
      {shift.position && <span className="mt-0.5 block text-[13px] font-semibold text-ink-soft">{shift.position}</span>}
      <span className="mt-2 flex flex-wrap gap-1">
        {shift.people.map((p) => (
          <span key={p.id} className="inline-flex max-w-full items-center gap-1 rounded-full bg-ground py-0.5 pr-2 pl-1 text-[12px] font-semibold">
            <span aria-hidden className="size-3 shrink-0 rounded-full" style={{ background: p.color }} />
            <span className="truncate">{p.full_name.split(" ")[0]}</span>
          </span>
        ))}
        {missing > 0 && (
          <span className="inline-flex items-center rounded-full border-2 border-dashed border-pink px-2 text-[12px] font-bold text-pink-deep">
            +{missing} потрібно
          </span>
        )}
      </span>
      {shift.note && <span className="mt-1.5 block text-[12px] text-ink-soft">{shift.note}</span>}
    </>
  );
  const cls = cn(
    "block w-full rounded-xl border-2 bg-stock p-2.5 text-left transition-[border-color,transform] duration-150",
    mine ? "border-pink" : missing ? "border-pink/50 border-dashed" : "border-ink",
    shift.status === "draft" && !missing && "border-blue/60",
    onOpen && "hover:-translate-y-px hover:border-ink active:translate-y-0",
  );
  return onOpen ? (
    <button type="button" onClick={onOpen} className={cls} aria-label={`Редагувати зміну ${timeRange(shift.start_time, shift.end_time)}`}>
      {body}
    </button>
  ) : (
    <div className={cls}>{body}</div>
  );
}

function EmployerToolbar({ week, hasShifts, onAdd, adding }: { week: string; hasShifts: boolean; onAdd: () => void; adding: boolean }) {
  const [gen, genAction] = useActionState<GenerateState, FormData>(generateSchedule, null);
  const [copy, copyAction] = useActionState(copyPreviousWeek, null);
  const [pub, pubAction] = useActionState(publishWeek, null);
  return (
    <div className="space-y-3 print:hidden">
      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap [&>*]:min-w-0 [&_button]:w-full sm:[&_button]:w-auto">
        <button type="button" onClick={onAdd} className={buttonClass(adding ? "secondary" : "primary")} aria-expanded={adding}>
          {adding ? <X aria-hidden className="size-4.5" /> : <Plus aria-hidden className="size-4.5" />} <span>{adding ? "Закрити" : <>Додати<span className="hidden sm:inline"> зміни</span></>}</span>
        </button>
        <form action={genAction}>
          <input type="hidden" name="week" value={week} />
          <SubmitButton variant="pink" pendingText="Складаю…" disabled={!hasShifts}>
            <Sparkles aria-hidden className="size-4.5" /> <span>Скласти<span className="hidden sm:inline"> автоматично</span></span>
          </SubmitButton>
        </form>
        <form action={pubAction}>
          <input type="hidden" name="week" value={week} />
          <SubmitButton variant="secondary" pendingText="Публікую…" disabled={!hasShifts}>
            <Send aria-hidden className="size-4.5" /> Опублікувати
          </SubmitButton>
        </form>
        <form action={copyAction}>
          <input type="hidden" name="week" value={week} />
          <SubmitButton variant="ghost" pendingText="Копіюю…">
            <Copy aria-hidden className="size-4.5" /> <span className="sm:hidden">Копія тижня</span><span className="hidden sm:inline">Як минулого тижня</span>
          </SubmitButton>
        </form>
      </div>
      <FormMessage state={copy} />
      <FormMessage state={pub} />
      {gen?.error && <Notice tone="error">{gen.error}</Notice>}
      {gen?.message && (
        <div className={cn("label-card animate-rise p-4", !!gen.uncovered?.length && "border-pink")} role="status">
          <p className="font-bold">{gen.message}</p>
          {gen.uncovered && gen.uncovered.length > 0 && (
            <ul className="mt-2 space-y-1.5 text-[14px]">
              {gen.uncovered.map((u) => (
                <li key={u.label} className="flex flex-wrap gap-x-2">
                  <span className="font-semibold first-letter:uppercase">{u.label}</span>
                  <span className="text-pink-deep">бракує {u.missing}</span>
                  <span className="text-ink-soft">({u.reasons})</span>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-2 text-[13px] text-ink-soft">Перевірте чернетку, за потреби поправте вручну і натисніть «Опублікувати».</p>
        </div>
      )}
    </div>
  );
}

const PRESETS = [
  { label: "Ранок", start: "08:00", end: "14:00" },
  { label: "День", start: "12:00", end: "18:00" },
  { label: "Вечір", start: "16:00", end: "22:00" },
];

function AddShiftPanel({ days, defaultDay, onDone }: { days: string[]; defaultDay: string; onDone: () => void }) {
  const [state, action] = useActionState(createShifts, null);
  const [start, setStart] = useState("08:00");
  const [end, setEnd] = useState("14:00");
  const [picked, setPicked] = useState<string[]>([defaultDay]);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) onDone();
  }, [state, onDone]);

  return (
    <form ref={formRef} action={action} className="label-card animate-rise space-y-4 p-4 print:hidden">
      <h2 className="label-head">Нові зміни</h2>
      <fieldset>
        <legend className="mb-2 text-[14px] font-semibold">Дні</legend>
        <div className="flex flex-wrap gap-1.5">
          {days.map((d, i) => {
            const on = picked.includes(d);
            return (
              <label key={d} className={cn("flex min-h-11 min-w-12 cursor-pointer flex-col items-center justify-center rounded-xl border-2 px-2 text-center", on ? "border-pink bg-pink-wash" : "border-line bg-stock")}>
                <input
                  type="checkbox"
                  name="dates"
                  value={d}
                  checked={on}
                  onChange={() => setPicked((p) => (on ? p.filter((x) => x !== d) : [...p, d]))}
                  className="sr-only"
                />
                <span className="text-[11px] font-extrabold">{WEEKDAY_SHORT[i]}</span>
                <span className="text-[14px] font-bold">{fmt(d, "d")}</span>
              </label>
            );
          })}
          <button type="button" onClick={() => setPicked(days.slice(0, 5))} className="min-h-11 rounded-xl px-3 text-[13px] font-semibold text-blue hover:bg-blue-wash">Будні</button>
          <button type="button" onClick={() => setPicked(days)} className="min-h-11 rounded-xl px-3 text-[13px] font-semibold text-blue hover:bg-blue-wash">Усі</button>
        </div>
      </fieldset>
      <div className="flex flex-wrap gap-1.5">
        {PRESETS.map((p) => (
          <button
            key={p.label}
            type="button"
            onClick={() => {
              setStart(p.start);
              setEnd(p.end);
            }}
            className={cn("min-h-10 rounded-full border-2 px-3 text-[13px] font-semibold", start === p.start && end === p.end ? "border-blue bg-blue-wash text-blue-deep" : "border-line")}
          >
            {p.label} {p.start}–{p.end}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Field label="Початок">
          <input type="time" name="start_time" value={start} onChange={(e) => setStart(e.target.value)} required className={inputClass} />
        </Field>
        <Field label="Кінець">
          <input type="time" name="end_time" value={end} onChange={(e) => setEnd(e.target.value)} required className={inputClass} />
        </Field>
        <Field label="Скільки людей">
          <input type="number" name="required_staff" min={1} max={20} defaultValue={1} required className={inputClass} />
        </Field>
        <Field label="Посада" hint="Необовʼязково">
          <input name="position" maxLength={40} className={inputClass} placeholder="Бариста" />
        </Field>
      </div>
      <Field label="Нотатка" hint="Наприклад: «прийом товару»">
        <input name="note" maxLength={200} className={inputClass} />
      </Field>
      <FormMessage state={state} />
      <SubmitButton pendingText="Додаю…" disabled={!picked.length}>
        <CalendarPlus aria-hidden className="size-4.5" /> Додати {picked.length > 1 ? `${picked.length} змін` : "зміну"}
      </SubmitButton>
    </form>
  );
}

function availabilityHint(list: Availability[], personId: string, shift: ShiftWithPeople) {
  const mine = list.filter((a) => a.employee_id === personId && a.date === shift.date);
  if (!mine.length) return { text: "не вказав(ла)", tone: "text-ink-soft" };
  const s = toMinutes(shift.start_time);
  let e = toMinutes(shift.end_time);
  if (e <= s) e = 24 * 60;
  const overlap = (a: Availability) => toMinutes(a.start_time) < e && toMinutes(a.end_time) > s;
  const coversIt = (a: Availability) => toMinutes(a.start_time) <= s && toMinutes(a.end_time) >= e;
  if (mine.some((a) => a.kind === "unavailable" && overlap(a))) return { text: "не може", tone: "text-red-deep" };
  if (mine.some((a) => a.kind === "preferred" && coversIt(a))) return { text: "хоче цю зміну", tone: "text-green-deep" };
  if (mine.some((a) => a.kind !== "unavailable" && coversIt(a))) return { text: "може", tone: "text-green-deep" };
  return { text: "частково", tone: "text-ink" };
}

function ShiftEditor({
  shift,
  team,
  availability,
  hoursByPerson,
  onClose,
}: {
  shift: ShiftWithPeople;
  team: Profile[];
  availability: Availability[];
  hoursByPerson: Map<string, number>;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [state, action] = useActionState(updateShift, null);
  const [people, setPeople] = useState(() => new Set(shift.people.map((p) => p.id)));
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  useEffect(() => {
    if (state?.ok) ref.current?.close();
  }, [state]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-labelledby="edit-title"
      className="m-0 mt-auto max-h-[92dvh] w-full max-w-none overflow-y-auto rounded-t-[20px] border-2 border-ink bg-stock p-0 text-ink backdrop:bg-ink/40 sm:m-auto sm:max-w-[560px] sm:rounded-[16px]"
    >
      <form action={action} className="space-y-4 p-5">
        <input type="hidden" name="id" value={shift.id} />
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="edit-title" className="text-[20px] font-extrabold first-letter:uppercase">{fmt(shift.date, "EEEE, d MMMM")}</h2>
            <p className="text-[14px] text-ink-soft">{shift.status === "published" ? "Опубліковано — люди отримають сповіщення про зміни." : "Чернетка"}</p>
          </div>
          <button type="button" onClick={() => ref.current?.close()} aria-label="Закрити" className="grid size-11 place-items-center rounded-full hover:bg-ink/5">
            <X aria-hidden className="size-5" />
          </button>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Початок">
            <input type="time" name="start_time" defaultValue={shift.start_time.slice(0, 5)} required className={inputClass} />
          </Field>
          <Field label="Кінець">
            <input type="time" name="end_time" defaultValue={shift.end_time.slice(0, 5)} required className={inputClass} />
          </Field>
          <Field label="Скільки людей">
            <input type="number" name="required_staff" min={1} max={20} defaultValue={shift.required_staff} className={inputClass} />
          </Field>
          <Field label="Посада">
            <input name="position" maxLength={40} defaultValue={shift.position ?? ""} className={inputClass} />
          </Field>
        </div>
        <Field label="Нотатка">
          <input name="note" maxLength={200} defaultValue={shift.note ?? ""} className={inputClass} />
        </Field>
        <fieldset>
          <legend className="mb-2 flex w-full justify-between text-[14px] font-semibold">
            <span>Хто працює</span>
            <span className={people.size < shift.required_staff ? "text-pink-deep" : "text-green-deep"}>
              {people.size} з {shift.required_staff}
            </span>
          </legend>
          {team.length === 0 && <p className="text-[14px] text-ink-soft">У команді ще немає працівників.</p>}
          <ul className="divide-y-2 divide-line rounded-xl border-2 border-line">
            {team.map((p) => {
              const hint = availabilityHint(availability, p.id, shift);
              const on = people.has(p.id);
              return (
                <li key={p.id}>
                  <label className="flex min-h-13 cursor-pointer items-center gap-3 px-3 py-2">
                    <input
                      type="checkbox"
                      name="people"
                      value={p.id}
                      checked={on}
                      onChange={() =>
                        setPeople((prev) => {
                          const n = new Set(prev);
                          if (on) n.delete(p.id);
                          else n.add(p.id);
                          return n;
                        })
                      }
                      className="size-5 accent-pink"
                    />
                    <span aria-hidden className="size-4 shrink-0 rounded-[4px]" style={{ background: p.color }} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{p.full_name}</span>
                      <span className="text-[12px] text-ink-soft">
                        {p.position ?? "без посади"} · {formatHours(hoursByPerson.get(p.id) ?? 0)} / {p.max_hours_week}
                      </span>
                    </span>
                    <span className={cn("text-[12px] font-semibold", hint.tone)}>{hint.text}</span>
                  </label>
                </li>
              );
            })}
          </ul>
        </fieldset>
        <FormMessage state={state} />
        <div className="flex flex-wrap justify-between gap-2">
          <button
            type="submit"
            formAction={async (fd) => {
              if (!confirm("Видалити цю зміну?")) return;
              await deleteShift(fd);
              ref.current?.close();
            }}
            formNoValidate
            className={buttonClass("danger")}
          >
            <Trash2 aria-hidden className="size-4.5" /> Видалити
          </button>
          <SubmitButton>Зберегти</SubmitButton>
        </div>
      </form>
    </dialog>
  );
}

