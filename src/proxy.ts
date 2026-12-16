import { getSessionCookie } from "better-auth/cookies";
import { type NextRequest, NextResponse } from "next/server";
import createMiddleware from "next-intl/middleware";
import { routing } from "./i18n/routing";

const intl = createMiddleware(routing);

/**
 * 1) Без входа пускаем только на страницу входа.
 * 2) Выбор языка (next-intl).
 * Это быстрая проверка по cookie; настоящая проверка сессии и роли — на сервере в каждой странице.
 */
export default function proxy(request: NextRequest) {
  const [, first, second] = request.nextUrl.pathname.split("/");
  const hasLocale = (routing.locales as readonly string[]).includes(first);
  const locale = hasLocale ? first : routing.defaultLocale;
  const page = hasLocale ? second : first;

  if (page !== "login" && !getSessionCookie(request)) {
    return NextResponse.redirect(new URL(`/${locale}/login`, request.url));
  }
  return intl(request);
}

export const config = {
  // Все страницы, кроме API, служебных файлов Next.js и файлов с расширением.
  matcher: "/((?!api|_next|_vercel|.*\\..*).*)",
};
