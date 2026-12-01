import { Skeleton } from "@/components/ui/skeleton";

export default function NewAgentLoading() {
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-7 px-4 py-8 sm:px-6">
      <div className="flex items-center gap-3">
        <Skeleton className="size-9" />
        <div className="space-y-2">
          <Skeleton className="h-8 w-40" />
          <Skeleton className="h-4 w-64" />
        </div>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <Skeleton key={i} className="h-36 w-full rounded-card" />
        ))}
      </div>
      <Skeleton className="h-52 w-full rounded-card" />
    </div>
  );
}
