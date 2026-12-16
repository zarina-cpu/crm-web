"use client";

import { Search } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useLocale, useTranslations } from "next-intl";
import { useDeferredValue, useMemo, useState } from "react";
import { StatusBadge } from "@/components/status-badge";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { departmentName, employees, pick, type DemoEmployee } from "@/data/demo";
import { STATUSES, type Status } from "@/lib/attendance";
import { cn } from "@/lib/utils";

export function EmployeesTable() {
  const t = useTranslations();
  const locale = useLocale();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<Status | "all">("all");
  const deferredQuery = useDeferredValue(query);

  const rows = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();
    const text = (e: DemoEmployee) =>
      [pick(e.name, locale), pick(e.position, locale), pick(departmentName[e.department], locale)].join(" ").toLowerCase();
    return employees.filter((e) => (status === "all" || e.status === status) && (!q || text(e).includes(q)));
  }, [deferredQuery, locale, status]);

  const detail = (e: DemoEmployee) =>
    e.status === "out" && e.reason
      ? `${t(`reason.${e.reason}`)}, ${t("common.since", { time: e.since! })}`
      : e.since
        ? t("common.since", { time: e.since })
        : undefined;

  return (
    <div className="glass rounded-2xl p-4">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="relative min-w-60 flex-1">
          <Search className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("employees.searchPlaceholder")}
            aria-label={t("common.search")}
            className="pl-8"
          />
        </div>
        <div className="flex flex-wrap gap-1">
          {(["all", ...STATUSES] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setStatus(s)}
              aria-pressed={status === s}
              className={cn(
                "rounded-full border px-3 py-1 text-sm transition-colors",
                status === s ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted",
              )}
            >
              {s === "all" ? t("common.all") : t(`status.${s}`)}
            </button>
          ))}
        </div>
      </div>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t("employees.name")}</TableHead>
            <TableHead className="hidden md:table-cell">{t("employees.department")}</TableHead>
            <TableHead className="hidden lg:table-cell">{t("employees.phone")}</TableHead>
            <TableHead className="hidden sm:table-cell">{t("common.workplace")}</TableHead>
            <TableHead>{t("employees.status")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <AnimatePresence initial={false}>
            {rows.map((e) => (
              <motion.tr
                key={e.id}
                layout
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="border-b transition-colors hover:bg-muted/50"
              >
                <TableCell>
                  <div className="flex items-center gap-3">
                    <Avatar name={pick(e.name, locale)} />
                    <div>
                      <div className="font-medium">{pick(e.name, locale)}</div>
                      <div className="text-xs text-muted-foreground">{pick(e.position, locale)}</div>
                    </div>
                  </div>
                </TableCell>
                <TableCell className="hidden md:table-cell">{pick(departmentName[e.department], locale)}</TableCell>
                <TableCell className="hidden font-mono text-xs lg:table-cell">{e.phone}</TableCell>
                <TableCell className="hidden sm:table-cell">{e.workplace ?? "—"}</TableCell>
                <TableCell>
                  <StatusBadge status={e.status} detail={detail(e)} />
                </TableCell>
              </motion.tr>
            ))}
          </AnimatePresence>
        </TableBody>
      </Table>
      {rows.length === 0 && <p className="py-8 text-center text-muted-foreground">{t("common.noData")}</p>}
    </div>
  );
}

export function Avatar({ name }: { name: string }) {
  const initials = name
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2);
  return (
    <span className="grid size-9 shrink-0 place-items-center rounded-full bg-linear-to-br from-brand to-brand-2 text-xs font-bold text-white">
      {initials}
    </span>
  );
}
