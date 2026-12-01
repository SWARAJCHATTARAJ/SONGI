import { Suspense } from "react";
import { Spinner } from "@/components/ui/spinner";
import { BuilderPageContent } from "@/modules/agents/components/builder-page-content";

async function BuilderLoader({
  params,
}: {
  params: Promise<{ agentid: string }>;
}) {
  const { agentid } = await params;
  return <BuilderPageContent agentId={agentid} />;
}

export default function AgentBuilderPage({
  params,
}: {
  params: Promise<{ agentid: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex h-[calc(100vh-3.5rem)] items-center justify-center">
          <Spinner className="size-6" />
        </div>
      }
    >
      <BuilderLoader params={params} />
    </Suspense>
  );
}
