import { Suspense } from "react";
import { PageSkeleton } from "@/components/skeletons";
import type { Metadata } from "next";
import Link from "next/link";
import { formatDistanceToNow, parseISO } from "date-fns";
import { uk } from "date-fns/locale";
import { getSession } from "@/lib/session";
import { Empty, LabelCard, PageTitle, buttonClass, cn } from "@/components/ui";
import { clearNotifications, markAllRead } from "@/app/actions/requests";
import type { Notification } from "@/lib/types";

export const metadata: Metadata = { title: "Сповіщення" };

async function NotificationsPageContent() {
  const s = await getSession();
  const { data } = await s.supabase.from("notifications").select("*").eq("user_id", s.userId).order("created_at", { ascending: false }).limit(60);
  const list = (data ?? []) as Notification[];
  const unread = list.filter((n) => !n.read_at).length;

  return (
    <div className="space-y-5">
      <PageTitle
        title="Сповіщення"
        sub={unread ? `Нових: ${unread}` : "Усе прочитано"}
        actions={
          <>
            {unread > 0 && (
              <form action={markAllRead}>
                <button className={buttonClass("secondary")}>Позначити все прочитаним</button>
              </form>
            )}
            {list.length > unread && (
              <form action={clearNotifications}>
                <button className={buttonClass("ghost")}>Очистити прочитані</button>
              </form>
            )}
          </>
        }
      />
      {list.length === 0 ? (
        <Empty title="Тиша">Тут зʼявлятимуться опубліковані графіки, обміни та рішення щодо вихідних.</Empty>
      ) : (
        <LabelCard>
          <ul className="divide-y-2 divide-line">
            {list.map((n) => {
              const inner = (
                <>
                  <span aria-hidden className={cn("mt-1.5 size-2.5 shrink-0 rounded-full", n.read_at ? "bg-transparent" : "bg-pink")} />
                  <span className="min-w-0 flex-1">
                    <span className={cn("block", n.read_at ? "font-semibold" : "font-extrabold")}>{n.title}</span>
                    {n.body && <span className="block text-[14px] text-ink-soft first-letter:uppercase">{n.body}</span>}
                  </span>
                  <span className="shrink-0 text-[12px] text-ink-soft">{formatDistanceToNow(parseISO(n.created_at), { locale: uk, addSuffix: true })}</span>
                </>
              );
              return (
                <li key={n.id}>
                  {n.link ? (
                    <Link href={n.link} className="flex gap-3 p-4 hover:bg-blue-wash">{inner}</Link>
                  ) : (
                    <div className="flex gap-3 p-4">{inner}</div>
                  )}
                </li>
              );
            })}
          </ul>
        </LabelCard>
      )}
    </div>
  );
}

// Explicit boundary: the user session and database reads are request-time data.
export default function NotificationsPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <NotificationsPageContent />
    </Suspense>
  );
}
