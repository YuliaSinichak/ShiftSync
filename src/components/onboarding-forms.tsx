"use client";

import { useActionState } from "react";
import { createWorkplace, joinWorkplace } from "@/app/actions/workplace";
import { Field, inputClass, LabelCard } from "./ui";
import { FormMessage, SubmitButton } from "./form-bits";

export function CreateWorkplaceForm() {
  const [state, action] = useActionState(createWorkplace, null);
  return (
    <LabelCard title="Ваш заклад">
      <form action={action} className="space-y-4 p-5">
        <Field label="Назва кавʼярні чи магазину" hint="Її бачитимуть працівники.">
          <input name="name" required minLength={2} maxLength={80} className={inputClass} placeholder="Кавʼярня «Зерно»" />
        </Field>
        <FormMessage state={state} />
        <SubmitButton className="w-full" pendingText="Створюю…">Створити заклад</SubmitButton>
        <p className="text-[14px] text-ink-soft">
          Після цього отримаєте код запрошення: надішліть його команді, і всі приєднаються самі.
        </p>
      </form>
    </LabelCard>
  );
}

export function JoinWorkplaceForm() {
  const [state, action] = useActionState(joinWorkplace, null);
  return (
    <LabelCard title="Приєднатися до команди">
      <form action={action} className="space-y-4 p-5">
        <Field label="Код запрошення" hint="8 символів. Попросіть його в керівника.">
          <input
            name="code"
            required
            autoComplete="off"
            autoCapitalize="characters"
            maxLength={8}
            className={`${inputClass} text-center text-[22px] font-extrabold tracking-[0.3em] uppercase`}
            placeholder="A1B2C3D4"
          />
        </Field>
        <FormMessage state={state} />
        <SubmitButton className="w-full" pendingText="Перевіряю…">Приєднатися</SubmitButton>
      </form>
    </LabelCard>
  );
}
