import { Suspense } from "react";
import type { Metadata } from "next";
import { LoginForm } from "@/components/auth-forms";

export const metadata: Metadata = { title: "Вхід" };

async function LoginPageInner({ searchParams }: PageProps<"/login">) {
  const sp = await searchParams;
  const next = typeof sp.next === "string" ? sp.next : undefined;
  const error = sp.error === "confirm" ? "Посилання недійсне або застаріле. Увійдіть ще раз." : undefined;
  return <LoginForm next={next} error={error} />;
}

export default function LoginPage(props: PageProps<"/login">) {
  return (
    <Suspense fallback={<div className="label-card h-[380px] animate-pulse" />}>
      <LoginPageInner {...props} />
    </Suspense>
  );
}
