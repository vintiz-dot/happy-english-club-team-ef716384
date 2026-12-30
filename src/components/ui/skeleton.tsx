import { cn } from "@/lib/utils";
import { useIvory } from "@/hooks/useIvory";

function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  const ivory = useIvory();
  return (
    <div
      className={cn(
        ivory ? "hec-skeleton rounded-hec-sm bg-hec-sunken" : "hec-placeholder rounded-md bg-muted",
        className,
      )}
      {...props}
    />
  );
}

export { Skeleton };
