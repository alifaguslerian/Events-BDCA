"use client";

import { ArrowUpRight, Menu, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import * as React from "react";

export function PublicNavbar() {
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);

  return (
    <header className="relative z-40 bg-transparent">
      <div className="bdca-container flex min-h-[var(--header-height)] items-center justify-between gap-4">
        <Link
          href="/"
          className="inline-flex min-h-[44px] items-center gap-2.5 text-[var(--ink)]"
          onClick={() => setMobileMenuOpen(false)}
        >
          <Image
            src="/assets/logo-emblem.webp"
            alt="Logo Bina Darma Cyber Army"
            width={32}
            height={32}
            className="h-8 w-8 shrink-0 object-contain"
            priority
          />
          <span className="font-display text-lg font-extrabold tracking-[-0.03em] text-[var(--ink)]">
            BDCA
          </span>
          <span
            aria-hidden="true"
            className="text-sm font-normal text-[var(--line)]"
          >
            /
          </span>
          <span className="text-sm font-semibold text-[var(--muted-ink)]">
            Events
          </span>
        </Link>

        {/* Lean Desktop Navigation */}
        <nav
          aria-label="Navigasi utama"
          className="hidden items-center gap-1 md:flex"
        >
          <Link
            href="/#agenda"
            className="inline-flex min-h-[44px] items-center rounded-md px-3.5 text-sm font-medium text-[var(--muted-ink)] transition-colors hover:text-[var(--ink)]"
          >
            Agenda
          </Link>
          <Link
            href="/#archive"
            className="inline-flex min-h-[44px] items-center rounded-md px-3.5 text-sm font-medium text-[var(--muted-ink)] transition-colors hover:text-[var(--ink)]"
          >
            Arsip
          </Link>
          <a
            href="https://www.bidarcyberarmy.org"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[44px] items-center gap-1 rounded-md px-3.5 text-sm font-medium text-[var(--muted-ink)] transition-colors hover:text-[var(--ink)]"
          >
            <span>bidarcyberarmy.org</span>
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </nav>

        {/* Mobile Menu Toggle */}
        <button
          type="button"
          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md border border-[var(--line)] bg-white/80 text-[var(--ink)] md:hidden"
          aria-label={mobileMenuOpen ? "Tutup menu navigasi" : "Buka menu navigasi"}
          aria-expanded={mobileMenuOpen}
          aria-controls="public-mobile-nav"
          onClick={() => setMobileMenuOpen((prev) => !prev)}
        >
          {mobileMenuOpen ? (
            <X className="h-5 w-5" aria-hidden="true" />
          ) : (
            <Menu className="h-5 w-5" aria-hidden="true" />
          )}
        </button>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen ? (
        <nav
          id="public-mobile-nav"
          aria-label="Navigasi mobile"
          className="border-y border-[var(--line)] bg-white md:hidden"
        >
          <div className="bdca-container flex flex-col gap-1 py-3">
            <Link
              href="/#agenda"
              className="flex min-h-[44px] items-center rounded-md px-3 text-sm font-medium text-[var(--ink)] hover:bg-[var(--surface-tinted)]"
              onClick={() => setMobileMenuOpen(false)}
            >
              Agenda
            </Link>
            <Link
              href="/#archive"
              className="flex min-h-[44px] items-center rounded-md px-3 text-sm font-medium text-[var(--ink)] hover:bg-[var(--surface-tinted)]"
              onClick={() => setMobileMenuOpen(false)}
            >
              Arsip Dokumentasi
            </Link>
            <a
              href="https://www.bidarcyberarmy.org"
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-[44px] items-center justify-between rounded-md px-3 text-sm font-medium text-[var(--muted-ink)] hover:bg-[var(--surface-tinted)] hover:text-[var(--ink)]"
              onClick={() => setMobileMenuOpen(false)}
            >
              <span>bidarcyberarmy.org</span>
              <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </a>
          </div>
        </nav>
      ) : null}
    </header>
  );
}
