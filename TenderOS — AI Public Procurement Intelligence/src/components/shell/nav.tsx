"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3, Building2, CalendarDays, FileStack, FolderKanban, LayoutDashboard, Search, Settings, Users } from "lucide-react";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/app", label: "Dashboard", icon: LayoutDashboard, exact: true },
  { href: "/app/tenders", label: "Tender discovery", icon: Search },
  { href: "/app/bids", label: "Bids", icon: FolderKanban },
  { href: "/app/calendar", label: "Calendar & tasks", icon: CalendarDays },
  { section: "Company" },
  { href: "/app/company", label: "Company profile", icon: Building2, exact: true },
  { href: "/app/company/documents", label: "Company documents", icon: FileStack },
  { href: "/app/team", label: "Team", icon: Users },
  { section: "Insights" },
  { href: "/app/analytics", label: "Analytics", icon: BarChart3 },
  { href: "/app/settings", label: "Settings", icon: Settings },
] as const;

export function SideNav({ onNavigate }: { onNavigate?: () => void }) {
  const path = usePathname();
  return (
    <nav className="flex flex-col gap-0.5 px-3" aria-label="Main">
      {NAV.map((item, i) => {
        if ("section" in item) return <div key={i} className="mt-5 mb-1 px-2 text-[10.5px] font-semibold uppercase tracking-[.12em] text-white/35">{item.section}</div>;
        const active = "exact" in item && item.exact ? path === item.href : path.startsWith(item.href);
        const Icon = item.icon;
        return (
          <Link key={item.href} href={item.href} onClick={onNavigate}
            className={cn("flex items-center gap-2.5 rounded-md px-2 py-1.5 text-[13.5px] transition-colors", active ? "bg-white/10 font-medium text-white" : "text-white/65 hover:bg-white/5 hover:text-white")}>
            <Icon className="h-4 w-4 shrink-0" />{item.label}
          </Link>
        );
      })}
    </nav>
  );
}

export function MobileNav() {
  return (
    <details className="group lg:hidden">
      <summary className="list-none rounded-md border border-line px-2.5 py-1.5 text-sm [&::-webkit-details-marker]:hidden">Menu</summary>
      <div className="fixed inset-x-0 top-14 z-40 max-h-[80vh] overflow-y-auto bg-navy-900 py-3 shadow-xl">
        <SideNav />
      </div>
    </details>
  );
}
