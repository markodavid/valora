import Link from "next/link";
import { cx } from "@/lib/format";

export function LogoMark({ tone = "dark" }: { tone?: "dark" | "light" }) {
  return (
    <span
      className={cx(
        "grid h-9 w-9 shrink-0 place-items-center rounded-[11px] shadow-sm",
        tone === "light" ? "bg-white text-brand-950" : "bg-brand-900 text-white",
      )}
    >
      <svg viewBox="0 0 24 24" className="h-[19px] w-[19px]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M3 11.2 12 4l9 7.2" />
        <path d="M5.5 9.8v9.7h13V9.8" />
        <path d="M9.2 17v-3.3" />
        <path d="M12 17v-6" className="text-amber-400" stroke="#fbbf24" />
        <path d="M14.8 17v-2" />
      </svg>
    </span>
  );
}

export function Logo({ compact = false, light = false, href = "/" }: { compact?: boolean; light?: boolean; href?: string }) {
  return (
    <Link href={href} className="inline-flex items-center gap-2.5" aria-label="Valora, inicio">
      <LogoMark tone={light ? "light" : "dark"} />
      {!compact && (
        <span className={cx("font-display text-[21px] font-extrabold leading-none tracking-tight", light ? "text-white" : "text-brand-950")}>
          Valora<span className="text-amber-500">.</span>
        </span>
      )}
    </Link>
  );
}
