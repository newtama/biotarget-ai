"use client";

import { UserProfile } from "@/components/auth/user-profile";
import { useMounted } from "@/hooks/use-mounted";
import { useSession } from "@/lib/auth-client";

/**
 * Client-side account state keeps the marketing pages static. The first client
 * render matches the server placeholder, so there is no hydration mismatch.
 */
export function HeaderAccount() {
  const { data: session, isPending } = useSession();
  const mounted = useMounted();

  if (!mounted || isPending) {
    return <div className="size-8 animate-pulse rounded-full bg-muted" aria-hidden />;
  }

  return (
    <UserProfile
      user={
        session
          ? {
              name: session.user.name,
              email: session.user.email,
              image: session.user.image,
            }
          : null
      }
    />
  );
}
