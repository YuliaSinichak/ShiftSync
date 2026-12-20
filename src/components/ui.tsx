import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

export function cn(...parts: (string | false | null | undefined)[]) {
  return parts.filter(Boolean).join(" ");
}

type Variant = "primary" | "secondary" | "ghost" | "danger" | "pink";

const variants: Record<Variant, string> = {
  primary: "bg-blue text-white hover:bg-blue-deep active:bg-blue-deep",
  pink: "bg-pink text-white hover:bg-pink-deep active:bg-pink-deep",
  secondary: "bg-stock text-ink border-2 border-ink hover:bg-blue-wash",
  ghost: "text-ink hover:bg-ink/5",
  danger: "bg-stock text-red-deep border-2 border-red hover:bg-red-wash",
};

export const buttonClass = (variant: Variant = "primary", extra?: string) =>
  cn(
    "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-[15px] font-semibold transition-colors duration-150",
    "disabled:cursor-not-allowed disabled:opacity-50",
    variants[variant],
    extra,
  );

export function Button({ variant = "primary", className, ...props }: ComponentProps<"button"> & { variant?: Variant }) {
  return <button className={buttonClass(variant, className)} {...props} />;
}

export function ButtonLink({
  variant = "primary",
  className,
  ...props
}: ComponentProps<typeof Link> & { variant?: Variant }) {
  return <Link className={buttonClass(variant, className)} {...props} />;
}

export function LabelCard({
  title,
  aside,
  children,
  className,
  tone = "ink",
}: {
  title?: ReactNode;
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
  tone?: "ink" | "pink";
}) {
  return (
    <section className={cn("label-card overflow-hidden", tone === "pink" && "border-pink", className)}>
      {title && (
        <header
          className={cn(
            "flex min-h-12 items-center justify-between gap-3 border-b-2 px-4 py-2.5",
            tone === "pink" ? "border-pink" : "border-ink",
          )}
        >
          <h2 className="label-head">{title}</h2>
          {aside}
        </header>
      )}
      {children}
    </section>
  );
}

export function Stamp({ children, tone = "pink" }: { children: ReactNode; tone?: "pink" | "blue" | "green" | "red" | "ink" }) {
  const tones = {
    pink: "text-pink-deep border-pink",
    blue: "text-blue border-blue",
    green: "text-green-deep border-green",
    red: "text-red-deep border-red",
    ink: "text-ink-soft border-ink-soft",
  };
  return (
    <span
      className={cn(
        "animate-stamp inline-block -rotate-[4deg] rounded-md border-2 px-1.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wide whitespace-nowrap",
        tones[tone],
      )}
    >
      {children}
    </span>
  );
}

export function Chip({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full bg-blue-wash px-2.5 py-1 text-[13px] font-semibold text-blue-deep", className)}>
      {children}
    </span>
  );
}

export function InkDot({ color, size = 12 }: { color: string; size?: number }) {
  return <span aria-hidden className="inline-block shrink-0 rounded-[4px]" style={{ background: color, width: size, height: size }} />;
}

export function Person({ name, color, sub }: { name: string; color: string; sub?: ReactNode }) {
  const initials = name
    .split(/\s+/)
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      <span
        aria-hidden
        className="grid size-9 shrink-0 place-items-center rounded-full text-[13px] font-bold text-white"
        style={{ background: color }}
      >
        {initials}
      </span>
      <span className="min-w-0">
        <span className="block truncate font-semibold">{name}</span>
        {sub && <span className="block truncate text-[13px] text-ink-soft">{sub}</span>}
      </span>
    </span>
  );
}

export function PageTitle({ title, sub, actions }: { title: string; sub?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-[26px] leading-tight font-extrabold tracking-[-0.02em] text-balance">{title}</h1>
        {sub && <p className="mt-1 text-[15px] text-ink-soft">{sub}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Empty({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="rounded-[14px] border-2 border-dashed border-line bg-stock/60 px-5 py-8 text-center">
      <p className="font-bold">{title}</p>
      {children && <div className="mx-auto mt-1.5 max-w-[46ch] text-[15px] text-ink-soft">{children}</div>}
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  );
}

export const inputClass =
  "min-h-11 w-full rounded-xl border-2 border-line bg-stock px-3 text-[16px] text-ink placeholder:text-ink-soft/70 transition-colors focus:border-blue focus:outline-none aria-[invalid=true]:border-red";

export function Field({
  label,
  hint,
  children,
  className,
}: {
  label: string;
  hint?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={cn("block", className)}>
      <span className="mb-1.5 block text-[14px] font-semibold">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[13px] text-ink-soft">{hint}</span>}
    </label>
  );
}

export function Notice({ tone = "info", children }: { tone?: "info" | "error" | "success" | "warn"; children: ReactNode }) {
  const tones = {
    info: "bg-blue-wash text-blue-deep border-blue/30",
    error: "bg-red-wash text-red-deep border-red/40",
    success: "bg-green-wash text-green-deep border-green/40",
    warn: "bg-yellow-wash text-ink border-yellow",
  };
  return (
    <div role={tone === "error" ? "alert" : "status"} className={cn("rounded-xl border-2 px-3.5 py-2.5 text-[14px] font-medium", tones[tone])}>
      {children}
    </div>
  );
}
