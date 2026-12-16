import { getTranslations, setRequestLocale } from "next-intl/server";
import { PageShell } from "@/components/page-shell";
import { employees } from "@/data/demo";
import { EmployeesTable } from "@/features/employees/employees-table";

export default async function EmployeesPage({ params }: PageProps<"/[locale]/employees">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("employees");

  return (
    <PageShell title={t("title")} subtitle={t("subtitle", { count: employees.length })}>
      <EmployeesTable />
    </PageShell>
  );
}
