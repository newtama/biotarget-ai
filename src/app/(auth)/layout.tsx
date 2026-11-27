import Link from "next/link";
import { ArrowLeft, FlaskConical, GitBranch, ShieldCheck } from "lucide-react";
import { Brand } from "@/components/brand";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[1.05fr_0.95fr]">
      <aside className="hidden flex-col justify-between border-r bg-muted/30 p-10 lg:flex">
        <Brand />
        <div className="max-w-md">
          <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-primary">
            Research workspace
          </p>
          <h1 className="mt-3 text-[32px] font-semibold leading-tight tracking-[-0.03em]">
            Evidence first.
            <br />
            Docking last.
          </h1>
          <p className="mt-4 text-[13px] leading-6 text-muted-foreground">
            Every project keeps its inputs, provider versions, parameters and
            outputs together — so a result can be inspected, challenged, and
            reproduced.
          </p>
          <ul className="mt-8 space-y-4">
            {[
              { icon: GitBranch, text: "Identifier mapping with a human review step, not silent guesswork." },
              { icon: FlaskConical, text: "Predictions labelled as predictions, next to their parameters." },
              { icon: ShieldCheck, text: "Private projects, scoped queries, and an audit trail for every action." },
            ].map((item) => (
              <li key={item.text} className="flex gap-3 text-[12px] leading-5 text-muted-foreground">
                <item.icon className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
                {item.text}
              </li>
            ))}
          </ul>
        </div>
        <p className="max-w-sm text-[10px] leading-5 text-muted-foreground">
          Research use only. Computational predictions are exploratory and are not
          experimental evidence. Do not upload identifiable patient data.
        </p>
      </aside>

      <div className="flex flex-col">
        <header className="flex h-14 items-center justify-between px-4 lg:hidden">
          <Brand />
          <Link href="/" className="inline-flex items-center gap-1 text-[12px] text-muted-foreground">
            <ArrowLeft className="size-3.5" aria-hidden /> Back
          </Link>
        </header>
        <main id="main-content" className="flex flex-1 items-center justify-center p-4 sm:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}
