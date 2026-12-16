"use client";

import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { usePathname, useRouter } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { REQUEST_STATUSES } from "./rules";
import { selectClass } from "./request-form";

/** Фильтры живут в адресе страницы (?status=…&assignee=…): ссылкой можно поделиться. */
export function RequestFilters({
  assignees,
  showAssignee,
}: {
  assignees: { id: string; name: string }[];
  showAssignee: boolean;
}) {
  const t = useTranslations("requests");
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const status = params.get("status") ?? "";
  const assignee = params.get("assignee") ?? "";

  const set = (key: string, value: string) => {
    // Берём актуальный адрес из браузера: при быстрых кликах переход мог ещё не дойти до этого рендера.
    const next = new URLSearchParams(window.location.search);
    if (value) next.set(key, value);
    else next.delete(key);
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname);
  };

  const chip = (value: string, label: string) => (
    <button
      key={value || "all"}
      type="button"
      aria-pressed={status === value}
      onClick={() => set("status", value)}
      className={cn(
        "rounded-full border px-3 py-1 text-sm transition-colors",
        status === value ? "border-primary bg-primary text-primary-foreground" : "bg-background hover:bg-muted",
      )}
    >
      {label}
    </button>
  );

  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label={t("filterStatus")}>
      {chip("", t("all"))}
      {REQUEST_STATUSES.map((s) => chip(s, t(`statuses.${s}`)))}
      {showAssignee && (
        <select
          aria-label={t("filterAssignee")}
          value={assignee}
          onChange={(e) => set("assignee", e.target.value)}
          className={cn(selectClass, "ml-auto w-auto min-w-48")}
        >
          <option value="">
            {t("filterAssignee")}: {t("all")}
          </option>
          <option value="none">{t("noAssignee")}</option>
          {assignees.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
      )}
      {(status || assignee) && (
        <button
          type="button"
          onClick={() => router.replace(pathname)}
          className="text-primary text-sm underline-offset-4 hover:underline"
        >
          {t("reset")}
        </button>
      )}
    </div>
  );
}
