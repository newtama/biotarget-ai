import Link from "next/link";
import { cn } from "@/lib/utils";

export function BrandMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      aria-hidden="true"
      className={cn("size-7", className)}
      fill="none"
    >
      <circle cx="16" cy="16" r="11.5" stroke="currentColor" strokeWidth="1.4" opacity="0.35" />
      <circle cx="16" cy="16" r="6.5" stroke="currentColor" strokeWidth="1.6" />
      <path d="M16 1.5v6M16 24.5v6M1.5 16h6M24.5 16h6" stroke="currentColor" strokeWidth="1.4" />
      <circle cx="16" cy="16" r="2.2" fill="currentColor" />
      <path d="M22.6 9.4l3.2-3.2" stroke="currentColor" strokeWidth="1.4" opacity="0.6" />
    </svg>
  );
}

export function Brand({
  href = "/",
  className,
  compact = false,
}: {
  href?: string;
  className?: string;
  compact?: boolean;
}) {
  return (
    <Link
      href={href}
      className={cn("group flex items-center gap-2.5 text-foreground", className)}
    >
      <span className="flex size-8 items-center justify-center rounded-md border border-primary/25 bg-primary/8 text-primary transition-colors group-hover:bg-primary/12">
        <BrandMark className="size-[18px]" />
      </span>
      {!compact && (
        <span className="flex items-baseline gap-1.5">
          <span className="text-[17px] font-semibold tracking-tight">BioTarget</span>
          <span className="rounded-sm border border-primary/30 px-1 py-px font-mono text-[9px] font-semibold tracking-[0.14em] text-primary">
            AI
          </span>
        </span>
      )}
    </Link>
  );
}
