import { Suspense } from "react";
import { Logo } from "@/components/logo";
import { Card, CardContent } from "@/components/ui/card";
import { Spinner } from "@/components/ui/spinner";
import { requireUnauth } from "@/modules/auth/actions";
import { InteractiveLoginFace } from "@/modules/auth/components/interactive-login-face";
import { SignInForm } from "@/modules/auth/components/sign-in-form";

type LoginSearchParams = Promise<{ error?: string }>;

async function LoginContent({
  searchParams,
}: {
  searchParams: LoginSearchParams;
}) {
  await requireUnauth();
  const { error } = await searchParams;

  return (
    <div className="flex w-full max-w-md flex-col items-center gap-8 py-8">
      <div className="flex flex-col items-center gap-5 text-center">
        <Logo showLabel size={36} href="/" />
        <InteractiveLoginFace />
        <h1 className="text-3xl tracking-tight">Sign in to Songi</h1>
        <p className="max-w-sm text-sm text-muted-foreground">
          Use your GitHub account to open your workspace.
        </p>
      </div>

      <Card className="w-full border-[3px] shadow-hard-lg">
        <CardContent className="flex flex-col gap-3">
          {error && (
            <p role="alert" className="text-center text-sm text-destructive">
              Sign-in didn&apos;t finish. Please try again.
            </p>
          )}
          <SignInForm />
        </CardContent>
      </Card>
    </div>
  );
}

export default function SignInPage({
  searchParams,
}: {
  searchParams: LoginSearchParams;
}) {
  return (
    <Suspense fallback={<Spinner className="size-6" />}>
      <LoginContent searchParams={searchParams} />
    </Suspense>
  );
}
