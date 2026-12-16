"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { KeyRound, LogIn, User } from "lucide-react";
import { motion } from "motion/react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useRouter } from "@/i18n/navigation";
import { authClient } from "@/lib/auth-client";

const schema = z.object({
  username: z.string().trim().min(1),
  password: z.string().min(1),
});
type Values = z.infer<typeof schema>;

export function LoginForm() {
  const t = useTranslations("auth");
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const { register, handleSubmit, formState } = useForm<Values>({ resolver: zodResolver(schema) });

  async function onSubmit(values: Values) {
    setError(null);
    const { error } = await authClient.signIn.username({
      username: values.username.toLowerCase(),
      password: values.password,
    });
    if (error) {
      setError(error.status === 429 ? t("tooMany") : t("error"));
      return;
    }
    router.replace("/");
    router.refresh();
  }

  return (
    <motion.form
      onSubmit={handleSubmit(onSubmit)}
      initial={{ opacity: 0, y: 24, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ type: "spring", stiffness: 220, damping: 24 }}
      className="glass shadow-brand/10 w-full max-w-sm rounded-3xl p-7 shadow-2xl"
      noValidate
    >
      <h1 className="font-heading text-3xl font-extrabold tracking-tight">
        <span className="text-gradient">{t("title")}</span>
      </h1>
      <p className="text-muted-foreground mt-1 text-sm">{t("subtitle")}</p>

      <label className="mt-6 grid gap-1.5 text-sm font-medium">
        {t("login")}
        <span className="relative">
          <User className="text-muted-foreground absolute top-1/2 left-2.5 size-4 -translate-y-1/2" />
          <Input
            {...register("username")}
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            className="h-11 pl-8"
            aria-invalid={Boolean(formState.errors.username)}
          />
        </span>
      </label>
      <label className="mt-4 grid gap-1.5 text-sm font-medium">
        {t("password")}
        <span className="relative">
          <KeyRound className="text-muted-foreground absolute top-1/2 left-2.5 size-4 -translate-y-1/2" />
          <Input
            {...register("password")}
            type="password"
            autoComplete="current-password"
            className="h-11 pl-8"
            aria-invalid={Boolean(formState.errors.password)}
          />
        </span>
      </label>

      {error && (
        <motion.p
          role="alert"
          initial={{ opacity: 0, x: -8 }}
          animate={{ opacity: 1, x: [0, -6, 6, -3, 3, 0] }}
          className="bg-destructive/10 text-destructive mt-4 rounded-lg px-3 py-2 text-sm"
        >
          {error}
        </motion.p>
      )}

      <Button
        type="submit"
        size="lg"
        disabled={formState.isSubmitting}
        className="mt-6 h-11 w-full rounded-xl text-base"
      >
        <LogIn className="size-4" />
        {formState.isSubmitting ? t("submitting") : t("submit")}
      </Button>
    </motion.form>
  );
}
