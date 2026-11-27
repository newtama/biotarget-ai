"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { deleteAccountAction } from "@/lib/actions/account";

export function DeleteAccount({ email }: { email: string }) {
  const [confirm, setConfirm] = useState("");
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  return (
    <div className="rounded-md border border-destructive/30 bg-destructive/5 p-4">
      <h2 className="text-[13px] font-semibold text-destructive">Delete account</h2>
      <p className="mt-1 text-[11px] leading-5 text-muted-foreground">
        This removes the account and every project, asset, run and report it owns. It cannot be
        undone. Type <span className="font-mono text-foreground">{email}</span> to confirm.
      </p>
      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        <Input
          value={confirm}
          onChange={(event) => setConfirm(event.target.value)}
          placeholder={email}
          aria-label="Type your email to confirm account deletion"
          className="h-8 font-mono text-[11px]"
        />
        <Button
          variant="destructive"
          size="sm"
          disabled={confirm !== email || pending}
          onClick={() => {
            startTransition(async () => {
              await deleteAccountAction();
              toast.success("Account deleted");
              router.replace("/");
            });
          }}
        >
          {pending ? <Loader2 className="mr-1.5 size-3.5 animate-spin" aria-hidden /> : <Trash2 className="mr-1.5 size-3.5" aria-hidden />}
          Delete account
        </Button>
      </div>
    </div>
  );
}
