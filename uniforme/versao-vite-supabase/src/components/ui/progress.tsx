import { cn } from "@/lib/utils";

export function Progress({ value, className, cor = "bg-marca-grafite" }: { value: number; className?: string; cor?: string }) {
  return (
    <div className={cn("h-2 w-full overflow-hidden rounded-full bg-muted", className)}>
      <div className={cn("h-full transition-all", cor)} style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  );
}
