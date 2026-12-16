import "server-only";
import { headers } from "next/headers";
import { cache } from "react";
import { redirect } from "@/i18n/navigation";
import { auth, type Role } from "./auth";

export type CurrentUser = {
  id: string;
  name: string;
  username: string;
  role: Role;
  employeeId: string | null;
};

/** Текущий пользователь или null. Одна проверка на запрос (React cache). */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const result = await auth.api.getSession({ headers: await headers() });
  if (!result) return null;
  const u = result.user as typeof result.user & { username?: string | null; role?: string; employeeId?: string | null };
  return {
    id: u.id,
    name: u.name,
    username: u.username ?? "",
    role: u.role === "admin" ? "admin" : "employee",
    employeeId: u.employeeId ?? null,
  };
});

/** Пускаем только вошедших; иначе — на страницу входа. */
export async function requireUser(locale: string): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect({ href: "/login", locale });
  return user!;
}

/** Только для админа; сотрудника возвращаем на главную. */
export async function requireAdmin(locale: string): Promise<CurrentUser> {
  const user = await requireUser(locale);
  if (user.role !== "admin") redirect({ href: "/?denied=1", locale });
  return user;
}

export const isAdmin = (user: CurrentUser | null) => user?.role === "admin";
