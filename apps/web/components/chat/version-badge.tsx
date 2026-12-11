import { cn } from "@/lib/cn";

interface VersionBadgeProps {
  version: number;
  className?: string;
}

export function VersionBadge({ version, className }: VersionBadgeProps) {
  if (version <= 1) return null;

  return (
    <span
      className={cn(
        "shrink-0 select-none rounded-full border border-border-lighter px-1.5 py-px text-[10px] font-medium text-foreground-lighter",
        className,
      )}
    >
      v{version}
    </span>
  );
}
