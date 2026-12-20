import { Suspense } from "react";
import { PageSkeleton } from "@/components/skeletons";
import type { Metadata } from "next";
import { addDays } from "date-fns";
import { RefreshCw, Send, UserMinus } from "lucide-react";
import { requireEmployer } from "@/lib/session";
import { hoursFor, loadShifts, loadTeam } from "@/lib/data";
import { formatHours, toISO, weekStart } from "@/lib/dates";
import { Empty, LabelCard, PageTitle, Person, buttonClass } from "@/components/ui";
import { EmployeeEditor, InviteCode } from "@/components/team-bits";
import { regenerateInvite, removeEmployee } from "@/app/actions/workplace";

export const metadata: Metadata = { title: "Команда" };

async function TeamPageContent() {
  const s = await requireEmployer();
  const team = await loadTeam(s.supabase, s.workplace.id);
  const staff = team.filter((p) => p.role === "employee");
  const start = weekStart(new Date());
  const shifts = await loadShifts(s.supabase, s.workplace.id, toISO(start), toISO(addDays(start, 6)), team);

  return (
    <div className="space-y-5">
      <PageTitle title="Команда" sub={`${staff.length} працівників`} />

      <LabelCard title="Код запрошення">
        <div className="space-y-3 p-4">
          <p className="max-w-[60ch] text-[15px] text-ink-soft">
            Працівник реєструється як «Я працівник» і вводить цей код. Якщо код потрапив не туди — створіть новий, старий перестане працювати.
          </p>
          <InviteCode code={s.workplace.invite_code} workplace={s.workplace.name} />
          <form action={regenerateInvite}>
            <button className="inline-flex min-h-11 items-center gap-1.5 text-[14px] font-semibold text-ink-soft underline">
              <RefreshCw aria-hidden className="size-4" /> Створити новий код
            </button>
          </form>
        </div>
      </LabelCard>

      <LabelCard title="Працівники">
        {staff.length === 0 ? (
          <div className="p-4">
            <Empty title="Поки нікого">Надішліть код вище — люди зʼявляться тут, щойно приєднаються.</Empty>
          </div>
        ) : (
          <ul className="divide-y-2 divide-line">
            {staff.map((p) => {
              const h = hoursFor(shifts, p.id);
              return (
                <li key={p.id} className="grid gap-3 p-4 lg:grid-cols-[minmax(220px,1fr)_auto_auto] lg:items-center">
                  <Person
                    name={p.full_name}
                    color={p.color}
                    sub={
                      <span className="inline-flex flex-wrap items-center gap-x-2">
                        <span>{formatHours(h)} цього тижня</span>
                        <span className={p.telegram_chat_id ? "text-green-deep" : ""}>
                          <Send aria-hidden className="mr-0.5 inline size-3" />
                          {p.telegram_chat_id ? "Telegram підключено" : "без Telegram"}
                        </span>
                      </span>
                    }
                  />
                  <EmployeeEditor person={p} />
                  <form action={removeEmployee}>
                    <input type="hidden" name="id" value={p.id} />
                    <button className={buttonClass("ghost", "text-red-deep")} aria-label={`Видалити ${p.full_name} з команди`}>
                      <UserMinus aria-hidden className="size-4.5" /> <span className="lg:sr-only">Видалити з команди</span>
                    </button>
                  </form>
                </li>
              );
            })}
          </ul>
        )}
      </LabelCard>
    </div>
  );
}

// Explicit boundary: the user session and database reads are request-time data.
export default function TeamPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <TeamPageContent />
    </Suspense>
  );
}
