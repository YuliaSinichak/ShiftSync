import type { Metadata } from "next";
import { Suspense } from "react";
import { signOut } from "@/app/actions/auth";
import { buttonClass, LabelCard } from "@/components/ui";

export const metadata: Metadata = { title: "Проблема з акаунтом" };

async function Details({ searchParams }: { searchParams: PageProps<"/account-problem">["searchParams"] }) {
  const sp = await searchParams;
  const code = typeof sp.code === "string" ? sp.code : null;
  const msg = typeof sp.msg === "string" ? sp.msg : null;
  if (!code && !msg) {
    return <p className="text-ink-soft">Помилки від бази немає: запит пройшов, але запису профілю для вашого id не знайдено.</p>;
  }
  return (
    <div className="rounded-xl bg-red-wash p-3 text-[14px] text-red-deep">
      <p className="font-bold">Відповідь бази даних</p>
      {code && <p>Код: {code}</p>}
      {msg && <p className="break-words">{msg}</p>}
    </div>
  );
}

export default function AccountProblemPage(props: PageProps<"/account-problem">) {
  return (
    <div className="min-h-dvh bg-blue px-5 py-10">
      <div className="mx-auto max-w-[480px]">
        <p className="text-[17px] font-extrabold text-white">ShiftSync</p>
        <div className="mt-6">
          <LabelCard title="Не вдалося прочитати профіль">
            <div className="space-y-4 p-5 text-[15px]">
              <Suspense fallback={<p className="text-ink-soft">Перевіряю…</p>}>
                <Details searchParams={props.searchParams} />
              </Suspense>
              <p className="font-semibold">Що це зазвичай означає:</p>
              <ul className="list-disc space-y-1.5 pl-5 text-ink-soft">
                <li>
                  <b>permission denied</b> (код 42501): у Supabase виконайте{" "}
                  <code className="rounded bg-ground px-1">supabase/migrations/…_grants.sql</code>.
                </li>
                <li>
                  <b>relation … does not exist</b> (42P01) або порожньо: не виконано міграцію{" "}
                  <code className="rounded bg-ground px-1">…_init.sql</code>, або <code className="rounded bg-ground px-1">.env.local</code> веде
                  на інший проєкт, ніж той, де ви її запускали.
                </li>
                <li>Акаунт створено до міграції: видаліть його в Authentication → Users і зареєструйтеся знову.</li>
              </ul>
              <form action={signOut}>
                <button className={buttonClass("primary", "w-full")}>Вийти</button>
              </form>
            </div>
          </LabelCard>
        </div>
      </div>
    </div>
  );
}
