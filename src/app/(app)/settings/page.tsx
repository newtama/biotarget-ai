import Link from "next/link";
import { ExternalLink, ShieldCheck, User } from "lucide-react";
import { PageHeader, SectionHeading } from "@/components/research/page";
import { DeleteAccount } from "@/components/settings/delete-account";
import { Button } from "@/components/ui/button";
import { ModeToggle } from "@/components/ui/mode-toggle";
import { formatDate } from "@/lib/format";
import { requireAuth } from "@/lib/session";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const session = await requireAuth();

  return (
    <div className="mx-auto max-w-3xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <PageHeader
        eyebrow="Account"
        title="Settings"
        description="Your account, appearance and data controls. Research content lives inside each project."
      />

      <div className="mt-6 space-y-6">
        <section className="rounded-md border bg-card p-5">
          <div className="flex items-center gap-2">
            <User className="size-4 text-primary" aria-hidden />
            <SectionHeading title="Profile" description="Managed by Better Auth" />
          </div>
          <dl className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <dt className="font-mono text-[9px] uppercase tracking-[0.12em] text-muted-foreground">Name</dt>
              <dd className="mt-0.5 text-[13px]">{session.user.name}</dd>
            </div>
            <div>
              <dt className="font-mono text-[9px] uppercase tracking-[0.12em] text-muted-foreground">Email</dt>
              <dd className="mt-0.5 font-mono text-[12px]">{session.user.email}</dd>
            </div>
            <div>
              <dt className="font-mono text-[9px] uppercase tracking-[0.12em] text-muted-foreground">Email verified</dt>
              <dd className="mt-0.5 text-[13px]">{session.user.emailVerified ? "Yes" : "Not required for this deployment"}</dd>
            </div>
            <div>
              <dt className="font-mono text-[9px] uppercase tracking-[0.12em] text-muted-foreground">Member since</dt>
              <dd className="mt-0.5 text-[13px]">{formatDate(session.user.createdAt)}</dd>
            </div>
          </dl>
          <div className="mt-4 flex flex-wrap gap-2 border-t pt-4">
            <Button asChild variant="outline" size="sm">
              <Link href="/forgot-password">Change password</Link>
            </Button>
            <Button asChild variant="ghost" size="sm">
              <Link href="/system">System status</Link>
            </Button>
          </div>
        </section>

        <section className="rounded-md border bg-card p-5">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="text-[13px] font-semibold">Appearance</h2>
              <p className="mt-0.5 text-[11px] text-muted-foreground">Light, dark or system. The report always prints on white.</p>
            </div>
            <ModeToggle />
          </div>
        </section>

        <section className="rounded-md border bg-card p-5">
          <div className="flex items-center gap-2">
            <ShieldCheck className="size-4 text-primary" aria-hidden />
            <h2 className="text-[13px] font-semibold">Data &amp; privacy</h2>
          </div>
          <ul className="mt-3 space-y-2 text-[11px] leading-5 text-muted-foreground">
            <li>Project data is private to your account. Cross-project access is denied server-side.</li>
            <li>Research artefacts are stored privately and served only after an ownership check.</li>
            <li>Only public, de-identified data may be uploaded. No patient-identifiable data.</li>
            <li>No analytics or advertising trackers are installed; the only cookie is the session cookie.</li>
          </ul>
          <div className="mt-3 flex flex-wrap gap-3 text-[11px]">
            <Link href="/privacy" className="text-primary underline decoration-primary/30 underline-offset-2">Privacy notice</Link>
            <Link href="/terms" className="text-primary underline decoration-primary/30 underline-offset-2">Terms of use</Link>
            <a href="https://github.com/leonvanzyl/agentic-coding-starter-kit" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-muted-foreground hover:text-primary">
              Built on the Agentic Coding Starter Kit <ExternalLink className="size-2.5" aria-hidden />
            </a>
          </div>
        </section>

        <DeleteAccount email={session.user.email} />
      </div>
    </div>
  );
}
