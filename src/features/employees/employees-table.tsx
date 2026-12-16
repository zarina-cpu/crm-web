"use client";

import { Pencil, Search, UserPlus } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useDeferredValue, useMemo, useState } from "react";
import { StatusBadge } from "@/components/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { EmployeeRow, WorkplaceOption } from "@/features/data/queries";
import { STATUSES, type Status } from "@/lib/attendance";
import { cn } from "@/lib/utils";
import { EmployeeFormDialog } from "./employee-form-dialog";
import type { EmployeeFormValues } from "./schema";

const EMPTY: EmployeeFormValues = {
  firstName: "",
  lastName: "",
  position: "",
  departmentId: null,
  workplaceId: null,
  login: "",
  password: "",
  role: "employee",
};

export function EmployeesTable({
  rows,
  canManage,
  currentUserId,
  departments,
  workplaces,
}: {
  rows: EmployeeRow[];
  canManage: boolean;
  currentUserId: string;
  departments: { id: string; ru: string; uz: string }[];
  workplaces: WorkplaceOption[];
}) {
  const t = useTranslations();
  const locale = useLocale() as "ru" | "uz";
  const format = useFormatter();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<Status | "all">("all");
  const [editing, setEditing] = useState<EmployeeFormValues | null>(null);
  const deferredQuery = useDeferredValue(query);

  const filtered = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();
    const text = (e: EmployeeRow) =>
      [e.firstName, e.lastName, e.position, e.department?.[locale], e.login].join(" ").toLowerCase();
    return rows.filter((e) => (status === "all" || e.status === status) && (!q || text(e).includes(q)));
  }, [deferredQuery, locale, rows, status]);

  const since = (iso: string | null) =>
    iso
      ? t("common.since", { time: format.dateTime(new Date(iso), { hour: "2-digit", minute: "2-digit" }) })
      : undefined;
  const detail = (e: EmployeeRow) =>
    e.status === "out" && e.statusReason
      ? [t(`reason.${e.statusReason}`), since(e.statusChangedAt)].filter(Boolean).join(", ")
      : e.status !== "off"
        ? since(e.statusChangedAt)
        : undefined;

  /** Место можно выбрать, если оно свободно или уже принадлежит этому сотруднику. */
  const workplaceOptions = (forEmployeeId?: string) =>
    workplaces.map((w) => {
      const owner = rows.find((r) => r.workplaceId === w.id);
      return {
        id: w.id,
        label: owner && owner.id !== forEmployeeId ? `${w.code} — ${owner.firstName} ${owner.lastName}` : w.code,
        disabled: Boolean(owner && owner.id !== forEmployeeId),
      };
    });

  const openEdit = (e: EmployeeRow) =>
    setEditing({
      id: e.id,
      firstName: e.firstName,
      lastName: e.lastName,
      position: e.position,
      departmentId: e.departmentId,
      workplaceId: e.workplaceId,
      login: e.login ?? "",
      password: "",
      role: e.role ?? "employee",
    });

  return (
    <div className="glass rounded-2xl p-4">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="relative min-w-60 flex-1">
          <Search className="text-muted-foreground absolute top-1/2 left-2.5 size-4 -translate-y-1/2" />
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
        {canManage && (
          <Button onClick={() => setEditing(EMPTY)} className="ml-auto">
            <UserPlus className="size-4" />
            {t("manage.add")}
          </Button>
        )}
      </div>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t("employees.name")}</TableHead>
            <TableHead className="hidden md:table-cell">{t("employees.department")}</TableHead>
            {canManage && <TableHead className="hidden lg:table-cell">{t("employees.login")}</TableHead>}
            <TableHead className="hidden sm:table-cell">{t("common.workplace")}</TableHead>
            <TableHead>{t("employees.status")}</TableHead>
            {canManage && <TableHead className="w-10" aria-label={t("employees.actions")} />}
          </TableRow>
        </TableHeader>
        <TableBody>
          <AnimatePresence initial={false}>
            {filtered.map((e) => (
              <motion.tr
                key={e.id}
                layout
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="hover:bg-muted/50 border-b transition-colors"
              >
                <TableCell>
                  <div className="flex items-center gap-3">
                    <Avatar name={`${e.firstName} ${e.lastName}`} />
                    <div>
                      <div className="font-medium">
                        {e.firstName} {e.lastName}
                        {e.role === "admin" && (
                          <Badge variant="secondary" className="ml-2 align-middle">
                            {t("auth.roles.admin")}
                          </Badge>
                        )}
                      </div>
                      <div className="text-muted-foreground text-xs">
                        {e.position}
                        {e.userId === currentUserId && ` · ${t("manage.you")}`}
                      </div>
                    </div>
                  </div>
                </TableCell>
                <TableCell className="hidden md:table-cell">{e.department?.[locale] ?? "—"}</TableCell>
                {canManage && (
                  <TableCell className="hidden font-mono text-xs lg:table-cell">{e.login ?? "—"}</TableCell>
                )}
                <TableCell className="hidden sm:table-cell">{e.workplaceCode ?? "—"}</TableCell>
                <TableCell>
                  <StatusBadge status={e.status} detail={detail(e)} />
                </TableCell>
                {canManage && (
                  <TableCell>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => openEdit(e)}
                      aria-label={`${t("manage.edit")}: ${e.firstName} ${e.lastName}`}
                      title={t("manage.edit")}
                    >
                      <Pencil className="size-4" />
                    </Button>
                  </TableCell>
                )}
              </motion.tr>
            ))}
          </AnimatePresence>
        </TableBody>
      </Table>
      {filtered.length === 0 && <p className="text-muted-foreground py-8 text-center">{t("common.noData")}</p>}

      {canManage && editing && (
        <EmployeeFormDialog
          open
          onOpenChange={(open) => !open && setEditing(null)}
          initial={editing}
          departments={departments.map((d) => ({ id: d.id, label: d[locale] }))}
          workplaces={workplaceOptions(editing.id)}
        />
      )}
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
    <span className="from-brand to-brand-2 grid size-9 shrink-0 place-items-center rounded-full bg-linear-to-br text-xs font-bold text-white">
      {initials}
    </span>
  );
}
