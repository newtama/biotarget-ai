"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const tabs = [
  { segment: "", label: "Overview" },
  { segment: "/data", label: "Data & mapping" },
  { segment: "/evidence", label: "Evidence" },
  { segment: "/structures", label: "Structures" },
  { segment: "/compounds", label: "Compounds" },
  { segment: "/docking", label: "Docking" },
  { segment: "/reports", label: "Reports" },
];

export function ProjectTabs({ projectId }: { projectId: string }) {
  const pathname = usePathname();
  const base = `/projects/${projectId}`;

  return (
    <nav
      aria-label="Project sections"
      className="scrollbar-thin -mb-px flex flex-wrap gap-1 border-b lg:flex-nowrap lg:overflow-x-auto"
    >
      {tabs.map((tab) => {
        const href = `${base}${tab.segment}`;
        const active =
          tab.segment === ""
            ? pathname === base
            : pathname === href || pathname.startsWith(`${href}/`);
        return (
          <Link
            key={tab.label}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "shrink-0 border-b-2 px-3 py-2.5 text-[12px] transition-colors",
              active
                ? "border-primary font-medium text-foreground"
                : "border-transparent text-muted-foreground hover:border-border hover:text-foreground"
            )}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
