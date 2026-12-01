import { mergeProps } from "@base-ui/react/merge-props"
import { useRender } from "@base-ui/react/use-render"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"

const badgeVariants = cva(
  "group/badge inline-flex h-6 w-fit shrink-0 items-center justify-center gap-1 overflow-hidden rounded-full border-2 border-outline px-2.5 py-0.5 font-mono text-[11px] font-medium whitespace-nowrap transition-transform focus-visible:ring-[3px] focus-visible:ring-ring [&>svg]:pointer-events-none [&>svg]:size-3!",
  {
    variants: {
      variant: {
        default: "bg-lemon text-ink-dark",
        lemon: "bg-lemon text-ink-dark",
        tangerine: "bg-tangerine text-ink-dark",
        mint: "bg-mint text-ink-dark",
        cream: "bg-cream text-ink-dark",
        secondary: "bg-muted text-foreground",
        destructive: "bg-destructive text-ink-dark",
        outline: "bg-card text-foreground",
        ghost: "border-transparent text-foreground hover:bg-muted",
        link: "border-transparent text-lemon underline-offset-4 hover:underline",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

function Badge({
  className,
  variant = "default",
  render,
  ...props
}: useRender.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return useRender({
    defaultTagName: "span",
    props: mergeProps<"span">(
      {
        className: cn(badgeVariants({ variant }), className),
      },
      props
    ),
    render,
    state: {
      slot: "badge",
      variant,
    },
  })
}

export { Badge, badgeVariants }
