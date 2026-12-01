import { StatusScreen } from "@/components/status-screen";

export default function AgentBuilderNotFound() {
  return (
    <StatusScreen
      faceState="sleepy"
      tone="mint"
      code="404"
      title="Agent not found"
      description="This agent does not exist or belongs to someone else."
    />
  );
}
