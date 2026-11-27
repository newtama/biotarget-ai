import { headers } from "next/headers"
import { redirect } from "next/navigation"
import { SignInButton } from "@/components/auth/sign-in-button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { auth } from "@/lib/auth"

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ reset?: string }>
}) {
  const session = await auth.api.getSession({ headers: await headers() })

  if (session) {
    redirect("/dashboard")
  }

  const { reset } = await searchParams

  return (
    <Card className="w-full max-w-md">
      <CardHeader className="space-y-1 text-center">
        <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
          Sign in
        </p>
        <CardTitle className="text-2xl">Welcome back</CardTitle>
        <CardDescription>
          Continue to your evidence workspace
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col items-center">
        {reset === "success" && (
          <p className="mb-4 text-sm text-success">
            Password reset successfully. Please sign in with your new password.
          </p>
        )}
        <SignInButton />
      </CardContent>
    </Card>
  )
}
