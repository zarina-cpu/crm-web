"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useRouter } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { saveEmployee } from "./actions";
import { type EmployeeErrorKey, type EmployeeFormValues, employeeFormSchema } from "./schema";

export type Option = { id: string; label: string; disabled?: boolean };

const selectClass =
  "h-9 w-full rounded-lg border border-input bg-background px-2 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50";

export function EmployeeFormDialog({
  open,
  onOpenChange,
  initial,
  departments,
  workplaces,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initial: EmployeeFormValues;
  departments: Option[];
  workplaces: Option[];
}) {
  const t = useTranslations("manage");
  const tRoles = useTranslations("auth.roles");
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [formError, setFormError] = useState<string | null>(null);
  const isEdit = Boolean(initial.id);

  const form = useForm<EmployeeFormValues>({
    resolver: zodResolver(employeeFormSchema),
    values: initial,
  });
  const { register, handleSubmit, formState, setError } = form;
  const errorText = (key?: string) => (key ? t(`errors.${key as EmployeeErrorKey}`) : undefined);

  const onSubmit = (values: EmployeeFormValues) =>
    startTransition(async () => {
      setFormError(null);
      const result = await saveEmployee(values);
      if (!result.ok) {
        if (result.field) setError(result.field, { message: result.error });
        else setFormError(t(`errors.${result.error}`));
        return;
      }
      toast.success(isEdit ? t("updated") : t("created"));
      onOpenChange(false);
      router.refresh();
    });

  const field = (name: keyof EmployeeFormValues, label: string, input: React.ReactNode, hint?: string) => (
    <label className="grid gap-1.5 text-sm font-medium">
      {label}
      {input}
      {formState.errors[name] ? (
        <span className="text-destructive text-xs font-normal">{errorText(formState.errors[name]?.message)}</span>
      ) : (
        hint && <span className="text-muted-foreground text-xs font-normal">{hint}</span>
      )}
    </label>
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4">
          <DialogHeader>
            <DialogTitle>{isEdit ? t("editTitle") : t("addTitle")}</DialogTitle>
            <DialogDescription>{t("passwordHint")}</DialogDescription>
          </DialogHeader>

          <div className="grid gap-3 sm:grid-cols-2">
            {field("firstName", t("firstName"), <Input {...register("firstName")} autoComplete="off" />)}
            {field("lastName", t("lastName"), <Input {...register("lastName")} autoComplete="off" />)}
          </div>
          {field("position", t("position"), <Input {...register("position")} autoComplete="off" />)}
          <div className="grid gap-3 sm:grid-cols-2">
            {field(
              "departmentId",
              t("department"),
              <select {...register("departmentId", { setValueAs: (v) => v || null })} className={selectClass}>
                <option value="">—</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.label}
                  </option>
                ))}
              </select>,
            )}
            {field(
              "workplaceId",
              t("workplace"),
              <select {...register("workplaceId", { setValueAs: (v) => v || null })} className={selectClass}>
                <option value="">{t("noWorkplace")}</option>
                {workplaces.map((w) => (
                  <option key={w.id} value={w.id} disabled={w.disabled}>
                    {w.label}
                  </option>
                ))}
              </select>,
            )}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {field(
              "login",
              t("login"),
              <Input {...register("login")} autoComplete="off" autoCapitalize="none" spellCheck={false} />,
              t("loginHint"),
            )}
            {field(
              "role",
              t("role"),
              <select {...register("role")} className={selectClass}>
                <option value="employee">{tRoles("employee")}</option>
                <option value="admin">{tRoles("admin")}</option>
              </select>,
            )}
          </div>
          {field(
            "password",
            isEdit ? t("passwordReset") : t("passwordNew"),
            <Input {...register("password")} type="password" autoComplete="new-password" />,
          )}

          {formError && (
            <p role="alert" className="bg-destructive/10 text-destructive rounded-lg px-3 py-2 text-sm">
              {formError}
            </p>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {t("cancel")}
            </Button>
            <Button type="submit" disabled={pending} className={cn(pending && "animate-pulse")}>
              {pending ? t("saving") : t("save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
