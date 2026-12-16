"use client";

import {
  Building2,
  ClipboardList,
  FileSpreadsheet,
  Fingerprint,
  LayoutDashboard,
  Map,
  Settings,
  Users,
  Briefcase,
} from "lucide-react";
import { motion } from "motion/react";
import { useTranslations } from "next-intl";
import { LocaleSwitcher } from "@/components/locale-switcher";
import { ThemeToggle } from "@/components/theme-toggle";
import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/", key: "home", icon: LayoutDashboard },
  { href: "/attendance", key: "attendance", icon: Fingerprint },
  { href: "/employees", key: "employees", icon: Users },
  { href: "/clients", key: "clients", icon: Briefcase },
  { href: "/requests", key: "requests", icon: ClipboardList },
  { href: "/office", key: "office", icon: Building2 },
  { href: "/map", key: "map", icon: Map },
  { href: "/reports", key: "reports", icon: FileSpreadsheet },
  { href: "/settings", key: "settings", icon: Settings },
] as const;

export function SiteHeader() {
  const t = useTranslations();
  const pathname = usePathname();
  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

  return (
    <header className="glass sticky top-0 z-40 border-x-0 border-t-0 [view-transition-name:site-header]">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2 font-heading text-lg font-extrabold tracking-tight">
          <span className="grid size-8 place-items-center rounded-xl bg-linear-to-br from-brand to-brand-2 text-sm text-white shadow-lg shadow-brand/30">
            O
          </span>
          <span className="text-gradient">{t("app.name")}</span>
        </Link>
        <div className="ml-auto flex items-center gap-2">
          <LocaleSwitcher />
          <ThemeToggle />
        </div>
      </div>
      <nav aria-label={t("nav.menu")} className="mx-auto max-w-6xl overflow-x-auto px-2 sm:px-4">
        <ul className="flex gap-1 pb-2">
          {NAV.map(({ href, key, icon: Icon }) => {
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
                    className="absolute inset-0 rounded-full bg-primary shadow-md shadow-primary/30"
                    transition={{ type: "spring", stiffness: 420, damping: 34 }}
                  />
                )}
              </li>
            );
          })}
        </ul>
      </nav>
    </header>
  );
}
