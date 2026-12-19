"use client";

import {
  LogOut,
  Building2,
  ClipboardList,
  FileSpreadsheet,
  Fingerprint,
  LayoutDashboard,
  Map,
  Settings,
  Users,
  Briefcase,
  Crosshair,
} from "lucide-react";
import { motion } from "motion/react";
import { useTranslations } from "next-intl";
import { useTransition } from "react";
import { LocaleSwitcher } from "@/components/locale-switcher";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { Link, usePathname, useRouter } from "@/i18n/navigation";
import { authClient } from "@/lib/auth-client";
import { cn } from "@/lib/utils";

export type HeaderUser = { name: string; role: "admin" | "employee" };

const NAV = [
  { href: "/", key: "home", icon: LayoutDashboard, adminOnly: false },
  { href: "/attendance", key: "attendance", icon: Fingerprint, adminOnly: false },
  { href: "/employees", key: "employees", icon: Users, adminOnly: false },
  { href: "/clients", key: "clients", icon: Briefcase, adminOnly: false },
  { href: "/requests", key: "requests", icon: ClipboardList, adminOnly: false },
  { href: "/office", key: "office", icon: Building2, adminOnly: false },
  { href: "/map", key: "map", icon: Map, adminOnly: true },
  { href: "/track", key: "track", icon: Crosshair, adminOnly: true },
  { href: "/reports", key: "reports", icon: FileSpreadsheet, adminOnly: true },
  { href: "/settings", key: "settings", icon: Settings, adminOnly: true },
] as const;

function UserMenu({ user }: { user: HeaderUser }) {
  const t = useTranslations("auth");
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const signOut = () =>
    startTransition(async () => {
      await authClient.signOut();
      router.replace("/login");
      router.refresh();
    });

  return (
    <div className="flex items-center gap-2">
      <div className="hidden text-right leading-tight sm:block">
        <div className="text-sm font-semibold">{user.name}</div>
        <div className="text-muted-foreground text-xs">{t(`roles.${user.role}`)}</div>
      </div>
      <Button
        variant="ghost"
        size="icon"
        onClick={signOut}
        disabled={pending}
        aria-label={t("logout")}
        title={t("logout")}
      >
        <LogOut className="size-4" />
      </Button>
    </div>
  );
}

/** `user`: null — не вошёл (страница входа), "loading" — ещё проверяем сессию. */
export function SiteHeader({ user }: { user: HeaderUser | null | "loading" }) {
  const t = useTranslations();
  const pathname = usePathname();
  const items = user && user !== "loading" ? NAV.filter((n) => !n.adminOnly || user.role === "admin") : [];
  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

  return (
    <header className="glass sticky top-0 z-40 border-x-0 border-t-0 [view-transition-name:site-header]">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4 sm:px-6">
        <Link href="/" className="font-heading flex items-center gap-2 text-lg font-extrabold tracking-tight">
          <span className="from-brand to-brand-2 shadow-brand/30 grid size-8 place-items-center rounded-xl bg-linear-to-br text-sm text-white shadow-lg">
            O
          </span>
          <span className="text-gradient">{t("app.name")}</span>
        </Link>
        <div className="ml-auto flex items-center gap-2">
          <LocaleSwitcher />
          <ThemeToggle />
          {user && user !== "loading" && <UserMenu user={user} />}
        </div>
      </div>
      {user === "loading" && <div className="mx-auto h-10 max-w-6xl" aria-hidden />}
      {items.length > 0 && (
        <nav aria-label={t("nav.menu")} className="mx-auto max-w-6xl overflow-x-auto px-2 sm:px-4">
          <ul className="flex gap-1 pb-2">
            {items.map(({ href, key, icon: Icon }) => {
              const active = isActive(href);
              return (
                <li key={href} className="relative">
                  <Link
                    href={href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "relative z-10 flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium whitespace-nowrap transition-colors",
                      active ? "text-primary-foreground" : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <Icon className="size-4" />
                    {t(`nav.${key}`)}
                  </Link>
                  {active && (
                    <motion.span
                      layoutId="nav-active"
                      className="bg-primary shadow-primary/30 absolute inset-0 rounded-full shadow-md"
                      transition={{ type: "spring", stiffness: 420, damping: 34 }}
                    />
                  )}
                </li>
              );
            })}
          </ul>
        </nav>
      )}
    </header>
  );
}
