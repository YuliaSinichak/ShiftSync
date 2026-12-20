"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import {
  Bell,
  CalendarDays,
  CalendarRange,
  Clock,
  Home,
  Inbox,
  LogOut,
  Settings,
  Users,
} from "lucide-react";
import { cn } from "./ui";
import { signOut } from "@/app/actions/auth";

type Item = { href: string; label: string; Icon: typeof Home; mobile: boolean };

const employeeNav: Item[] = [
  { href: "/dashboard", label: "Головна", Icon: Home, mobile: true },
  { href: "/schedule", label: "Графік", Icon: CalendarRange, mobile: true },
  { href: "/calendar", label: "Календар", Icon: CalendarDays, mobile: true },
  { href: "/availability", label: "Доступність", Icon: Clock, mobile: true },
  { href: "/requests", label: "Запити", Icon: Inbox, mobile: true },
  { href: "/profile", label: "Профіль", Icon: Settings, mobile: false },
];

const employerNav: Item[] = [
  { href: "/dashboard", label: "Огляд", Icon: Home, mobile: true },
  { href: "/schedule", label: "Графік", Icon: CalendarRange, mobile: true },
  { href: "/calendar", label: "Календар", Icon: CalendarDays, mobile: false },
  { href: "/availability", label: "Доступність", Icon: Clock, mobile: true },
  { href: "/requests", label: "Запити", Icon: Inbox, mobile: true },
  { href: "/team", label: "Команда", Icon: Users, mobile: true },
  { href: "/profile", label: "Налаштування", Icon: Settings, mobile: false },
];

export function Shell({
  children,
  isEmployer,
  workplaceName,
  userName,
  userColor,
  unread,
  pendingRequests,
}: {
  children: ReactNode;
  isEmployer: boolean;
  workplaceName: string;
  userName: string;
  userColor: string;
  unread: number;
  pendingRequests: number;
}) {
  const path = usePathname();
  const nav = isEmployer ? employerNav : employeeNav;
  const active = (href: string) => path === href || path.startsWith(href + "/");
  const initials = userName
    .split(/\s+/)
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  const badge = (href: string) =>
    href === "/requests" && pendingRequests > 0 ? (
      <span className="ml-auto grid min-w-5 place-items-center rounded-full bg-pink px-1.5 text-[11px] font-bold text-white">
        {pendingRequests}
      </span>
    ) : null;

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[248px_1fr]">
      {/* Desktop rail */}
      <aside className="sticky top-0 hidden h-dvh flex-col bg-blue text-white lg:flex">
        <div className="px-5 pt-6 pb-5">
          <Link href="/dashboard" className="text-[19px] font-extrabold tracking-[-0.01em]">ShiftSync</Link>
          <p className="mt-1 truncate text-[14px] text-white/80">{workplaceName}</p>
        </div>
        <nav aria-label="Основна навігація" className="flex-1 space-y-1 px-3">
          {nav.map(({ href, label, Icon }) => (
            <Link
              key={href}
              href={href}
              aria-current={active(href) ? "page" : undefined}
              className={cn(
                "flex min-h-11 items-center gap-3 rounded-xl px-3 text-[15px] font-semibold transition-colors",
                active(href) ? "bg-white text-blue" : "text-white/90 hover:bg-white/12",
              )}
            >
              <Icon aria-hidden className="size-5" />
              {label}
              {badge(href)}
            </Link>
          ))}
        </nav>
        <div className="border-t border-white/20 p-3">
          <Link href="/profile" className="flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-white/12">
            <span className="grid size-9 place-items-center rounded-full text-[13px] font-bold ring-2 ring-white" style={{ background: userColor }}>
              {initials}
            </span>
            <span className="min-w-0">
              <span className="block truncate text-[14px] font-semibold">{userName}</span>
              <span className="block text-[12px] text-white/75">{isEmployer ? "Роботодавець" : "Працівник"}</span>
            </span>
          </Link>
          <form action={signOut}>
            <button className="mt-1 flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-[14px] font-semibold text-white/85 hover:bg-white/12">
              <LogOut aria-hidden className="size-5" /> Вийти
            </button>
          </form>
        </div>
      </aside>

      <div className="flex min-h-dvh min-w-0 flex-col">
        {/* Top bar: mobile shows brand, desktop shows only utilities */}
        <header className="sticky top-0 z-30 flex items-center justify-between gap-3 bg-blue px-4 pt-[max(env(safe-area-inset-top),10px)] pb-2.5 text-white lg:bg-ground lg:px-8 lg:pt-4 lg:text-ink">
          <Link href="/dashboard" className="flex min-w-0 items-center gap-2.5 lg:invisible">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/icon.svg" alt="ShiftSync" width={28} height={28} className="shrink-0 rounded-md ring-2 ring-white/70" />
            <span className="truncate text-[16px] font-extrabold">{workplaceName}</span>
          </Link>
          <div className="flex items-center gap-1.5">
            <Link
              href="/notifications"
              aria-label={unread ? `Сповіщення: ${unread} нових` : "Сповіщення"}
              className="relative grid size-11 place-items-center rounded-full hover:bg-white/15 lg:hover:bg-ink/5"
            >
              <Bell aria-hidden className="size-5.5" />
              {unread > 0 && (
                <span className="absolute top-1.5 right-1.5 grid min-w-4.5 place-items-center rounded-full bg-pink px-1 text-[10px] font-bold text-white ring-2 ring-blue lg:ring-ground">
                  {unread > 9 ? "9+" : unread}
                </span>
              )}
            </Link>
            <Link
              href="/profile"
              aria-label="Профіль"
              className="grid size-9 place-items-center rounded-full text-[13px] font-bold text-white ring-2 ring-white lg:hidden"
              style={{ background: userColor }}
            >
              {initials}
            </Link>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1240px] flex-1 px-4 pt-4 pb-28 lg:px-8 lg:pt-2 lg:pb-12">{children}</main>

        {/* Mobile tab bar */}
        <nav
          aria-label="Основна навігація"
          className="fixed inset-x-0 bottom-0 z-30 flex border-t-2 border-ink bg-stock pb-[env(safe-area-inset-bottom)] lg:hidden"
        >
          {nav
            .filter((i) => i.mobile)
            .map(({ href, label, Icon }) => (
              <Link
                key={href}
                href={href}
                aria-current={active(href) ? "page" : undefined}
                className={cn(
                  "relative flex min-h-16 flex-1 flex-col items-center justify-center gap-1 text-[11px] font-semibold",
                  active(href) ? "text-blue" : "text-ink-soft",
                )}
              >
                {active(href) && <span aria-hidden className="absolute top-0 h-1 w-10 rounded-b-full bg-pink" />}
                <Icon aria-hidden className="size-[22px]" />
                {label}
                {href === "/requests" && pendingRequests > 0 && (
                  <span className="absolute top-2 left-1/2 ml-2 grid min-w-4.5 place-items-center rounded-full bg-pink px-1 text-[10px] font-bold text-white">
                    {pendingRequests}
                  </span>
                )}
              </Link>
            ))}
        </nav>
      </div>
    </div>
  );
}
