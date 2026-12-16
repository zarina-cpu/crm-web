import { getTranslations, setRequestLocale } from "next-intl/server";
import { Suspense } from "react";
import { PageShell } from "@/components/page-shell";
import { PageSkeleton } from "@/components/page-skeleton";
import { listDepartments, listEmployees, listWorkplaces } from "@/features/data/queries";
import { EmployeesTable } from "@/features/employees/employees-table";
import { requireUser } from "@/lib/session";

async function Content({ locale }: { locale: string }) {
  const user = await requireUser(locale);
  const [rows, departments, workplaces] = await Promise.all([listEmployees(), listDepartments(), listWorkplaces()]);
  const t = await getTranslations("employees");

  return (
    <>
      <p className="-mt-4 mb-4 text-muted-foreground">{t("subtitle", { count: rows.length })}</p>
      <EmployeesTable
        rows={rows}
        canManage={user.role === "admin"}
        currentUserId={user.id}
        departments={departments}
        workplaces={workplaces}
      />
    </>
  );
}

export default async function EmployeesPage({ params }: PageProps<"/[locale]/employees">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("employees");

  return (
    <PageShell title={t("title")}>
      <Suspense fallback={<PageSkeleton />}>
        <Content locale={locale} />
      </Suspense>
    </PageShell>
  );
}
