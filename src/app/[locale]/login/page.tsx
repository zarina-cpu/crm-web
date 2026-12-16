import { getTranslations, setRequestLocale } from "next-intl/server";
import { Suspense } from "react";
import { LoginForm } from "@/features/auth/login-form";
import { redirect } from "@/i18n/navigation";
import { getCurrentUser } from "@/lib/session";

export async function generateMetadata({ params }: PageProps<"/[locale]/login">) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "auth" });
  return { title: t("title") };
}

/** Кто уже вошёл — сразу на главную. */
async function AlreadySignedIn({ locale }: { locale: string }) {
  if (await getCurrentUser()) redirect({ href: "/", locale });
  return null;
}

export default async function LoginPage({ params }: PageProps<"/[locale]/login">) {
  const { locale } = await params;
  setRequestLocale(locale);

  return (
    <div className="grid min-h-[70vh] place-items-center px-4 py-10">
      <Suspense>
        <AlreadySignedIn locale={locale} />
      </Suspense>
      <LoginForm />
    </div>
  );
}
