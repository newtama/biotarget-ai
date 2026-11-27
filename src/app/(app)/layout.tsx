import { AppSidebar } from "@/components/app/app-sidebar";
import { UserProfile } from "@/components/auth/user-profile";
import { Brand } from "@/components/brand";
import { ModeToggle } from "@/components/ui/mode-toggle";
import { Toaster } from "@/components/ui/sonner";
import { requireAuth } from "@/lib/session";
export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await requireAuth();

  return (
    <div className="min-h-screen lg:flex">
      <AppSidebar email={session.user.email} />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 items-center justify-between border-b px-4 print:hidden lg:hidden">
          <Brand href="/dashboard" />
          <div className="flex items-center gap-1.5">
            <ModeToggle />
            <UserProfile
              user={{
                name: session.user.name,
                email: session.user.email,
                image: session.user.image,
              }}
            />
          </div>
        </header>
        <main id="main-content" className="min-w-0 flex-1">
          {children}
        </main>
      </div>
      <Toaster richColors position="top-right" />
    </div>
  );
}
