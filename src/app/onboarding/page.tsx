import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getUserSession } from "@/lib/session";
import { CreateWorkplaceForm, JoinWorkplaceForm } from "@/components/onboarding-forms";
import { signOut } from "@/app/actions/auth";

export const metadata: Metadata = { title: "Початок" };

async function OnboardingPageInner() {
  const { profile, workplace, isEmployer } = await getUserSession();
  if (workplace) redirect("/dashboard");
  const first = profile.full_name.split(" ")[0];
  return (
    <div className="min-h-dvh bg-blue px-5 py-10">
      <div className="mx-auto max-w-[440px]">
        <p className="text-[17px] font-extrabold text-white">ShiftSync</p>
        <h1 className="mt-6 text-[32px] leading-tight font-extrabold tracking-[-0.02em] text-white">Вітаємо, {first}!</h1>
        <p className="mt-2 mb-6 text-[16px] text-white/85">
          {isEmployer ? "Створімо ваш заклад, щоб запросити команду." : "Введіть код від керівника, щоб бачити свій графік."}
        </p>
        {isEmployer ? <CreateWorkplaceForm /> : <JoinWorkplaceForm />}
        <form action={signOut} className="mt-6 text-center">
          <button className="text-[14px] font-semibold text-white/85 underline">Вийти</button>
        </form>
      </div>
    </div>
  );
}

export default function OnboardingPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-blue" />}>
      <OnboardingPageInner />
    </Suspense>
  );
}
