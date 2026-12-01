import { Suspense } from "react";
import { Logo } from "@/components/logo";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Spinner } from "@/components/ui/spinner";
import { requireUnauth } from "@/modules/auth/actions";
import { InteractiveLoginFace } from "@/modules/auth/components/interactive-login-face";
import { SignInForm } from "@/modules/auth/components/sign-in-form";

async function LoginContent() {
  await requireUnauth();

  return (
    <div className="flex w-full max-w-md flex-col items-center gap-8 py-8">
      <div className="flex flex-col items-center gap-5 text-center">
        <Logo showLabel size={36} href="/login" />
        <InteractiveLoginFace />
        <h1 className="text-4xl leading-[0.98] font-extrabold tracking-tight lowercase sm:text-5xl">
          build agents that feel like friends.
        </h1>
        <p className="max-w-sm text-sm text-muted-foreground sm:text-base">
          Wire up visual workflows, connect your favorite tools, and test them live.
        </p>
      </div>

      <Card className="w-full border-[3px] shadow-hard-lg">
        <CardHeader className="text-center">
          <CardTitle className="text-lg">Jump right in</CardTitle>
          <CardDescription>
            Sign in with your GitHub account to open your workspace.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <SignInForm />
        </CardContent>
      </Card>
    </div>
  );
}

export default function SignInPage() {
  return (
    <Suspense fallback={<Spinner className="size-6" />}>
      <LoginContent />
    </Suspense>
  );
}
