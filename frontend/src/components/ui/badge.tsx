import * as React from "react"

export interface BadgeProps extends React.HTMLAttributes<HTMLDivElement> {
    variant?: 'default' | 'secondary' | 'outline' | 'destructive'
}

function Badge({ className, variant = 'default', ...props }: BadgeProps) {
    const variants = {
        default: "bg-primary-100 text-primary-800",
        secondary: "bg-gray-100 text-gray-700",
        outline: "border border-gray-300 text-gray-700",
        destructive: "bg-red-100 text-red-800",
    }

    return (
        <div
            className={`inline-flex items-center gap-1 whitespace-nowrap rounded px-1.5 py-0.5 text-xs font-medium ${/\bbg-/.test(className ?? '') ? '' : variants[variant]} ${className || ''}`}
            {...props}
        />
    )
}

export { Badge }
