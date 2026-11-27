import Link from "next/link";
import { HeaderAccount } from "@/components/auth/header-account";
import { Brand } from "@/components/brand";
import { ModeToggle } from "@/components/ui/mode-toggle";

const links = [
  { href: "/methods", label: "Methods" },
  { href: "/demo", label: "COX-2 demo" },
  { href: "/about", label: "About" },
];

export function SiteHeader() {
  return (
    <>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:border focus:bg-background focus:px-4 focus:py-2"
      >
        Skip to main content
      </a>
      <header className="sticky top-0 z-40 border-b border-border/80 bg-background/85 backdrop-blur-md print:hidden">
        <nav
          aria-label="Main navigation"
          className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6"
        >
          <div className="flex items-center gap-7">
            <Brand />
            <div className="hidden items-center gap-5 md:flex">
              {links.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className="text-[13px] text-muted-foreground transition-colors hover:text-foreground"
                >
                  {link.label}
                </Link>
              ))}
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <ModeToggle />
            <HeaderAccount />
          </div>
        </nav>
        <div className="scrollbar-thin flex items-center gap-4 overflow-x-auto border-t border-border/60 px-4 py-2 md:hidden">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="shrink-0 text-[11px] text-muted-foreground hover:text-foreground"
            >
              {link.label}
            </Link>
          ))}
        </div>
      </header>
    </>
  );
}
