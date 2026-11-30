import { cn } from "@/lib/utils";

export function Logo({ className, inverted }: { className?: string; inverted?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2 font-semibold tracking-tight", inverted ? "text-white" : "text-navy-900", className)}>
      <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden>
        <rect x="2" y="2" width="20" height="20" rx="5" fill={inverted ? "#fff" : "#0b1b33"} />
        <path d="M7 8h10M12 8v9" stroke={inverted ? "#0b1b33" : "#fff"} strokeWidth="2.2" strokeLinecap="round" />
        <circle cx="17" cy="16" r="2" fill="#4a6fa5" />
      </svg>
      <span className="text-[15px]">TenderOS</span>
    </span>
  );
}
