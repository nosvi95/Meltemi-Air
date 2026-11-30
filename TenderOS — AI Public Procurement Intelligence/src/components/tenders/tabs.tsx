"use client";

import { usePathname } from "next/navigation";
import { Tabs } from "@/components/ui/primitives";

export function TenderTabs({ id, counts, bidId }: { id: string; counts: { docs: number; reqs: number; comp: number }; bidId?: string }) {
  const path = usePathname();
  const base = `/app/tenders/${id}`;
  const items = [
    { href: base, label: "Overview" },
    { href: `${base}/match`, label: "Match analysis" },
    { href: `${base}/documents`, label: "Documents & requirements", count: counts.reqs },
    { href: `${base}/compliance`, label: "Compliance", count: counts.comp },
    { href: `${base}/decision`, label: "Go / No-Go" },
    ...(bidId ? [{ href: `/app/bids/${bidId}`, label: "Bid workspace →" }] : []),
  ];
  return <Tabs items={items} active={path} />;
}
