"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  FolderKanban,
  LayoutDashboard,
  Settings,
} from "lucide-react";
import { Brand } from "@/components/brand";
import { cn } from "@/lib/utils";

const items = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/projects", label: "Projects", icon: FolderKanban },
  { href: "/system", label: "System", icon: Activity },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function AppSidebar({ email }: { email: string }) {
  const pathname = usePathname();

  return (
    <aside className="flex w-full shrink-0 flex-col border-b bg-sidebar print:hidden lg:h-screen lg:w-56 lg:border-b-0 lg:border-r">
      <div className="hidden h-14 items-center border-b px-4 lg:flex">
        <Brand href="/dashboard" />
      </div>
      <nav
        aria-label="Workspace"
        className="grid grid-cols-2 gap-1 px-2 py-2 sm:grid-cols-4 lg:flex lg:flex-col lg:gap-0.5 lg:overflow-visible lg:py-3"
      >
        {items.map((item) => {
          const active =
            pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex shrink-0 items-center gap-2 rounded-md px-3 py-2 text-[12px] transition-colors lg:text-[13px]",
                active
                  ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
                  : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-foreground"
              )}
            >
              <item.icon className="size-4" aria-hidden />
              {item.label}
            </Link>
          );
        })}
      </nav>
      <div className="mt-auto hidden border-t px-4 py-4 lg:block">
        <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
          <span className="size-1.5 rounded-full bg-success" aria-hidden />
          Pipeline operational
        </div>
        <p className="mt-2 truncate font-mono text-[10px] text-muted-foreground" title={email}>
          {email}
        </p>
        <p className="mt-0.5 font-mono text-[10px] text-muted-foreground/70">
          Vina 1.2.7 · STRING 12.5
        </p>
      </div>
    </aside>
  );
}
