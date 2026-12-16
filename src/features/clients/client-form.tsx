"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PlacesMap } from "@/features/map/places-map";
import { useRouter } from "@/i18n/navigation";
import { createClient } from "./actions";
import { type ClientErrorKey, type ClientFormInput, clientFormSchema } from "./schema";

export function ClientForm() {
  const t = useTranslations("clients");
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [formError, setFormError] = useState<string | null>(null);

  const form = useForm<ClientFormInput>({
    resolver: zodResolver(clientFormSchema),
    defaultValues: { name: "", phone: "+998 ", address: "" },
  });
  const { register, handleSubmit, formState, setValue, setError, control } = form;
  const lat = useWatch({ control, name: "lat" }) ?? null;
  const lng = useWatch({ control, name: "lng" }) ?? null;
  const errorText = (key?: string) => (key ? t(`errors.${key as ClientErrorKey}`) : undefined);

  const onSubmit = (values: ClientFormInput) =>
    startTransition(async () => {
      setFormError(null);
      const result = await createClient(values);
      if (!result.ok) {
        if (result.field) setError(result.field, { message: result.error });
        else setFormError(t(`errors.${result.error}`));
        return;
      }
      toast.success(t("created"));
      router.push("/clients");
      router.refresh();
    });

  const field = (name: keyof ClientFormInput, label: string, hint: string, input: React.ReactNode) => (
    <label className="grid gap-1.5 text-sm font-medium">
      {label}
      {input}
      {formState.errors[name] ? (
        <span className="text-destructive text-xs font-normal">{errorText(formState.errors[name]?.message)}</span>
      ) : (
        <span className="text-muted-foreground text-xs font-normal">{hint}</span>
      )}
    </label>
  );

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="glass grid gap-5 rounded-2xl p-5 sm:p-6" noValidate>
      <div className="grid gap-5 sm:grid-cols-2">
        {field("name", t("name"), "Bahor Media", <Input {...register("name")} autoComplete="off" />)}
        {field("phone", t("phone"), t("phoneHint"), <Input {...register("phone")} type="tel" inputMode="tel" />)}
      </div>
      {field("address", t("address"), t("addressHint"), <Input {...register("address")} autoComplete="off" />)}

      <div className="grid gap-2">
        <h2 className="text-sm font-medium">{t("pickTitle")}</h2>
        <PlacesMap
          picker={{
            lat,
            lng,
            onChange: (la, ln) => {
              setValue("lat", la, { shouldValidate: true });
              setValue("lng", ln, { shouldValidate: true });
            },
          }}
        />
        <p className="text-muted-foreground text-xs" data-testid="coordinates">
          {lat !== null && lng !== null ? t("coordinates", { lat, lng }) : t("noPoint")}
        </p>
        {(formState.errors.lat || formState.errors.lng) && (
          <p className="text-destructive text-xs">{t("errors.location")}</p>
        )}
        <p className="text-muted-foreground text-xs">{t("pickHint")}</p>
      </div>

      {formError && (
        <p role="alert" className="bg-destructive/10 text-destructive rounded-lg px-3 py-2 text-sm">
          {formError}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={() => router.push("/clients")}>
          {t("back")}
        </Button>
        <Button type="submit" disabled={pending}>
          {pending ? t("saving") : t("save")}
        </Button>
      </div>
    </form>
  );
}
