import Link from "next/link";
import { toMinutes } from "@/lib/scheduler";
import { fmt, toISO, WEEKDAY_SHORT } from "@/lib/dates";
import type { ShiftWithPeople } from "@/lib/types";
import { cn } from "./ui";

/**
 * The signature: each person prints as a block of their own ink, positioned by
 * time of day. Inks multiply where people share a shift; unfilled need shows as
 * a pink dashed outline.
 */
export function WeekInk({
  days,
  shifts,
  focusId,
  showGaps = true,
  extraGaps = [],
  hrefFor,
  dayStart = 6,
  dayEnd = 24,
}: {
  days: Date[];
  shifts: ShiftWithPeople[];
  /** When set, only this person's shifts print (with teammates overprinted). */
  focusId?: string;
  showGaps?: boolean;
  /** Additional pink outlines (e.g. open swap offers). */
  extraGaps?: { date: string; start: string; end: string }[];
  hrefFor?: (date: string) => string;
  dayStart?: number;
  dayEnd?: number;
}) {
  const today = toISO(new Date());
  const span = (dayEnd - dayStart) * 60;
  const pos = (start: string, end: string) => {
    const s = Math.max(0, toMinutes(start) - dayStart * 60);
    let e = toMinutes(end) - dayStart * 60;
    if (e <= s) e = span;
    e = Math.min(span, e);
    return { top: `${(s / span) * 100}%`, height: `${Math.max(4, ((e - s) / span) * 100)}%` };
  };

  return (
    <div className="grid grid-cols-7 gap-1.5 sm:gap-2" role="list">
      {days.map((d, i) => {
        const iso = toISO(d);
        const dayShifts = shifts.filter((s) => s.date === iso && (!focusId || s.people.some((p) => p.id === focusId)));
        const gaps = showGaps ? shifts.filter((s) => s.date === iso && s.people.length < s.required_staff) : [];
        const label = `${fmt(d, "EEEE, d MMMM")}: ${dayShifts.length ? dayShifts.length + " змін" : "вихідний"}`;
        const Cell = hrefFor ? Link : "div";
        return (
          <Cell
            key={iso}
            role="listitem"
            aria-label={label}
            href={hrefFor ? hrefFor(iso) : (undefined as never)}
            className={cn(
              "flex flex-col rounded-[10px] border-[1.5px] bg-stock px-1 pt-1.5 pb-1 text-center transition-colors",
              iso === today ? "border-[2.5px] border-pink" : "border-line",
              hrefFor && "hover:border-ink",
            )}
          >
            <span className="text-[11px] font-extrabold">{WEEKDAY_SHORT[i]}</span>
            <span className="text-[15px] font-semibold">{fmt(d, "d")}</span>
            <span className="relative mt-1 block h-[104px] sm:h-[128px]">
              {dayShifts.flatMap((s) => {
                const p = pos(s.start_time, s.end_time);
                const people = focusId
                  ? [...s.people.filter((x) => x.id === focusId), ...s.people.filter((x) => x.id !== focusId)]
                  : s.people;
                // Side by side with a partial overlap: each person's own ink stays
                // readable, and the overprint stripe shows they work together.
                const shown = people.slice(0, 3);
                const n = shown.length;
                const width = n === 1 ? 92 : Math.min(92, (92 / n) * 1.4);
                return shown.map((person, k) => (
                  <span
                    key={s.id + person.id}
                    aria-hidden
                    className="ink absolute rounded-[6px] opacity-90"
                    style={{
                      top: p.top,
                      height: p.height,
                      left: `${4 + (n === 1 ? 0 : (k * (92 - width)) / (n - 1))}%`,
                      width: `${width}%`,
                      background: person.color,
                    }}
                  />
                ));
              })}
              {[...gaps.map((g) => ({ date: g.date, start: g.start_time, end: g.end_time, id: g.id })), ...extraGaps.filter((g) => g.date === iso).map((g, k) => ({ ...g, id: "x" + k }))].map((g) => (
                <span
                  key={g.id}
                  aria-hidden
                  className="absolute inset-x-[4%] rounded-[6px] border-2 border-dashed border-pink"
                  style={pos(g.start, g.end)}
                />
              ))}
            </span>
          </Cell>
        );
      })}
    </div>
  );
}

export function InkLegend({ items, gapLabel }: { items: { name: string; color: string }[]; gapLabel?: string }) {
  return (
    <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-[13px] font-semibold">
      {items.map((i) => (
        <li key={i.name} className="flex items-center gap-1.5">
          <span aria-hidden className="size-3.5 rounded-[4px]" style={{ background: i.color }} />
          {i.name}
        </li>
      ))}
      {gapLabel && (
        <li className="flex items-center gap-1.5">
          <span aria-hidden className="size-3.5 rounded-[4px] border-2 border-dashed border-pink" />
          {gapLabel}
        </li>
      )}
    </ul>
  );
}
