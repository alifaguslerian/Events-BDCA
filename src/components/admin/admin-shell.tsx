"use client";

import {
  ArrowUpRight,
  CalendarDays,
  FileClock,
  LayoutDashboard,
  LogOut,
  Menu,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import * as React from "react";
import type { UserRole } from "@/db/schema";
import { authClient } from "@/lib/auth-client";
import { cn } from "@/lib/utils";

interface AdminShellProps {
  user: {
    name: string;
    email: string;
    role: UserRole;
  };
  children: React.ReactNode;
}

const NAV_ITEMS = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard, exact: true },
  { href: "/admin/events", label: "Events", icon: CalendarDays, exact: false },
  {
    href: "/admin/participants",
    label: "Participants",
    icon: Users,
    exact: false,
  },
] as const;

const SUPER_ADMIN_NAV_ITEMS = [
  {
    href: "/admin/users",
    label: "Akun Panitia",
    icon: ShieldCheck,
    exact: false,
  },
  {
    href: "/admin/audit-logs",
    label: "Audit Log",
    icon: FileClock,
    exact: false,
  },
] as const;

export function AdminShell({ user, children }: AdminShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [isLoggingOut, setIsLoggingOut] = React.useState(false);

  const roleLabel = user.role === "SUPER_ADMIN" ? "Super Admin" : "Panitia";

  function isActive(href: string, exact: boolean): boolean {
    if (exact) {
      return pathname === href;
    }
    return pathname === href || pathname.startsWith(`${href}/`);
  }

  async function handleSignOut() {
    setIsLoggingOut(true);
    try {
      await authClient.signOut();
      router.replace("/admin/login");
      router.refresh();
    } finally {
      setIsLoggingOut(false);
    }
  }

  return (
    <div className="flex min-h-dvh bg-[#f7faff] text-[var(--ink)]">
      <a href="#main-content" className="skip-link">
        Loncat ke konten utama
      </a>
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-[var(--line)] bg-white lg:flex">
        <div className="flex h-16 items-center gap-2.5 border-b border-[var(--line)] px-5">
          <Image
            src="/assets/logo-emblem.webp"
            alt="Logo BDCA"
            width={28}
            height={28}
            className="h-7 w-7 shrink-0 object-contain"
          />
          <div className="min-w-0">
            <p className="font-display text-sm font-extrabold tracking-[-0.02em] text-[var(--ink)]">
              BDCA Admin
            </p>
            <p className="truncate text-[11px] text-[var(--muted-ink)]">
              Event &amp; Retention Hub
            </p>
          </div>
        </div>

        <nav aria-label="Navigasi admin" className="flex-1 space-y-1 p-3">
          {NAV_ITEMS.map((item) => {
            const active = isActive(item.href, item.exact);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                prefetch={true}
                className={cn(
                  "flex min-h-[44px] items-center gap-3 rounded-lg px-3.5 text-sm font-semibold transition-colors",
                  active
                    ? "bg-[var(--surface-tinted)] text-[var(--accent-deep)]"
                    : "text-[var(--muted-ink)] hover:bg-[#f7faff] hover:text-[var(--ink)]",
                )}
              >
                <Icon
                  className={cn(
                    "h-4 w-4 shrink-0",
                    active
                      ? "text-[var(--accent-brand)]"
                      : "text-[var(--muted-ink)]",
                  )}
                  aria-hidden="true"
                />
                <span>{item.label}</span>
              </Link>
            );
          })}

          {user.role === "SUPER_ADMIN" ? (
            <div className="space-y-1 pt-4">
              <p className="px-3.5 pb-1 text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--muted-ink)]">
                Super Admin
              </p>
              {SUPER_ADMIN_NAV_ITEMS.map((item) => {
                const active = isActive(item.href, item.exact);
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    prefetch={true}
                    className={cn(
                      "flex min-h-[44px] items-center gap-3 rounded-lg px-3.5 text-sm font-semibold transition-colors",
                      active
                        ? "bg-[var(--surface-tinted)] text-[var(--accent-deep)]"
                        : "text-[var(--muted-ink)] hover:bg-[#f7faff] hover:text-[var(--ink)]",
                    )}
                  >
                    <Icon
                      className={cn(
                        "h-4 w-4 shrink-0",
                        active
                          ? "text-[var(--accent-brand)]"
                          : "text-[var(--muted-ink)]",
                      )}
                      aria-hidden="true"
                    />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>
          ) : null}

          <div className="pt-3">
            <Link
              href="/"
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-[44px] items-center justify-between rounded-lg border border-[var(--line)] px-3.5 text-xs font-semibold text-[var(--muted-ink)] transition-colors hover:border-[var(--accent-brand)]/50 hover:text-[var(--ink)]"
            >
              <span>Lihat Situs Publik</span>
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </nav>

        <div className="border-t border-[var(--line)] p-4">
          <div className="mb-3 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <p className="truncate text-sm font-semibold text-[var(--ink)]">
                {user.name}
              </p>
              <span className="shrink-0 rounded-full border border-[#bfd7fa] bg-[#dce9fc] px-2 py-0.5 text-[10px] font-bold text-[#0c3687]">
                {roleLabel}
              </span>
            </div>
            <p className="truncate text-xs text-[var(--muted-ink)]">
              {user.email}
            </p>
          </div>

          <button
            type="button"
            onClick={handleSignOut}
            disabled={isLoggingOut}
            className="flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-[var(--line)] bg-white px-3 text-xs font-semibold text-[var(--ink)] transition-colors hover:border-[#fecaca] hover:bg-[#fef2f2] hover:text-[#b91c1c] disabled:opacity-50"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{isLoggingOut ? "Keluar..." : "Keluar"}</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile Topbar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-[var(--line)] bg-white px-4 lg:hidden">
          <Link href="/admin" className="inline-flex items-center gap-2">
            <Image
              src="/assets/logo-emblem.webp"
              alt="Logo BDCA"
              width={28}
              height={28}
              className="h-7 w-7 object-contain"
            />
            <span className="font-display text-sm font-extrabold text-[var(--ink)]">
              BDCA Admin
            </span>
          </Link>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? "Tutup menu admin" : "Buka menu admin"}
            aria-expanded={mobileOpen}
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-[var(--line)] bg-white text-[var(--ink)]"
          >
            {mobileOpen ? (
              <X className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Menu className="h-5 w-5" aria-hidden="true" />
            )}
          </button>
        </header>

        {/* Mobile Drawer */}
        {mobileOpen ? (
          <nav
            aria-label="Navigasi admin mobile"
            className="border-b border-[var(--line)] bg-white p-4 lg:hidden"
          >
            <div className="space-y-1">
              {NAV_ITEMS.map((item) => {
                const active = isActive(item.href, item.exact);
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    prefetch={true}
                    onClick={() => setMobileOpen(false)}
                    className={cn(
                      "flex min-h-[44px] items-center gap-3 rounded-lg px-3 text-sm font-semibold",
                      active
                        ? "bg-[var(--surface-tinted)] text-[var(--accent-deep)]"
                        : "text-[var(--muted-ink)]",
                    )}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
              {user.role === "SUPER_ADMIN" ? (
                <div className="space-y-1 border-t border-[var(--line)] pt-2">
                  <p className="px-3 py-1 text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--muted-ink)]">
                    Super Admin
                  </p>
                  {SUPER_ADMIN_NAV_ITEMS.map((item) => {
                    const active = isActive(item.href, item.exact);
                    const Icon = item.icon;
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        prefetch={true}
                        onClick={() => setMobileOpen(false)}
                        className={cn(
                          "flex min-h-[44px] items-center gap-3 rounded-lg px-3 text-sm font-semibold",
                          active
                            ? "bg-[var(--surface-tinted)] text-[var(--accent-deep)]"
                            : "text-[var(--muted-ink)]",
                        )}
                      >
                        <Icon className="h-4 w-4" aria-hidden="true" />
                        <span>{item.label}</span>
                      </Link>
                    );
                  })}
                </div>
              ) : null}
            </div>

            <div className="mt-4 flex items-center justify-between border-t border-[var(--line)] pt-4">
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-[var(--ink)]">
                  {user.name} · {roleLabel}
                </p>
                <p className="truncate text-[11px] text-[var(--muted-ink)]">
                  {user.email}
                </p>
              </div>
              <button
                type="button"
                onClick={handleSignOut}
                disabled={isLoggingOut}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[var(--line)] px-3 text-xs font-semibold text-[#b91c1c] disabled:opacity-50"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{isLoggingOut ? "Keluar..." : "Keluar"}</span>
              </button>
            </div>
          </nav>
        ) : null}

        <main
          id="main-content"
          className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8"
        >
          {children}
        </main>
      </div>
    </div>
  );
}
