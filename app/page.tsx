import { Suspense } from "react";
import { redirect } from "next/navigation";
import { requireAuth } from "@/modules/auth/actions";

async function HomeRedirect() {
  await requireAuth();
  return redirect("/agents");
}

export default function HomePage() {
  return (
    <Suspense fallback={null}>
      <HomeRedirect />
    </Suspense>
  );
}
