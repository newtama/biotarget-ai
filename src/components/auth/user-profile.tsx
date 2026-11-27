"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Activity, LayoutDashboard, LogOut, Settings } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { signOut } from "@/lib/auth-client";

export interface SessionUser {
  name: string;
  email: string;
  image?: string | null | undefined;
}

export function UserProfile({ user }: { user: SessionUser | null }) {
  const router = useRouter();
  const detailsRef = useRef<HTMLDetailsElement>(null);
  const close = () => detailsRef.current?.removeAttribute("open");

  useEffect(() => {
    if (!user) return;
    const onPointerDown = (event: PointerEvent) => {
      const element = detailsRef.current;
      if (element && !element.contains(event.target as Node)) {
        element.removeAttribute("open");
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [user]);

  if (!user) {
    return (
      <div className="flex items-center gap-1.5">
        <Button asChild variant="ghost" size="sm" className="hidden sm:inline-flex">
          <Link href="/login">Sign in</Link>
        </Button>
        <Button asChild size="sm">
          <Link href="/register">Start a project</Link>
        </Button>
      </div>
    );
  }

  const handleSignOut = async () => {
    close();
    await signOut();
    router.replace("/");
    router.refresh();
  };

  const initials = (user.name || user.email || "U").slice(0, 2).toUpperCase();

  return (
    <details ref={detailsRef} className="group relative">
      <summary className="flex size-8 cursor-pointer list-none items-center justify-center rounded-full outline-none transition-opacity hover:opacity-80 focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
        <Avatar className="size-8">
          <AvatarImage src={user.image || ""} alt="" referrerPolicy="no-referrer" />
          <AvatarFallback className="text-[11px]">{initials}</AvatarFallback>
        </Avatar>
        <span className="sr-only">Account menu</span>
      </summary>
      <div className="absolute right-0 z-50 mt-1.5 w-60 rounded-md border bg-popover p-1 text-popover-foreground shadow-lg">
        <div className="px-2 py-1.5">
          <p className="text-sm font-medium leading-none">{user.name}</p>
          <p className="mt-1 text-xs leading-none text-muted-foreground">{user.email}</p>
        </div>
        <div className="my-1 h-px bg-border" />
        <Link
          href="/dashboard"
          onClick={close}
          className="flex items-center rounded-sm px-2 py-1.5 text-sm hover:bg-accent hover:text-accent-foreground"
        >
          <LayoutDashboard className="mr-2 size-4" /> Dashboard
        </Link>
        <Link
          href="/settings"
          onClick={close}
          className="flex items-center rounded-sm px-2 py-1.5 text-sm hover:bg-accent hover:text-accent-foreground"
        >
          <Settings className="mr-2 size-4" /> Settings
        </Link>
        <Link
          href="/system"
          onClick={close}
          className="flex items-center rounded-sm px-2 py-1.5 text-sm hover:bg-accent hover:text-accent-foreground"
        >
          <Activity className="mr-2 size-4" /> System
        </Link>
        <div className="my-1 h-px bg-border" />
        <button
          type="button"
          onClick={handleSignOut}
          className="flex w-full items-center rounded-sm px-2 py-1.5 text-left text-sm text-destructive hover:bg-destructive/10"
        >
          <LogOut className="mr-2 size-4" /> Log out
        </button>
      </div>
    </details>
  );
}
