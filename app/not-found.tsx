import { StatusScreen } from "@/components/status-screen";

export default function NotFoundPage() {
  return (
    <StatusScreen
      faceState="sleepy"
      tone="lemon"
      code="404"
      title="Page not found"
      description="This corner of the canvas is empty. Head back to your agents to pick up where you left off."
    />
  );
}
