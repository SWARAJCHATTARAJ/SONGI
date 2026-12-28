import { Skeleton } from "@/components/ui/skeleton";

export default function BuilderLoading() {
  return (
    <div className="flex h-[calc(100vh-4rem)] flex-col gap-4 p-4">
      <Skeleton className="h-14 w-full" />
      <div className="grid flex-1 grid-cols-1 gap-4 lg:grid-cols-[1fr_410px]">
        <Skeleton className="h-full w-full rounded-card" />
        <Skeleton className="h-full w-full rounded-card" />
      </div>
    </div>
  );
}
