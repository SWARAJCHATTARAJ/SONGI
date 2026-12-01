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
import { SignInForm } from "@/modules/auth/components/sign-in-form";

async function LoginContent() {
  await requireUnauth();

  return (
    <Card className="w-full max-w-sm">
      <CardHeader className="text-center">
        <div className="mb-2 flex justify-center">
          <Logo showLabel={false} href="/login" />
        </div>
        <CardTitle>Welcome to Songi</CardTitle>
        <CardDescription>
          Sign in with GitHub to build and test AI agents
        </CardDescription>
      </CardHeader>
      <CardContent>
        <SignInForm />
      </CardContent>
    </Card>
  );
}

export default function SignInPage() {
  return (
    <div className="flex min-h-full flex-1 items-center justify-center bg-background px-4 py-16">
      <Suspense fallback={<Spinner className="size-6" />}>
        <LoginContent />
      </Suspense>
    </div>
  );
}
