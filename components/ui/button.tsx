import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"

const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center rounded-control border-2 border-outline bg-clip-padding text-sm font-medium whitespace-nowrap transition-transform outline-none select-none focus-visible:ring-[3px] focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-[3px] aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default:
          "bg-lemon text-ink-dark shadow-hard-sm hover:bg-lemon/90 active:translate-x-[3px] active:translate-y-[3px] active:shadow-none",
        tangerine:
          "bg-tangerine text-ink-dark shadow-hard-sm hover:bg-tangerine/90 active:translate-x-[3px] active:translate-y-[3px] active:shadow-none",
        mint:
          "bg-mint text-ink-dark shadow-hard-sm hover:bg-mint/90 active:translate-x-[3px] active:translate-y-[3px] active:shadow-none",
        outline:
          "bg-card text-foreground shadow-hard-sm hover:bg-muted active:translate-x-[3px] active:translate-y-[3px] active:shadow-none",
        secondary:
          "bg-secondary text-secondary-foreground shadow-hard-sm hover:bg-muted active:translate-x-[3px] active:translate-y-[3px] active:shadow-none",
        ghost:
          "border-transparent shadow-none hover:bg-muted hover:text-foreground",
        destructive:
          "bg-destructive text-ink-dark shadow-hard-sm hover:bg-destructive/90 active:translate-x-[3px] active:translate-y-[3px] active:shadow-none",
        link: "border-transparent shadow-none text-lemon underline-offset-4 hover:underline",
      },
      size: {
        default:
          "h-9 gap-1.5 px-3.5 has-data-[icon=inline-end]:pr-2.5 has-data-[icon=inline-start]:pl-2.5",
        xs: "h-7 gap-1 rounded-control px-2.5 text-xs [&_svg:not([class*='size-'])]:size-3.5",
        sm: "h-8 gap-1.5 rounded-control px-3 text-xs [&_svg:not([class*='size-'])]:size-3.5",
        lg: "h-11 gap-2 px-5 text-base",
        icon: "size-9",
        "icon-xs": "size-7 rounded-control [&_svg:not([class*='size-'])]:size-3.5",
        "icon-sm": "size-8 rounded-control",
        "icon-lg": "size-11",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
