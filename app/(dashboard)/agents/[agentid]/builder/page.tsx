import { Suspense } from "react";
import { BuilderPageContent } from "@/modules/agents/components/builder-page-content";
import BuilderLoading from "./loading";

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
    <Suspense fallback={<BuilderLoading />}>
      <BuilderLoader params={params} />
    </Suspense>
  );
}
