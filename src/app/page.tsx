import Link from "next/link";
import { ArrowRightLeft, BellRing, CalendarDays, Clock, Send, Sparkles } from "lucide-react";
import { buttonClass } from "@/components/ui";

// Synthetic demo week for the hero (labelled as an example on the page).
const DEMO = [
  { d: "ПН", n: 21, inks: [{ c: "#FFE800", t: 18, h: 34 }, { c: "#0078BF", t: 52, h: 34 }] },
  { d: "ВТ", n: 22, inks: [{ c: "#0078BF", t: 14, h: 38 }, { c: "#FF48B0", t: 24, h: 38 }] },
  { d: "СР", n: 23, gap: { t: 46, h: 36 }, inks: [{ c: "#00A95C", t: 12, h: 32 }] },
  { d: "ЧТ", n: 24, inks: [{ c: "#0078BF", t: 16, h: 36 }, { c: "#00A95C", t: 30, h: 44 }] },
  { d: "ПТ", n: 25, inks: [{ c: "#FF48B0", t: 44, h: 42 }, { c: "#FFE800", t: 54, h: 36 }] },
  { d: "СБ", n: 26, inks: [{ c: "#FFE800", t: 18, h: 34 }, { c: "#FF48B0", t: 30, h: 36 }] },
  { d: "НД", n: 27, inks: [{ c: "#00A95C", t: 22, h: 40 }] },
];

const FEATURES = [
  { Icon: Clock, title: "Доступність за хвилину", text: "Працівник торкається «Ранок», «Вечір» чи «Не можу» на телефоні. Або пише боту в Telegram." },
  { Icon: Sparkles, title: "Графік складається сам", text: "Враховує, скільки людей треба, ліміт годин, відпочинок між змінами і розподіляє години чесно." },
  { Icon: CalendarDays, title: "Видно, де дірка", text: "Непокрита зміна — рожевий пунктир із причиною: хтось у відпустці, хтось вичерпав години." },
  { Icon: ArrowRightLeft, title: "Обміни без хаосу", text: "Віддай зміну — колега натискає «Беру», керівник погоджує. Графік оновлюється сам." },
  { Icon: BellRing, title: "Сповіщення і нагадування", text: "Опублікований графік приходить у застосунок і в Telegram, нагадування — напередодні зміни." },
  { Icon: Send, title: "Працює з n8n", text: "Вебхук публікації, стрічка нагадувань і прийом доступності від бота — для ваших автоматизацій." },
];

export default function Landing() {
  return (
    <div className="min-h-dvh">
      <section className="bg-blue text-white">
        <div className="mx-auto max-w-[1200px] px-5 pt-6 pb-14 lg:pb-20">
          <nav className="flex items-center justify-between">
            <span className="text-[19px] font-extrabold">ShiftSync</span>
            <div className="flex gap-2">
              <Link href="/login" className="inline-flex min-h-11 items-center rounded-xl px-4 font-semibold hover:bg-white/12">Увійти</Link>
              <Link href="/signup" className="inline-flex min-h-11 items-center rounded-xl bg-white px-4 font-semibold text-blue hover:bg-blue-wash">Спробувати</Link>
            </div>
          </nav>
          <div className="mt-12 grid items-center gap-12 lg:mt-16 lg:grid-cols-[1.05fr_1fr]">
            <div>
              <h1 className="max-w-[14ch] text-[44px] leading-[1.02] font-extrabold tracking-[-0.03em] text-balance sm:text-[64px]">
                Графік змін, що складається сам.
              </h1>
              <p className="mt-5 max-w-[46ch] text-[18px] text-white/88">
                Для кавʼярні чи магазину: команда вказує, коли може працювати, ви натискаєте одну кнопку — і бачите тиждень, у якому кожен на своєму місці.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link href="/signup" className={buttonClass("pink", "min-h-12 px-6 text-[16px]")}>Створити заклад</Link>
                <Link href="/signup" className="inline-flex min-h-12 items-center rounded-xl border-2 border-white px-6 text-[16px] font-semibold hover:bg-white/12">
                  Я працівник, маю код
                </Link>
              </div>
            </div>

            <figure className="label-card border-ink p-4 text-ink shadow-[0_24px_60px_rgba(0,30,60,0.35)] sm:p-5">
              <div className="flex items-center justify-between border-b-2 border-ink pb-2.5">
                <span className="label-head">Тиждень 52 · Кавʼярня «Зерно»</span>
                <span className="animate-stamp -rotate-[4deg] rounded-md border-2 border-pink px-1.5 text-[11px] font-extrabold text-pink-deep uppercase">Складено</span>
              </div>
              <div className="mt-4 grid grid-cols-7 gap-1.5 sm:gap-2" aria-hidden>
                {DEMO.map((day, i) => (
                  <div key={day.d} className={`rounded-[10px] border-[1.5px] bg-stock px-1 pt-1.5 text-center ${i === 1 ? "border-[2.5px] border-pink" : "border-line"}`}>
                    <span className="block text-[11px] font-extrabold">{day.d}</span>
                    <span className="block text-[15px] font-semibold">{day.n}</span>
                    <span className="relative mt-1 block h-[150px] sm:h-[190px]">
                      {day.inks.map((k, j) => (
                        <span key={j} className="ink absolute inset-x-[6%] rounded-[6px] opacity-90" style={{ top: `${k.t}%`, height: `${k.h}%`, background: k.c }} />
                      ))}
                      {day.gap && <span className="absolute inset-x-[6%] rounded-[6px] border-2 border-dashed border-pink" style={{ top: `${day.gap.t}%`, height: `${day.gap.h}%` }} />}
                    </span>
                  </div>
                ))}
              </div>
              <figcaption className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-[13px] font-semibold">
                <span className="flex items-center gap-1.5"><span className="size-3.5 rounded bg-blue" />Марта</span>
                <span className="flex items-center gap-1.5"><span className="size-3.5 rounded bg-pink" />Олег</span>
                <span className="flex items-center gap-1.5"><span className="size-3.5 rounded bg-green" />Ірина</span>
                <span className="flex items-center gap-1.5"><span className="size-3.5 rounded bg-yellow" />Данило</span>
                <span className="flex items-center gap-1.5"><span className="size-3.5 rounded border-2 border-dashed border-pink" />Ніхто не взяв</span>
                <span className="w-full text-[12px] font-medium text-ink-soft">Приклад із вигаданими даними. Де фарби перекриваються — люди працюють разом.</span>
              </figcaption>
            </figure>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-[1200px] px-5 py-16">
        <h2 className="max-w-[22ch] text-[32px] leading-tight font-extrabold tracking-[-0.02em]">Менеджеру — хвилини замість вечора. Команді — графік у кишені.</h2>
        <ul className="mt-10 grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map(({ Icon, title, text }) => (
            <li key={title}>
              <Icon aria-hidden className="size-6 text-blue" />
              <h3 className="mt-3 text-[18px] font-bold">{title}</h3>
              <p className="mt-1.5 text-[15px] text-ink-soft">{text}</p>
            </li>
          ))}
        </ul>
      </section>

      <footer className="border-t-2 border-ink">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-3 px-5 py-6 text-[14px] text-ink-soft">
          <span>ShiftSync · навчальний проєкт, команда 26</span>
          <Link href="/signup" className="font-semibold text-blue underline">Почати безкоштовно</Link>
        </div>
      </footer>
    </div>
  );
}
