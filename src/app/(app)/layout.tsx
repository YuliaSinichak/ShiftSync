import { Suspense } from "react";
import { Shell } from "@/components/shell";
import { ShellSkeleton } from "@/components/skeletons";
import { getSession } from "@/lib/session";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <Suspense fallback={<ShellSkeleton />}>
      <AppShell>{children}</AppShell>
    </Suspense>
  );
}

async function AppShell({ children }: { children: React.ReactNode }) {
  const { supabase, profile, workplace, isEmployer, userId } = await getSession();

  const [{ count: unread }, pending] = await Promise.all([
    supabase.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", userId).is("read_at", null),
    isEmployer
      ? Promise.all([
          supabase.from("time_off").select("id", { count: "exact", head: true }).eq("status", "pending"),
          supabase.from("swap_requests").select("id", { count: "exact", head: true }).eq("status", "claimed"),
        ]).then(([a, b]) => (a.count ?? 0) + (b.count ?? 0))
      : supabase
          .from("swap_requests")
          .select("id", { count: "exact", head: true })
          .eq("status", "open")
          .neq("from_employee", userId)
          .then((r) => r.count ?? 0),
  ]);

  return (
    <Shell
      isEmployer={isEmployer}
      workplaceName={workplace.name}
      userName={profile.full_name}
      userColor={profile.color}
      unread={unread ?? 0}
      pendingRequests={pending}
    >
      {children}
    </Shell>
  );
}
