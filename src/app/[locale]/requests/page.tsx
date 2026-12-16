import { MapPin, Plus } from "lucide-react";
import { getFormatter, getTranslations, setRequestLocale } from "next-intl/server";
import { Suspense } from "react";
import { PageShell } from "@/components/page-shell";
import { PageSkeleton } from "@/components/page-skeleton";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { listAssignees, listRequests } from "@/features/data/queries";
import { RequestControls } from "@/features/requests/request-controls";
import { RequestFilters } from "@/features/requests/request-filters";
import { REQUEST_STATUSES, type RequestStatus } from "@/features/requests/rules";
import { Link } from "@/i18n/navigation";
import { requireUser } from "@/lib/session";
import { z } from "zod";

const statusTone: Record<RequestStatus, string> = {
  new: "bg-sky-500/15 text-sky-700 dark:text-sky-300",
  assigned: "bg-violet-500/15 text-violet-700 dark:text-violet-300",
  in_progress: "bg-amber-500/20 text-amber-800 dark:text-amber-300",
  done: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
};

async function Content({
  locale,
  searchParams,
}: {
  locale: string;
  searchParams: PageProps<"/[locale]/requests">["searchParams"];
}) {
  const user = await requireUser(locale);
  const t = await getTranslations("requests");
  const format = await getFormatter();
  const isAdmin = user.role === "admin";

  // Параметры адреса не доверяем: неподходящие значения просто игнорируются.
  const raw = await searchParams;
  const status = z.enum(REQUEST_STATUSES).safeParse(raw.status);
  const assignee = z.union([z.uuid(), z.literal("none")]).safeParse(raw.assignee);
  const [rows, assignees] = await Promise.all([
    listRequests(user, {
      status: status.success ? status.data : undefined,
      assigneeId: assignee.success ? assignee.data : undefined,
    }),
    isAdmin ? listAssignees() : Promise.resolve([]),
  ]);
  const now = new Date();

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <RequestFilters assignees={assignees} showAssignee={isAdmin} />
        </div>
        {isAdmin && (
          <Link href="/requests/new" className={buttonVariants()}>
            <Plus className="size-4" />
            {t("add")}
          </Link>
        )}
      </div>
      <p className="text-muted-foreground text-sm" aria-live="polite">
        {t("found", { count: rows.length })}
      </p>

      {rows.length === 0 ? (
        <p className="glass text-muted-foreground rounded-2xl p-6">{t("empty")}</p>
      ) : (
        <div className="glass rounded-2xl p-4">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("number")}</TableHead>
                <TableHead>{t("description")}</TableHead>
                <TableHead className="hidden md:table-cell">{t("assignee")}</TableHead>
                <TableHead className="hidden sm:table-cell">{t("due")}</TableHead>
                <TableHead>{t("status")}</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => {
                const overdue = r.dueAt !== null && r.status !== "done" && new Date(r.dueAt) < now;
                return (
                  <TableRow key={r.id}>
                    <TableCell className="text-muted-foreground font-mono">#{r.number}</TableCell>
                    <TableCell className="max-w-xs whitespace-normal">
                      <div className="font-medium">{r.title}</div>
                      <div className="text-muted-foreground text-xs">{r.clientName}</div>
                      {r.clientAddress && (
                        <div className="text-muted-foreground mt-0.5 flex items-center gap-1 text-xs">
                          <MapPin className="size-3" />
                          {r.clientAddress}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="hidden md:table-cell">{r.assignee ?? "—"}</TableCell>
                    <TableCell className="hidden sm:table-cell">
                      {r.dueAt ? format.dateTime(new Date(r.dueAt), { day: "2-digit", month: "short" }) : "—"}
                      {overdue && <span className="text-destructive ml-1 text-xs font-medium">{t("overdue")}</span>}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className={statusTone[r.status]}>
                        {t(`statuses.${r.status}`)}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <RequestControls
                        id={r.id}
                        number={r.number}
                        status={r.status}
                        assigneeId={r.assigneeId}
                        assignees={assignees}
                        isAdmin={isAdmin}
                      />
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}

export default async function RequestsPage({ params, searchParams }: PageProps<"/[locale]/requests">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("requests");

  return (
    <PageShell title={t("title")} subtitle={t("subtitle")}>
      <Suspense fallback={<PageSkeleton />}>
        <Content locale={locale} searchParams={searchParams} />
      </Suspense>
    </PageShell>
  );
}
