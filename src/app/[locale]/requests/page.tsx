import { getFormatter, getTranslations, setRequestLocale } from "next-intl/server";
import { PageShell } from "@/components/page-shell";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { clientById, employeeById, pick, requests } from "@/data/demo";

const priorityStyle = {
  low: "text-muted-foreground",
  normal: "",
  high: "font-semibold text-destructive",
} as const;

export default async function RequestsPage({ params }: PageProps<"/[locale]/requests">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("requests");
  const format = await getFormatter();
  const rows = [...requests].sort((a, b) => b.number - a.number);

  return (
    <PageShell title={t("title")} subtitle={t("subtitle")}>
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
            {rows.map((r) => {
              const assignee = employeeById(r.assigneeId);
              return (
                <TableRow key={r.id}>
                  <TableCell className="font-mono text-muted-foreground">#{r.number}</TableCell>
                  <TableCell>
                    <div className="font-medium">{pick(r.title, locale)}</div>
                    <div className="text-xs text-muted-foreground">{clientById(r.clientId)?.name}</div>
                  </TableCell>
                  <TableCell className="hidden md:table-cell">{assignee ? pick(assignee.name, locale) : "—"}</TableCell>
                  <TableCell className="hidden sm:table-cell">
                    {format.dateTime(new Date(`${r.due}T12:00:00+05:00`), { day: "2-digit", month: "short" })}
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
              );
            })}
          </TableBody>
        </Table>
      </div>
    </PageShell>
  );
}
