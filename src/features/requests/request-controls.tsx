"use client";

import { useTranslations } from "next-intl";
import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useRouter } from "@/i18n/navigation";
import { assignRequest, setRequestStatus } from "./actions";
import { selectClass } from "./request-form";
import { REQUEST_STATUSES, type RequestStatus } from "./rules";

type Props = {
  id: string;
  number: number;
  status: RequestStatus;
  assigneeId: string | null;
  assignees: { id: string; name: string }[];
  isAdmin: boolean;
};

/** Назначение исполнителя и смена статуса прямо в списке. Админ — всё; исполнитель — шаг вперёд. */
export function RequestControls({ id, number, status, assigneeId, assignees, isAdmin }: Props) {
  const t = useTranslations("requests");
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const run = (action: () => ReturnType<typeof assignRequest>) =>
    startTransition(async () => {
      const result = await action();
      if (!result.ok) toast.error(t(`errors.${result.error}`));
      else toast.success(t("updated"));
      router.refresh();
    });

  if (!isAdmin) {
    const next = status === "assigned" ? "in_progress" : status === "in_progress" ? "done" : null;
    if (!next) return null;
    return (
      <Button size="sm" disabled={pending} onClick={() => run(() => setRequestStatus(id, next))}>
        {next === "in_progress" ? t("takeWork") : t("markDone")}
      </Button>
    );
  }

  return (
    <div className="flex flex-wrap justify-end gap-2">
      <select
        aria-label={t("assignLabel", { number })}
        disabled={pending}
        value={assigneeId ?? ""}
        onChange={(e) => run(() => assignRequest(id, e.target.value || null))}
        className={`${selectClass} w-44`}
      >
        <option value="">{t("unassigned")}</option>
        {assignees.map((a) => (
          <option key={a.id} value={a.id}>
            {a.name}
          </option>
        ))}
      </select>
      <select
        aria-label={t("statusLabel", { number })}
        disabled={pending}
        value={status}
        onChange={(e) => run(() => setRequestStatus(id, e.target.value as RequestStatus))}
        className={`${selectClass} w-36`}
      >
        {REQUEST_STATUSES.map((s) => (
          <option key={s} value={s}>
            {t(`statuses.${s}`)}
          </option>
        ))}
      </select>
    </div>
  );
}
