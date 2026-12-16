"use client";

import { Download, FileSpreadsheet } from "lucide-react";
import { motion } from "motion/react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export function ReportForm({ defaultFrom, defaultTo }: { defaultFrom: string; defaultTo: string }) {
  const t = useTranslations("reports");
  const locale = useLocale();
  const [from, setFrom] = useState(defaultFrom);
  const [to, setTo] = useState(defaultTo);
  const valid = Boolean(from && to && from <= to);
  const href = `/api/reports/attendance?${new URLSearchParams({ from, to, locale })}`;

  return (
    <div className="glass max-w-xl rounded-3xl p-6">
      <motion.div
        initial={{ rotate: -8, scale: 0.8, opacity: 0 }}
        animate={{ rotate: 0, scale: 1, opacity: 1 }}
        transition={{ type: "spring", stiffness: 200, damping: 14 }}
        className="mb-5 grid size-14 place-items-center rounded-2xl bg-linear-to-br from-emerald-500 to-teal-500 text-white shadow-lg"
      >
        <FileSpreadsheet className="size-7" />
      </motion.div>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="grid gap-1.5 text-sm font-medium">
          {t("from")}
          <Input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label className="grid gap-1.5 text-sm font-medium">
          {t("to")}
          <Input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} />
        </label>
      </div>
      <a
        href={valid ? href : undefined}
        aria-disabled={!valid}
        download
        className={cn(
          buttonVariants({ size: "lg" }),
          "mt-6 h-12 w-full rounded-xl text-base",
          !valid && "pointer-events-none opacity-50",
        )}
      >
        <Download className="size-5" />
        {t("download")}
      </a>
      <p className="text-muted-foreground mt-3 text-sm">{t("sheets")}</p>
    </div>
  );
}
