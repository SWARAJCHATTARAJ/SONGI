import * as React from "react"
import { mergeProps } from "@base-ui/react/merge-props"
import { useRender } from "@base-ui/react/use-render"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"

const bubbleVariants = cva(
  "group/bubble relative flex w-fit max-w-[80%] min-w-0 flex-col gap-1 group-data-[align=end]/message:self-end data-[align=end]:self-end data-[variant=ghost]:max-w-full",
  {
    variants: {
      variant: {
        default:
          "*:data-[slot=bubble-content]:bg-lemon *:data-[slot=bubble-content]:text-ink-dark *:data-[slot=bubble-content]:border-outline *:data-[slot=bubble-content]:shadow-hard-sm",
        cream:
          "*:data-[slot=bubble-content]:bg-cream *:data-[slot=bubble-content]:text-ink-dark *:data-[slot=bubble-content]:border-outline *:data-[slot=bubble-content]:shadow-hard-sm",
        secondary:
          "*:data-[slot=bubble-content]:bg-secondary *:data-[slot=bubble-content]:text-secondary-foreground *:data-[slot=bubble-content]:border-outline",
        muted:
          "*:data-[slot=bubble-content]:bg-cream *:data-[slot=bubble-content]:text-ink-dark *:data-[slot=bubble-content]:border-outline *:data-[slot=bubble-content]:shadow-hard-sm",
        tinted:
          "*:data-[slot=bubble-content]:bg-mint *:data-[slot=bubble-content]:text-ink-dark *:data-[slot=bubble-content]:border-outline",
        outline:
          "*:data-[slot=bubble-content]:border-outline *:data-[slot=bubble-content]:bg-card",
        ghost:
          "border-none *:data-[slot=bubble-content]:rounded-none *:data-[slot=bubble-content]:bg-transparent *:data-[slot=bubble-content]:p-0",
        destructive:
          "*:data-[slot=bubble-content]:bg-destructive *:data-[slot=bubble-content]:text-ink-dark *:data-[slot=bubble-content]:border-outline",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

function Bubble({
  variant = "default",
  align = "start",
  className,
  ...props
}: React.ComponentProps<"div"> &
  VariantProps<typeof bubbleVariants> & {
    align?: "start" | "end"
  }) {
  return (
    <div
      data-slot="bubble"
      data-variant={variant}
      data-align={align}
      className={cn(bubbleVariants({ variant }), className)}
      {...props}
    />
  )
}

function BubbleContent({
  className,
  render,
  ...props
}: useRender.ComponentProps<"div">) {
  return useRender({
    defaultTagName: "div",
    props: mergeProps<"div">(
      {
        className: cn(
          "w-fit max-w-full min-w-0 overflow-hidden rounded-card border-2 border-outline px-3.5 py-2.5 text-sm leading-relaxed wrap-break-word group-data-[align=end]/bubble:self-end [button]:text-left [button,a]:transition-colors [button,a]:outline-none [button,a]:focus-visible:ring-[3px] [button,a]:focus-visible:ring-ring",
          className
        ),
      },
      props
    ),
    render,
    state: {
      slot: "bubble-content",
    },
  })
}

export {
  Bubble,
  BubbleContent,
}
