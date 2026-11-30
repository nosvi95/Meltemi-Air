import Link from "next/link";
import { Bell, Sparkles } from "lucide-react";
import { requireOrg } from "@/lib/auth/context";
import { ROLE_LABELS } from "@/lib/auth/permissions";
import { db } from "@/lib/db/store";
import { activeModelLabel, llmAvailable } from "@/lib/ai/config";
import { ensureSeeded } from "@/lib/seed/seed";
import { generateReminders } from "@/lib/services/workflow";
import { subscriptionFor } from "@/lib/billing/usage";
import { plan } from "@/lib/billing/plans";
import { Logo } from "@/components/brand/logo";
import { MobileNav, SideNav } from "@/components/shell/nav";
import { PostHogInit } from "@/components/analytics/posthog";
import { logoutAction, switchOrgAction } from "@/app/actions/auth";
import { markNotificationsReadAction } from "@/app/actions/work";
import { fmtDateTime } from "@/lib/utils";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  await ensureSeeded();
  const ctx = await requireOrg();
  generateReminders(ctx.orgId);
  const notifications = db().notifications.filter((n) => n.orgId === ctx.orgId && n.userId === ctx.user.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 12);
  const unread = notifications.filter((n) => !n.readAt).length;
  const sub = subscriptionFor(ctx.orgId);
  const ai = llmAvailable();

  return (
    <div className="min-h-screen lg:pl-60">
      <PostHogInit userId={ctx.user.id} orgId={ctx.orgId} />
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col bg-navy-900 lg:flex">
        <div className="flex h-14 items-center px-5"><Link href="/app"><Logo inverted /></Link></div>
        <div className="px-3 pb-3">
          {ctx.memberships.length > 1 ? (
            <form action={switchOrgAction} className="flex gap-1">
              <select name="orgId" defaultValue={ctx.orgId} className="h-8 w-full rounded-md border border-white/10 bg-white/5 px-2 text-[13px] text-white">
                {ctx.memberships.map((m) => <option key={m.orgId} value={m.orgId} className="text-ink">{m.org.name}</option>)}
              </select>
              <button className="rounded-md border border-white/10 px-2 text-xs text-white/70 hover:text-white">Go</button>
            </form>
          ) : (
            <div className="rounded-md border border-white/10 bg-white/5 px-2.5 py-1.5">
              <div className="truncate text-[13px] font-medium text-white">{ctx.org.name}</div>
              <div className="text-[11px] text-white/45">{ROLE_LABELS[ctx.role]} · {plan(sub?.plan ?? "starter").name}{sub?.status === "trialing" ? " trial" : ""}</div>
            </div>
          )}
        </div>
        <div className="flex-1 overflow-y-auto pb-4"><SideNav /></div>
        <div className="border-t border-white/10 px-4 py-3 text-[11.5px] text-white/50">
          <div className="flex items-center gap-1.5"><Sparkles className="h-3.5 w-3.5" />{ai ? `AI: ${activeModelLabel()}` : "AI analysis: deterministic engine (no AI key)"}</div>
        </div>
      </aside>

      <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b border-line bg-white/95 px-4 backdrop-blur sm:px-6">
        <div className="flex items-center gap-3 lg:hidden"><MobileNav /><Logo /></div>
        <div className="hidden text-[13px] text-muted lg:block">{ctx.org.legalName}</div>
        <div className="flex items-center gap-2">
          <details className="relative">
            <summary className="relative flex h-8 w-8 cursor-pointer list-none items-center justify-center rounded-md hover:bg-black/5 [&::-webkit-details-marker]:hidden" aria-label={`Notifications, ${unread} unread`}>
              <Bell className="h-4 w-4" />
              {unread > 0 && <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-bad-700" />}
            </summary>
            <div className="absolute right-0 mt-2 w-[min(22rem,calc(100vw-2rem))] rounded-lg border border-line bg-white shadow-xl">
              <div className="flex items-center justify-between border-b border-line px-3 py-2">
                <span className="text-sm font-semibold">Notifications</span>
                {unread > 0 && <form action={markNotificationsReadAction}><button className="text-xs text-accent-600 hover:underline">Mark all read</button></form>}
              </div>
              <ul className="max-h-96 overflow-y-auto">
                {notifications.length === 0 && <li className="px-3 py-6 text-center text-sm text-muted">No notifications yet. Deadline and document-expiry reminders appear here.</li>}
                {notifications.map((n) => (
                  <li key={n.id} className={`border-b border-line last:border-0 ${n.readAt ? "" : "bg-accent-50"}`}>
                    <Link href={n.link ?? "/app"} className="block px-3 py-2.5 hover:bg-paper">
                      <div className="text-[13px] font-medium">{n.title}</div>
                      <div className="truncate text-xs text-muted">{n.body}</div>
                      <div className="mt-0.5 text-[11px] text-muted">{fmtDateTime(n.createdAt)}</div>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </details>
          <details className="relative">
            <summary className="flex h-8 cursor-pointer list-none items-center gap-2 rounded-md px-1.5 hover:bg-black/5 [&::-webkit-details-marker]:hidden">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-navy-800 text-xs font-semibold text-white">{ctx.user.name.slice(0, 1).toUpperCase()}</span>
              <span className="hidden text-[13px] sm:inline">{ctx.user.name}</span>
            </summary>
            <div className="absolute right-0 mt-2 w-56 rounded-lg border border-line bg-white py-1 shadow-xl">
              <div className="border-b border-line px-3 py-2 text-xs text-muted">{ctx.user.email}<br />{ROLE_LABELS[ctx.role]}</div>
              <Link href="/app/settings" className="block px-3 py-2 text-sm hover:bg-paper">Settings</Link>
              <form action={logoutAction}><button className="w-full px-3 py-2 text-left text-sm hover:bg-paper">Sign out</button></form>
            </div>
          </details>
        </div>
      </header>

      {ctx.org.isDemo && (
        <div className="border-b border-[#e7c96b] bg-[#fffaea] px-4 py-2 text-[13px] text-[#6b4c00] sm:px-6">
          <b>Sample workspace.</b> The company, tenders and documents here are fictional and exist only to demonstrate TenderOS. <Link href="/signup" className="underline">Create your own workspace</Link> to work with real data.
        </div>
      )}
      <main className="mx-auto max-w-[1400px] px-4 py-6 sm:px-6 lg:py-8">{children}</main>
    </div>
  );
}
