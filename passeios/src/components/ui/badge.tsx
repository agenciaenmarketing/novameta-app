import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva("inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium whitespace-nowrap", {
  variants: {
    variant: {
      default: "border-transparent bg-primary text-white",
      outline: "text-foreground",
      cinza: "border-transparent bg-muted text-muted-foreground",
      verde: "border-transparent bg-green-100 text-green-800",
      amarelo: "border-transparent bg-marca-laranja/15 text-[#8a5a00]",
      vermelho: "border-transparent bg-red-100 text-red-800",
      azul: "border-transparent bg-marca-roxo/10 text-marca-roxo",
      marca: "border-transparent bg-marca-amarelo text-marca-grafite",
    },
  },
  defaultVariants: { variant: "default" },
});

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
