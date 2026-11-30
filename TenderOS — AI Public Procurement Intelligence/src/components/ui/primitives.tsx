import { cva, type VariantProps } from "class-variance-authority";
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

export const buttonVariants = cva(
  "inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-500/40 disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        primary: "bg-navy-900 text-white hover:bg-navy-800",
        secondary: "border border-line-strong bg-white text-ink hover:bg-paper",
        ghost: "text-muted hover:bg-black/5 hover:text-ink",
        danger: "border border-bad-700/30 bg-white text-bad-700 hover:bg-bad-50",
        accent: "bg-accent-600 text-white hover:bg-accent-500",
      },
      size: { sm: "h-8 px-2.5 text-[13px]", md: "h-9 px-3.5", lg: "h-11 px-5 text-[15px]" },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

export function Button({ className, variant, size, ...props }: ComponentProps<"button"> & VariantProps<typeof buttonVariants>) {
  return <button className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}

export function ButtonLink({ className, variant, size, ...props }: ComponentProps<typeof Link> & VariantProps<typeof buttonVariants>) {
  return <Link className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}

export function Card({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("rounded-lg border border-line bg-white", className)} {...props} />;
}

export function CardHeader({ title, description, action, className }: { title: ReactNode; description?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-wrap items-start justify-between gap-3 border-b border-line px-5 py-3.5", className)}>
      <div className="min-w-0">
        <h2 className="text-[15px] font-semibold text-ink">{title}</h2>
        {description && <p className="mt-0.5 text-[13px] text-muted">{description}</p>}
      </div>
      {action}
    </div>
  );
}

const badgeTone = {
  neutral: "bg-black/[.04] text-muted border-line",
  ok: "bg-ok-50 text-ok-700 border-ok-700/20",
  warn: "bg-warn-50 text-warn-700 border-warn-700/20",
  bad: "bg-bad-50 text-bad-700 border-bad-700/20",
  info: "bg-info-50 text-info-700 border-info-700/20",
  sample: "bg-[#fff6db] text-[#7a5600] border-[#e7c96b]",
  navy: "bg-navy-900 text-white border-navy-900",
};
export type Tone = keyof typeof badgeTone;

export function Badge({ tone = "neutral", className, ...props }: ComponentProps<"span"> & { tone?: Tone }) {
  return <span className={cn("inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[11px] font-medium uppercase tracking-wide whitespace-nowrap", badgeTone[tone], className)} {...props} />;
}

export function SampleBadge() {
  return <Badge tone="sample" title="Illustrative sample data — not a real procurement opportunity">Sample</Badge>;
}

export const inputCls = "h-9 w-full rounded-md border border-line-strong bg-white px-3 text-sm text-ink placeholder:text-muted/70 focus:border-accent-500 focus:outline-none focus:ring-2 focus:ring-accent-500/20 disabled:bg-paper";

export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input className={cn(inputCls, className)} {...props} />;
}
export function Select({ className, ...props }: ComponentProps<"select">) {
  return <select className={cn(inputCls, "pr-8", className)} {...props} />;
}
export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return <textarea className={cn(inputCls, "h-auto min-h-20 py-2", className)} {...props} />;
}
export function Label({ className, ...props }: ComponentProps<"label">) {
  return <label className={cn("mb-1 block text-[13px] font-medium text-ink", className)} {...props} />;
}
export function Field({ label, hint, children, className }: { label: ReactNode; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={className}>
      <Label>{label}</Label>
      {children}
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  );
}

export function PageHeader({ title, description, actions, eyebrow }: { title: ReactNode; description?: ReactNode; actions?: ReactNode; eyebrow?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {eyebrow && <div className="mb-1 text-xs font-medium uppercase tracking-wider text-muted">{eyebrow}</div>}
        <h1 className="text-[22px] font-semibold tracking-tight text-ink">{title}</h1>
        {description && <p className="mt-1 max-w-3xl text-sm text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Stat({ label, value, hint, tone }: { label: string; value: ReactNode; hint?: ReactNode; tone?: "ok" | "warn" | "bad" }) {
  return (
    <Card className="px-4 py-3.5">
      <div className="text-xs font-medium text-muted">{label}</div>
      <div className={cn("tabular mt-1 text-2xl font-semibold tracking-tight", tone === "bad" && "text-bad-700", tone === "warn" && "text-warn-700", tone === "ok" && "text-ok-700")}>{value}</div>
      {hint && <div className="mt-0.5 text-xs text-muted">{hint}</div>}
    </Card>
  );
}

export function EmptyState({ icon, title, description, action }: { icon?: ReactNode; title: string; description?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
      {icon && <div className="mb-3 text-muted">{icon}</div>}
      <div className="text-sm font-semibold text-ink">{title}</div>
      {description && <p className="mt-1 max-w-md text-sm text-muted">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Progress({ value, tone = "navy" }: { value: number; tone?: "navy" | "ok" | "warn" | "bad" }) {
  const c = { navy: "bg-navy-700", ok: "bg-ok-700", warn: "bg-warn-700", bad: "bg-bad-700" }[tone];
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/[.06]" role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}>
      <div className={cn("h-full rounded-full", c)} style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  );
}

export function Notice({ tone = "info", title, children, className }: { tone?: "info" | "warn" | "bad" | "ok" | "sample"; title?: ReactNode; children?: ReactNode; className?: string }) {
  const cls = {
    info: "border-info-700/20 bg-info-50 text-info-700",
    warn: "border-warn-700/25 bg-warn-50 text-warn-700",
    bad: "border-bad-700/25 bg-bad-50 text-bad-700",
    ok: "border-ok-700/20 bg-ok-50 text-ok-700",
    sample: "border-[#e7c96b] bg-[#fffaea] text-[#6b4c00]",
  }[tone];
  return (
    <div className={cn("rounded-md border px-3.5 py-2.5 text-[13px] leading-relaxed", cls, className)}>
      {title && <div className="font-semibold">{title}</div>}
      {children && <div className={title ? "mt-0.5" : ""}>{children}</div>}
    </div>
  );
}

export function Table({ className, ...props }: ComponentProps<"table">) {
  return (
    <div className="w-full overflow-x-auto">
      <table className={cn("w-full border-collapse text-left text-[13px]", className)} {...props} />
    </div>
  );
}
export function Th({ className, ...props }: ComponentProps<"th">) {
  return <th className={cn("border-b border-line bg-paper/60 px-4 py-2 text-[11px] font-semibold uppercase tracking-wider text-muted whitespace-nowrap", className)} {...props} />;
}
export function Td({ className, ...props }: ComponentProps<"td">) {
  return <td className={cn("border-b border-line px-4 py-2.5 align-top", className)} {...props} />;
}

export function Tabs({ items, active }: { items: { href: string; label: string; count?: number }[]; active: string }) {
  return (
    <nav className="-mb-px flex gap-1 overflow-x-auto border-b border-line" aria-label="Sections">
      {items.map((it) => (
        <Link key={it.href} href={it.href} className={cn("whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium transition-colors", active === it.href ? "border-navy-900 text-ink" : "border-transparent text-muted hover:text-ink")}>
          {it.label}
          {it.count !== undefined && <span className="ml-1.5 rounded bg-black/[.05] px-1.5 py-px text-[11px] text-muted tabular">{it.count}</span>}
        </Link>
      ))}
    </nav>
  );
}

export function ScoreRing({ score, size = 56 }: { score: number; size?: number }) {
  const r = size / 2 - 5, c = 2 * Math.PI * r;
  const color = score >= 70 ? "var(--color-ok-700)" : score >= 45 ? "var(--color-warn-700)" : "var(--color-bad-700)";
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} aria-label={`Match score ${score} of 100`}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#eceef1" strokeWidth="5" />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth="5" strokeDasharray={c} strokeDashoffset={c * (1 - score / 100)} strokeLinecap="round" />
      </svg>
      <div className="tabular absolute inset-0 flex items-center justify-center text-sm font-semibold" style={{ color }}>{score}</div>
    </div>
  );
}
