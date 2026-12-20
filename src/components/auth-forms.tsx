"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { signIn, signUp } from "@/app/actions/auth";
import { Field, inputClass, LabelCard, cn } from "./ui";
import { FormMessage, SubmitButton } from "./form-bits";
import { Briefcase, Coffee } from "lucide-react";

export function LoginForm({ next, error }: { next?: string; error?: string }) {
  const [state, action] = useActionState(signIn, error ? { error } : null);
  return (
    <LabelCard title="Вхід">
      <form action={action} className="space-y-4 p-5">
        <input type="hidden" name="next" value={next ?? ""} />
        <Field label="Email">
          <input name="email" type="email" autoComplete="email" required className={inputClass} placeholder="name@example.com" />
        </Field>
        <Field label="Пароль">
          <input name="password" type="password" autoComplete="current-password" required className={inputClass} />
        </Field>
        <FormMessage state={state} />
        <SubmitButton className="w-full" pendingText="Входжу…">Увійти</SubmitButton>
        <p className="text-center text-[14px] text-ink-soft">
          Ще немає акаунта? <Link href="/signup" className="font-semibold text-blue underline">Зареєструватися</Link>
        </p>
      </form>
    </LabelCard>
  );
}

const ROLES = [
  { value: "employee", title: "Я працівник", text: "Вказую, коли можу, бачу свої зміни, міняюся.", Icon: Coffee },
  { value: "employer", title: "Я роботодавець", text: "Створюю заклад, складаю і публікую графік.", Icon: Briefcase },
] as const;

export function SignupForm() {
  const [state, action] = useActionState(signUp, null);
  const [role, setRole] = useState<"employee" | "employer">("employee");
  return (
    <LabelCard title="Реєстрація">
      <form action={action} className="space-y-4 p-5">
        <fieldset>
          <legend className="mb-2 text-[14px] font-semibold">Хто ви?</legend>
          <div className="grid grid-cols-2 gap-2.5">
            {ROLES.map(({ value, title, text, Icon }) => (
              <label
                key={value}
                className={cn(
                  "cursor-pointer rounded-xl border-2 p-3 transition-colors",
                  role === value ? "border-pink bg-pink-wash" : "border-line bg-stock hover:border-ink-soft",
                )}
              >
                <input type="radio" name="role" value={value} checked={role === value} onChange={() => setRole(value)} className="sr-only" />
                <Icon aria-hidden className={cn("size-5", role === value ? "text-pink-deep" : "text-ink-soft")} />
                <span className="mt-2 block text-[15px] font-bold">{title}</span>
                <span className="mt-0.5 block text-[13px] leading-snug text-ink-soft">{text}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <Field label="Імʼя та прізвище">
          <input name="full_name" autoComplete="name" required minLength={2} maxLength={80} className={inputClass} />
        </Field>
        <Field label="Email">
          <input name="email" type="email" autoComplete="email" required className={inputClass} />
        </Field>
        <Field label="Пароль" hint="Щонайменше 8 символів">
          <input name="password" type="password" autoComplete="new-password" required minLength={8} className={inputClass} />
        </Field>
        <FormMessage state={state} />
        <SubmitButton className="w-full" pendingText="Створюю акаунт…">Створити акаунт</SubmitButton>
        <p className="text-center text-[14px] text-ink-soft">
          Вже є акаунт? <Link href="/login" className="font-semibold text-blue underline">Увійти</Link>
        </p>
      </form>
    </LabelCard>
  );
}
