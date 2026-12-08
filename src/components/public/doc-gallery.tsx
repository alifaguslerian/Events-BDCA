"use client";

import { ChevronLeft, ChevronRight, X } from "lucide-react";
import Image from "next/image";
import * as React from "react";
import { resolveResponsiveImageUrl } from "@/lib/format";

export interface PublicDocGalleryItem {
  id: string;
  imageUrl: string;
  caption: string | null;
}

interface DocGalleryProps {
  eventTitle: string;
  items: PublicDocGalleryItem[];
}

export function DocGallery({ eventTitle, items }: DocGalleryProps) {
  const [activeIndex, setActiveIndex] = React.useState<number | null>(null);
  const triggerRef = React.useRef<HTMLButtonElement | null>(null);
  const dialogRef = React.useRef<HTMLDivElement | null>(null);
  const closeButtonRef = React.useRef<HTMLButtonElement | null>(null);

  const isOpen = activeIndex !== null && items[activeIndex] !== undefined;
  const activeItem = isOpen ? items[activeIndex]! : null;

  const handleClose = React.useCallback(() => {
    setActiveIndex(null);
    requestAnimationFrame(() => {
      triggerRef.current?.focus();
    });
  }, []);

  const handlePrev = React.useCallback(() => {
    setActiveIndex((prev) => {
      if (prev === null) return null;
      return prev === 0 ? items.length - 1 : prev - 1;
    });
  }, [items.length]);

  const handleNext = React.useCallback(() => {
    setActiveIndex((prev) => {
      if (prev === null) return null;
      return prev === items.length - 1 ? 0 : prev + 1;
    });
  }, [items.length]);

  React.useEffect(() => {
    if (!isOpen) {
      return;
    }

    closeButtonRef.current?.focus();

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        handleClose();
      } else if (e.key === "ArrowLeft" && items.length > 1) {
        handlePrev();
      } else if (e.key === "ArrowRight" && items.length > 1) {
        handleNext();
      } else if (e.key === "Tab" && dialogRef.current) {
        const focusables = dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])',
        );
        if (focusables.length === 0) {
          return;
        }
        const first = focusables[0]!;
        const last = focusables[focusables.length - 1]!;
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [isOpen, items.length, handleClose, handlePrev, handleNext]);

  return (
    <>
      <div className="grid grid-cols-1 gap-4 pt-1 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((doc, index) => (
          <figure
            key={doc.id}
            className="group overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--paper)]"
          >
            <button
              type="button"
              onClick={(e) => {
                triggerRef.current = e.currentTarget;
                setActiveIndex(index);
              }}
              aria-label={`Perbesar foto ${index + 1}: ${doc.caption ?? eventTitle}`}
              className="relative block aspect-[4/5] w-full cursor-pointer overflow-hidden bg-[#101c33] text-left"
            >
              <Image
                src={resolveResponsiveImageUrl(doc.imageUrl, 600)}
                alt={doc.caption ?? `Dokumentasi ${eventTitle} #${index + 1}`}
                fill
                sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                className="object-contain p-1.5 transition-transform duration-300 group-hover:scale-[1.02]"
              />
            </button>
            {doc.caption ? (
              <figcaption className="px-3.5 py-2.5 text-xs text-[var(--muted-ink)]">
                {doc.caption}
              </figcaption>
            ) : null}
          </figure>
        ))}
      </div>

      {/* Lightbox Preview Modal */}
      {isOpen && activeItem ? (
        <div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-label={`Preview foto dokumentasi ${eventTitle}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#091224]/92 p-4 sm:p-6"
          onClick={handleClose}
        >
          <div
            className="relative flex max-h-[90dvh] w-full max-w-4xl flex-col items-center gap-4"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Top Bar: Counter + Close */}
            <div className="flex w-full items-center justify-between text-white">
              <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-semibold tabular-nums">
                {activeIndex + 1} / {items.length}
              </span>

              <button
                ref={closeButtonRef}
                type="button"
                onClick={handleClose}
                aria-label="Tutup preview foto"
                className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20 focus-visible:outline-white"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            {/* Main Photo Frame */}
            <div className="relative flex w-full items-center justify-center">
              {items.length > 1 ? (
                <button
                  type="button"
                  onClick={handlePrev}
                  aria-label="Foto sebelumnya"
                  className="absolute left-2 z-10 inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full bg-[#091224]/75 text-white transition-colors hover:bg-[#091224] focus-visible:outline-white sm:left-3"
                >
                  <ChevronLeft className="h-5 w-5" aria-hidden="true" />
                </button>
              ) : null}

              <div className="relative h-[65dvh] w-full overflow-hidden rounded-xl bg-[#101c33] sm:h-[72dvh]">
                <Image
                  src={resolveResponsiveImageUrl(activeItem.imageUrl, 1200)}
                  alt={
                    activeItem.caption ??
                    `Dokumentasi ${eventTitle} #${activeIndex + 1}`
                  }
                  fill
                  sizes="90vw"
                  className="object-contain"
                  priority
                />
              </div>

              {items.length > 1 ? (
                <button
                  type="button"
                  onClick={handleNext}
                  aria-label="Foto berikutnya"
                  className="absolute right-2 z-10 inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full bg-[#091224]/75 text-white transition-colors hover:bg-[#091224] focus-visible:outline-white sm:right-3"
                >
                  <ChevronRight className="h-5 w-5" aria-hidden="true" />
                </button>
              ) : null}
            </div>

            {/* Caption */}
            {activeItem.caption ? (
              <p className="max-w-2xl text-center text-sm text-[#dce9fc]">
                {activeItem.caption}
              </p>
            ) : null}
          </div>
        </div>
      ) : null}
    </>
  );
}
