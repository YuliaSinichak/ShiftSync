"use client";

import { useActionState } from "react";
import { requestTimeOff } from "@/app/actions/requests";
import { Field, inputClass } from "./ui";
import { FormMessage, SubmitButton } from "./form-bits";

export function TimeOffForm({ today }: { today: string }) {
  const [state, action] = useActionState(requestTimeOff, null);
  return (
    <form action={action} className="space-y-3 p-4">
      <div className="grid grid-cols-2 gap-3">
        <Field label="З">
          <input type="date" name="start_date" min={today} required className={inputClass} />
        </Field>
        <Field label="По" hint="Порожньо — один день">
          <input type="date" name="end_date" min={today} className={inputClass} />
        </Field>
      </div>
      <Field label="Причина" hint="Необовʼязково, бачить лише керівник">
        <input name="reason" maxLength={200} className={inputClass} placeholder="Сесія, лікар, поїздка…" />
      </Field>
      <FormMessage state={state} />
      <SubmitButton pendingText="Надсилаю…">Попросити вихідні</SubmitButton>
    </form>
  );
}
