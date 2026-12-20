"use client";

import { useActionState, useState } from "react";
import { Check, Copy, Share2 } from "lucide-react";
import { updateEmployee, updateProfile, updateWorkplace } from "@/app/actions/workplace";
import type { Profile, Workplace } from "@/lib/types";
import { Field, buttonClass, cn, inputClass } from "./ui";
import { FormMessage, SubmitButton } from "./form-bits";

export function InviteCode({ code, workplace }: { code: string; workplace: string }) {
  const [copied, setCopied] = useState(false);
  const text = `Приєднуйся до графіка «${workplace}» у ShiftSync. Код: ${code}`;
  const copy = async () => {
    await navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };
  const share = async () => {
    if (navigator.share) await navigator.share({ title: "ShiftSync", text, url: `${location.origin}/signup` }).catch(() => {});
    else await navigator.clipboard.writeText(`${text}\n${location.origin}/signup`);
  };
  return (
    <div className="flex flex-wrap items-center gap-3">
      <p className="rounded-xl border-2 border-dashed border-ink bg-yellow px-4 py-2 text-[28px] font-extrabold tracking-[0.25em]" aria-label={`Код запрошення ${code.split("").join(" ")}`}>
        {code}
      </p>
      <button type="button" onClick={copy} className={buttonClass("secondary")}>
        {copied ? <Check aria-hidden className="size-4.5" /> : <Copy aria-hidden className="size-4.5" />}
        {copied ? "Скопійовано" : "Копіювати"}
      </button>
      <button type="button" onClick={share} className={buttonClass("primary")}>
        <Share2 aria-hidden className="size-4.5" /> Надіслати
      </button>
    </div>
  );
}

export function EmployeeEditor({ person }: { person: Profile }) {
  const [state, action] = useActionState(updateEmployee, null);
  return (
    <form action={action} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="id" value={person.id} />
      <label className="text-[12px] font-semibold text-ink-soft">
        Посада
        <input name="position" defaultValue={person.position ?? ""} maxLength={40} placeholder="Бариста" className={cn(inputClass, "mt-1 w-36")} />
      </label>
      <label className="text-[12px] font-semibold text-ink-soft">
        Год/тиждень
        <input name="max_hours_week" type="number" min={1} max={80} defaultValue={person.max_hours_week} className={cn(inputClass, "mt-1 w-24")} />
      </label>
      <SubmitButton variant="secondary" pendingText="…" className="min-h-11">Зберегти</SubmitButton>
      {state && <span className={cn("w-full text-[13px] font-semibold", state.error ? "text-red-deep" : "text-green-deep")}>{state.error ?? state.message}</span>}
    </form>
  );
}

export const PALETTE = ["#0078BF", "#FF48B0", "#00A95C", "#FF6C2F", "#765BA7", "#00838A", "#E0B000", "#F15060"];

export function ProfileForm({ profile }: { profile: Profile }) {
  const [state, action] = useActionState(updateProfile, null);
  const [color, setColor] = useState(profile.color.toUpperCase());
  return (
    <form action={action} className="space-y-4 p-4">
      <Field label="Імʼя та прізвище">
        <input name="full_name" defaultValue={profile.full_name} required minLength={2} maxLength={80} className={inputClass} />
      </Field>
      <fieldset>
        <legend className="mb-2 text-[14px] font-semibold">Мій колір у графіку</legend>
        <input type="hidden" name="color" value={color} />
        <div className="flex flex-wrap gap-2">
          {PALETTE.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setColor(c)}
              aria-label={`Колір ${c}`}
              aria-pressed={color === c}
              className={cn("size-11 rounded-full ring-offset-2 transition-shadow", color === c ? "ring-[3px] ring-ink" : "hover:ring-2 hover:ring-line")}
              style={{ background: c }}
            />
          ))}
        </div>
      </fieldset>
      <Field
        label="Telegram chat ID"
        hint={<>Напишіть боту ShiftSync команду <code className="rounded bg-ground px-1">/start</code> — він надішле ваш ID. Тоді графік і нагадування приходитимуть у Telegram.</>}
      >
        <input name="telegram_chat_id" inputMode="numeric" defaultValue={profile.telegram_chat_id ?? ""} maxLength={21} className={inputClass} placeholder="123456789" />
      </Field>
      <FormMessage state={state} />
      <SubmitButton>Зберегти профіль</SubmitButton>
    </form>
  );
}

export function WorkplaceForm({ workplace }: { workplace: Workplace }) {
  const [state, action] = useActionState(updateWorkplace, null);
  return (
    <form action={action} className="space-y-4 p-4">
      <Field label="Назва закладу">
        <input name="name" defaultValue={workplace.name} required minLength={2} maxLength={80} className={inputClass} />
      </Field>
      <Field label="Мінімальний відпочинок між змінами, год" hint="Алгоритм не поставить людину на зміну, якщо після попередньої минуло менше.">
        <input name="min_rest_hours" type="number" min={0} max={24} defaultValue={workplace.min_rest_hours} className={cn(inputClass, "w-28")} />
      </Field>
      <FormMessage state={state} />
      <SubmitButton>Зберегти заклад</SubmitButton>
    </form>
  );
}
