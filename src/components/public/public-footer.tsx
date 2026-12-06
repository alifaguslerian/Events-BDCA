import { ArrowUpRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";

export function PublicFooter() {
  return (
    <footer className="border-t border-[var(--line)] bg-transparent">
      <div className="bdca-container py-10 sm:py-12">
        <div className="flex flex-col justify-between gap-10 md:flex-row md:items-start">
          {/* Brand Column */}
          <div className="max-w-sm space-y-3">
            <Link href="/" className="inline-block">
              <Image
                src="/assets/bdca-full-footer.webp"
                alt="Bina Darma Cyber Army"
                width={220}
                height={52}
                className="h-11 w-auto object-contain"
              />
            </Link>
            <p className="text-sm leading-relaxed text-[var(--muted-ink)]">
              Pusat pendaftaran kegiatan, workshop keamanan siber, dan arsip
              dokumentasi resmi Bina Darma Cyber Army.
            </p>
            <p className="text-xs font-medium text-[var(--muted-ink)]">
              Universitas Bina Darma · Palembang, Indonesia
            </p>
          </div>

          {/* Right Link Groups — tight, balanced columns */}
          <div className="flex flex-wrap gap-12 sm:gap-16 lg:gap-20">
            {/* Explore Column */}
            <div className="space-y-2.5">
              <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[var(--muted-ink)]">
                Explore
              </p>
              <ul className="space-y-1 text-sm">
                <li>
                  <Link
                    href="/#agenda"
                    className="inline-flex min-h-[44px] items-center text-[var(--ink)] transition-colors hover:text-[var(--accent-brand)] md:min-h-0 md:py-1"
                  >
                    Agenda Mendatang
                  </Link>
                </li>
                <li>
                  <Link
                    href="/#archive"
                    className="inline-flex min-h-[44px] items-center text-[var(--ink)] transition-colors hover:text-[var(--accent-brand)] md:min-h-0 md:py-1"
                  >
                    Arsip Dokumentasi
                  </Link>
                </li>
                <li>
                  <a
                    href="https://www.bidarcyberarmy.org"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[44px] items-center gap-1 text-[var(--ink)] transition-colors hover:text-[var(--accent-brand)] md:min-h-0 md:py-1"
                  >
                    <span>Web Utama BDCA</span>
                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                </li>
              </ul>
            </div>

            {/* Find Us Column */}
            <div className="space-y-2.5">
              <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[var(--muted-ink)]">
                Find Us
              </p>
              <ul className="space-y-1 text-sm">
                <li>
                  <a
                    href="https://www.bidarcyberarmy.org"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[44px] items-center gap-1 text-[var(--ink)] transition-colors hover:text-[var(--accent-brand)] md:min-h-0 md:py-1"
                  >
                    <span>bidarcyberarmy.org</span>
                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                </li>
                <li>
                  <a
                    href="https://instagram.com/bidarcyberarmy"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[44px] items-center gap-1 text-[var(--ink)] transition-colors hover:text-[var(--accent-brand)] md:min-h-0 md:py-1"
                  >
                    <span>Instagram</span>
                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                </li>
                <li>
                  <a
                    href="https://github.com/Bina-Darma-Cyber-Army"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[44px] items-center gap-1 text-[var(--ink)] transition-colors hover:text-[var(--accent-brand)] md:min-h-0 md:py-1"
                  >
                    <span>GitHub</span>
                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                </li>
              </ul>
            </div>
          </div>
        </div>

        <div className="mt-8 flex flex-col gap-2 border-t border-[var(--line)] pt-5 text-xs text-[var(--muted-ink)] sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} Bina Darma Cyber Army (BDCA).</p>
          <p>events.bidarcyberarmy.org</p>
        </div>
      </div>
    </footer>
  );
}
