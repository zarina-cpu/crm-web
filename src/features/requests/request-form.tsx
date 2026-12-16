"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useRouter } from "@/i18n/navigation";
import { createRequest } from "./actions";
import { REQUEST_STATUSES } from "./rules";
import { type RequestErrorKey, type RequestFormValues, requestFormSchema } from "./schema";

type Option = { id: string; name: string };

export const selectClass =
  "h-9 w-full rounded-lg border border-input bg-background px-2 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50";

export function RequestForm({
  clients,
  assignees,
  defaultDue,
}: {
  clients: Option[];
  assignees: Option[];
  defaultDue: string;
}) {
  const t = useTranslations("requests");
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [formError, setFormError] = useState<string | null>(null);

  const form = useForm<RequestFormValues>({
    resolver: zodResolver(requestFormSchema),
    defaultValues: { clientId: "", description: "", status: "new", assigneeId: null, due: defaultDue },
  });
  const { register, handleSubmit, formState, setError, setValue, control } = form;
  const assigneeId = useWatch({ control, name: "assigneeId" });
  const errorText = (key?: string) => (key ? t(`errors.${key as RequestErrorKey}`) : undefined);

  const onSubmit = (values: RequestFormValues) =>
    startTransition(async () => {
      setFormError(null);
      const result = await createRequest(values);
      if (!result.ok) {
        if (result.field) setError(result.field, { message: result.error });
        else setFormError(t(`errors.${result.error}`));
        return;
      }
      toast.success(t("created", { number: result.number }));
      router.push("/requests");
      router.refresh();
    });

  const field = (name: keyof RequestFormValues, label: string, input: React.ReactNode, hint?: string) => (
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
    <form onSubmit={handleSubmit(onSubmit)} className="glass grid gap-5 rounded-2xl p-5 sm:p-6" noValidate>
      {field(
        "clientId",
        t("client"),
        <select {...register("clientId")} className={selectClass}>
          <option value="">{t("selectClient")}</option>
          {clients.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>,
      )}
      {field(
        "description",
        t("description"),
        <textarea
          {...register("description")}
          rows={4}
          className="border-input bg-background focus-visible:ring-ring/50 w-full rounded-lg border px-3 py-2 text-sm outline-none focus-visible:ring-3"
        />,
        t("descriptionHint"),
      )}
      <div className="grid gap-5 sm:grid-cols-3">
        {field(
          "assigneeId",
          t("assignee"),
          <select
            className={selectClass}
            value={assigneeId ?? ""}
            onChange={(e) => {
              const v = e.target.value || null;
              setValue("assigneeId", v, { shouldValidate: true });
              // Выбрали исполнителя у «Новой» — сразу «Назначена»; сняли — обратно «Новая».
              const status = form.getValues("status");
              if (v && status === "new") setValue("status", "assigned");
              if (!v && status === "assigned") setValue("status", "new");
            }}
          >
            <option value="">{t("unassigned")}</option>
            {assignees.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>,
        )}
        {field(
          "status",
          t("status"),
          <select {...register("status")} className={selectClass}>
            {REQUEST_STATUSES.map((s) => (
              <option key={s} value={s}>
                {t(`statuses.${s}`)}
              </option>
            ))}
          </select>,
        )}
        {field("due", t("due"), <Input {...register("due")} type="date" />)}
      </div>

      {formError && (
        <p role="alert" className="bg-destructive/10 text-destructive rounded-lg px-3 py-2 text-sm">
          {formError}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={() => router.push("/requests")}>
          {t("back")}
        </Button>
        <Button type="submit" disabled={pending}>
          {pending ? t("saving") : t("save")}
        </Button>
      </div>
    </form>
  );
}
