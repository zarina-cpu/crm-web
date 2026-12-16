import { getFormatter, getTranslations, setRequestLocale } from "next-intl/server";
import { Suspense } from "react";
import { PageShell } from "@/components/page-shell";
import { PageSkeleton } from "@/components/page-skeleton";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { listRequests } from "@/features/data/queries";
import { requireUser } from "@/lib/session";

const priorityStyle = {
  low: "text-muted-foreground",
  normal: "",
  high: "font-semibold text-destructive",
} as const;

async function Content({ locale }: { locale: string }) {
  const user = await requireUser(locale);
  const t = await getTranslations("requests");
  const format = await getFormatter();
  const rows = await listRequests(user);

  if (rows.length === 0) return <p className="glass rounded-2xl p-6 text-muted-foreground">{t("empty")}</p>;

  return (
    <div className="glass rounded-2xl p-4">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t("number")}</TableHead>
            <TableHead>{t("title")}</TableHead>
            <TableHead className="hidden md:table-cell">{t("assignee")}</TableHead>
            <TableHead className="hidden sm:table-cell">{t("due")}</TableHead>
            <TableHead className="hidden lg:table-cell">{t("priority")}</TableHead>
            <TableHead />
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => (
            <TableRow key={r.id}>
              <TableCell className="font-mono text-muted-foreground">#{r.number}</TableCell>
              <TableCell>
                <div className="font-medium">{r.title}</div>
                <div className="text-xs text-muted-foreground">{r.clientName}</div>
              </TableCell>
              <TableCell className="hidden md:table-cell">{r.assignee ?? "—"}</TableCell>
              <TableCell className="hidden sm:table-cell">
                {r.dueAt ? format.dateTime(new Date(r.dueAt), { day: "2-digit", month: "short" }) : "—"}
              </TableCell>
              <TableCell className={`hidden lg:table-cell ${priorityStyle[r.priority]}`}>
                {t(`priorities.${r.priority}`)}
              </TableCell>
              <TableCell className="text-right">
                <Badge variant={r.status === "done" || r.status === "cancelled" ? "outline" : "default"}>
                  {t(`statuses.${r.status}`)}
                </Badge>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

export default async function RequestsPage({ params }: PageProps<"/[locale]/requests">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("requests");

  return (
    <PageShell title={t("title")} subtitle={t("subtitle")}>
      <Suspense fallback={<PageSkeleton />}>
        <Content locale={locale} />
      </Suspense>
    </PageShell>
  );
}
