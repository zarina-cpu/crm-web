import type { Metadata } from "next";
import { Manrope } from "next/font/google";
import { notFound } from "next/navigation";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Suspense } from "react";
import { Providers } from "@/components/providers";
import { SiteHeader } from "@/components/site-header";
import { getCurrentUser } from "@/lib/session";
import { routing } from "@/i18n/routing";
import "../globals.css";

const manrope = Manrope({
  variable: "--font-manrope",
  subsets: ["latin", "cyrillic"],
});

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: LayoutProps<"/[locale]">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "app" });
  return { title: { default: t("name"), template: `%s · ${t("name")}` }, description: t("description") };
}

/** Шапка с пользователем: читает сессию, поэтому внутри Suspense (Cache Components). */
async function HeaderWithUser() {
  const user = await getCurrentUser();
  return <SiteHeader user={user ? { name: user.name, role: user.role } : null} />;
}

export default async function LocaleLayout({ children, params }: LayoutProps<"/[locale]">) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "app" });

  return (
    <html lang={locale} suppressHydrationWarning className={`${manrope.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <NextIntlClientProvider>
          <Providers>
            <Suspense fallback={<SiteHeader user="loading" />}>
              <HeaderWithUser />
            </Suspense>
            <main className="flex-1">{children}</main>
            <footer className="text-muted-foreground py-6 text-center text-xs">{t("demo")}</footer>
          </Providers>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
