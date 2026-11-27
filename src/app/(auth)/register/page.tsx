import { headers } from "next/headers"
import { redirect } from "next/navigation"
import { SignUpForm } from "@/components/auth/sign-up-form"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { auth } from "@/lib/auth"

export default async function RegisterPage() {
  const session = await auth.api.getSession({ headers: await headers() })

  if (session) {
    redirect("/dashboard")
  }

  return (
    <Card className="w-full max-w-md">
      <CardHeader className="space-y-1 text-center">
        <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
          New workspace
        </p>
        <CardTitle className="text-2xl">Create an account</CardTitle>
        <CardDescription>
          Set up a private project in under a minute
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col items-center">
        <SignUpForm />
      </CardContent>
    </Card>
  )
}
