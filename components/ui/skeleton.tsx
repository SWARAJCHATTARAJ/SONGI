import { cn } from "cn"

function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      className={cn("animate-pulse rounded-control border-2 border-outline/40 bg-muted motion-reduce:animate-none", className)}
      {...props}
    />
  )
}

export { Skeleton }
