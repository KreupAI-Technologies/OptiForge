import * as React from "react"
import { cva } from "class-variance-authority"

import { cn } from "@/lib/utils"

export type ButtonVariant = 'default' | 'outline' | 'ghost' | 'link' | 'destructive'
export type ButtonSize = 'default' | 'sm' | 'lg' | 'icon'

export interface ButtonProps
    extends React.ButtonHTMLAttributes<HTMLButtonElement> {
    variant?: ButtonVariant
    size?: ButtonSize
}

/** The look of a button, for links that act as one: <Link className={buttonVariants()}>. */
const buttonVariants = cva(
    "inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded text-sm font-medium disabled:cursor-not-allowed disabled:opacity-50 [&_svg]:h-4 [&_svg]:w-4 [&_svg]:shrink-0",
    {
        variants: {
            variant: {
                default: "of-btn-solid bg-primary-600 text-white hover:bg-primary-700",
                outline: "of-btn-outline border border-gray-300 bg-white text-gray-800 hover:bg-gray-100",
                ghost: "text-gray-700 hover:bg-gray-100 hover:text-gray-900",
                link: "text-primary-700 underline-offset-4 hover:underline",
                destructive: "of-btn-solid bg-red-600 text-white hover:bg-red-700",
            },
            size: {
                default: "h-8 px-3",
                sm: "h-7 px-2.5 text-[13px]",
                lg: "h-10 px-5",
                icon: "h-8 w-8",
            },
        },
        defaultVariants: { variant: "default", size: "default" },
    },
)

/** The look of a link or button with a heading and a line of text in it, such as a tile that opens a page. */
const cardLink =
    "rounded-lg border border-gray-200 bg-white px-3 py-2 text-left hover:border-primary-300 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50 [&_svg]:h-4 [&_svg]:w-4 [&_svg]:shrink-0"

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
    ({ className, variant, size, ...props }, ref) => (
        <button ref={ref} className={cn(buttonVariants({ variant, size }), className)} {...props} />
    )
)
Button.displayName = "Button"

export { Button, buttonVariants, cardLink }
