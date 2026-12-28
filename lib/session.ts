import "server-only";

import { headers } from "next/headers";
import { fail, type ActionResult } from "@/lib/action-result";
import { auth } from "@/lib/auth";

export async function getSessionUserId(): Promise<string | null> {
  const session = await auth.api.getSession({ headers: await headers() });
  return session?.user?.id ?? null;
}

/**
 * Runs a server action for the signed-in user. Anything thrown becomes an
 * INTERNAL result so the client always gets the same shape back.
 */
export async function withUser<T>(
  fallbackError: string,
  run: (userId: string) => Promise<ActionResult<T>>
): Promise<ActionResult<T>> {
  try {
    const userId = await getSessionUserId();
    if (!userId) return fail("UNAUTHORIZED", "Unauthorized");
    return await run(userId);
  } catch (error) {
    return fail(
      "INTERNAL",
      error instanceof Error ? error.message : fallbackError
    );
  }
}
