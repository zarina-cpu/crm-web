import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import type { Status } from "@/lib/attendance";

export const statusColor: Record<Status, string> = {
  in: "var(--status-in)",
  out: "var(--status-out)",
  off: "var(--status-off)",
};

/** Статус показываем и цветом, и текстом (доступность). */
export function StatusBadge({ status, detail, className }: { status: Status; detail?: string; className?: string }) {
  const t = useTranslations("status");
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap",
        className,
      )}
      style={{
        borderColor: `color-mix(in oklch, ${statusColor[status]} 45%, transparent)`,
        backgroundColor: `color-mix(in oklch, ${statusColor[status]} 14%, transparent)`,
      }}
    >
      <StatusDot status={status} />
      {t(status)}
      {detail && <span className="text-muted-foreground">· {detail}</span>}
    </span>
  );
}

export function StatusDot({ status, className }: { status: Status; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("size-2 shrink-0 rounded-full", className)}
      style={{
        backgroundColor: statusColor[status],
        animation: status === "in" ? "status-pulse 1.8s ease-out infinite" : undefined,
      }}
    />
  );
}
