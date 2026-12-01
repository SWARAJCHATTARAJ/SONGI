"use client";

import { useTransition } from "react";
import { GithubIcon } from "@hugeicons/core-free-icons";
import { AppIcon } from "@/components/app-icon";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { signIn } from "@/modules/auth/actions";

export function SignInForm() {
  const [isPending, startTransition] = useTransition();

  return (
    <form
      action={() => {
        startTransition(async () => {
          await signIn();
        });
      }}
      className="flex flex-col gap-3"
    >
      <Button
        type="submit"
        size="lg"
        className="w-full"
        disabled={isPending}
      >
        {isPending ? (
          <Spinner className="size-4" />
        ) : (
          <AppIcon icon={GithubIcon} className="size-4" />
        )}
        Continue with GitHub
      </Button>
    </form>
  );
}
