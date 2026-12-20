import { Suspense } from "react";
import { PageSkeleton } from "@/components/skeletons";
import type { Metadata } from "next";
import { CalendarPlus, LogOut } from "lucide-react";
import { getSession } from "@/lib/session";
import { LabelCard, PageTitle, buttonClass } from "@/components/ui";
import { ProfileForm, WorkplaceForm } from "@/components/team-bits";
import { signOut } from "@/app/actions/auth";

export const metadata: Metadata = { title: "Профіль" };

async function ProfilePageContent() {
  const s = await getSession();
  return (
    <div className="space-y-5">
      <PageTitle title={s.isEmployer ? "Налаштування" : "Профіль"} sub={`${s.profile.full_name} · ${s.isEmployer ? "роботодавець" : "працівник"} · ${s.workplace.name}`} />
      <div className="grid gap-5 lg:grid-cols-2">
        <LabelCard title="Про мене">
          <ProfileForm profile={s.profile} />
        </LabelCard>
        <div className="space-y-5">
          {s.isEmployer && (
            <LabelCard title="Заклад">
              <WorkplaceForm workplace={s.workplace} />
            </LabelCard>
          )}
          {!s.isEmployer && (
            <LabelCard title="Мій графік в інших застосунках">
              <div className="space-y-3 p-4">
                <p className="text-[15px] text-ink-soft">Завантажте файл .ics і відкрийте його — зміни зʼявляться в Google, Apple чи Outlook календарі.</p>
                <a href="/api/ics" className={buttonClass("secondary")}>
                  <CalendarPlus aria-hidden className="size-4.5" /> Завантажити .ics
                </a>
                <p className="text-[13px] text-ink-soft">Ліміт годин на тиждень: {s.profile.max_hours_week}. Посада: {s.profile.position ?? "не вказана"}. Їх змінює керівник.</p>
              </div>
            </LabelCard>
          )}
          <LabelCard title="Акаунт">
            <form action={signOut} className="p-4">
              <button className={buttonClass("danger")}>
                <LogOut aria-hidden className="size-4.5" /> Вийти з акаунта
              </button>
            </form>
          </LabelCard>
        </div>
      </div>
    </div>
  );
}

// Explicit boundary: the user session and database reads are request-time data.
export default function ProfilePage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ProfilePageContent />
    </Suspense>
  );
}
