import type { Metadata } from "next";
import { Manrope } from "next/font/google";
import { notFound } from "next/navigation";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Suspense } from "react";
import { Providers } from "@/components/providers";
import { SiteHeader } from "@/components/site-header";
import { CheckInBanner } from "@/features/attendance/check-in-card";
import { getTodayState } from "@/features/attendance/queries";
import { PhoneTracker } from "@/features/tracking/phone-tracker";
import { getTrackingForEmployee } from "@/features/tracking/service";
import { geofenceEnforced } from "@/lib/geofence-mode";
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

/** Напоминание об отметке прихода на всех страницах, пока сотрудник не нажал «Я пришёл». */
async function CheckInReminder() {
  const user = await getCurrentUser();
  if (!user?.employeeId) return null;
  const state = await getTodayState(user.employeeId);
  if (!state || state.day) return null;
  return <CheckInBanner workplace={state.workplace} geofence={geofenceEnforced()} />;
}

/** Слежение с телефона: только отслеживаемому сотруднику и только пока рабочий день открыт. */
async function TrackingGate() {
  const user = await getCurrentUser();
  if (!user?.employeeId) return null;
  const t = await getTrackingForEmployee(user.employeeId);
  if (!t?.tracked || !t.dayOpen) return null;
  return <PhoneTracker consent={t.consent} />;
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
            <Suspense fallback={null}>
              <CheckInReminder />
            </Suspense>
            <Suspense fallback={null}>
              <TrackingGate />
            </Suspense>
            <main className="flex-1">{children}</main>
            <footer className="text-muted-foreground py-6 text-center text-xs">{t("demo")}</footer>
          </Providers>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
