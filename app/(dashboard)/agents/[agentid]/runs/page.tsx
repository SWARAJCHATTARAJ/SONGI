import { Suspense } from "react";
import { Spinner } from "@/components/ui/spinner";
import { RunsPageContent } from "@/modules/agents/components/runs-page-content";

async function RunsLoader({
  params,
}: {
  params: Promise<{ agentid: string }>;
}) {
  const { agentid } = await params;
  return <RunsPageContent agentId={agentid} />;
}

export default function AgentRunsPage({
  params,
}: {
  params: Promise<{ agentid: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center py-24">
          <Spinner className="size-6" />
        </div>
      }
    >
      <RunsLoader params={params} />
    </Suspense>
  );
}
