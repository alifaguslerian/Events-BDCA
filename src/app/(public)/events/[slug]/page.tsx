import { and, asc, eq, ne, sql } from "drizzle-orm";
import {
  ArrowLeft,
  ArrowUpRight,
  Calendar,
  ExternalLink,
  ImageIcon,
  MapPin,
  Users,
} from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { EventPosterFallback } from "@/components/public/event-poster-fallback";
import { RegistrationForm } from "@/components/public/registration-form";
import {
  AudienceBadge,
  EventStatusBadge,
} from "@/components/public/status-badges";
import { db } from "@/db";
import {
  eventDocumentations,
  eventRegistrations,
  events,
} from "@/db/schema";
import {
  formatEventDate,
  formatEventTimeWib,
  getAppBaseUrl,
  getAudienceLabel,
  getDisplayEventStatus,
  resolveOpenGraphImageUrl,
  resolveResponsiveImageUrl,
  truncateDescription,
} from "@/lib/format";

export const revalidate = 60;

interface EventDetailPageProps {
  params: Promise<{ slug: string }>;
}

const getPublicEventBySlug = cache(async (slug: string) => {
  const [event] = await db
    .select({
      id: events.id,
      slug: events.slug,
      title: events.title,
      description: events.description,
      posterUrl: events.posterUrl,
      eventDate: events.eventDate,
      location: events.location,
      audienceType: events.audienceType,
      status: events.status,
      maxQuota: events.maxQuota,
      customFields: events.customFields,
      recapSummary: events.recapSummary,
      materialUrl: events.materialUrl,
      registeredCount: sql<number>`count(${eventRegistrations.id})::int`,
    })
    .from(events)
    .leftJoin(eventRegistrations, eq(eventRegistrations.eventId, events.id))
    .where(and(eq(events.slug, slug), ne(events.status, "DRAFT")))
    .groupBy(events.id)
    .limit(1);

  return event ?? null;
});

export async function generateMetadata({
  params,
}: EventDetailPageProps): Promise<Metadata> {
  const { slug } = await params;
  const event = await getPublicEventBySlug(slug);

  if (!event) {
    return {
      title: "Event Tidak Ditemukan",
      description:
        "Halaman event yang Anda cari tidak tersedia di BDCA Events.",
    };
  }

  const description = truncateDescription(event.description, 160);
  const ogImageUrl = resolveOpenGraphImageUrl(event.posterUrl);
  const hasPoster = Boolean(event.posterUrl?.trim());
  const canonicalUrl = `${getAppBaseUrl()}/events/${event.slug}`;

  return {
    title: event.title,
    description,
    alternates: {
      canonical: canonicalUrl,
    },
    openGraph: {
      type: "website",
      locale: "id_ID",
      siteName: "BDCA Events",
      url: canonicalUrl,
      title: `${event.title} | BDCA Events`,
      description,
      images: [
        hasPoster
          ? {
              url: ogImageUrl,
              width: 1200,
              height: 630,
              alt: event.title,
            }
          : {
              url: ogImageUrl,
              alt: event.title,
            },
      ],
    },
    twitter: {
      card: hasPoster ? "summary_large_image" : "summary",
      title: `${event.title} | BDCA Events`,
      description,
      images: [ogImageUrl],
    },
  };
}

export default async function PublicEventDetailPage({
  params,
}: EventDetailPageProps) {
  const { slug } = await params;
  const event = await getPublicEventBySlug(slug);

  if (!event) {
    notFound();
  }

  const docs =
    event.status === "COMPLETED"
      ? await db
          .select({
            id: eventDocumentations.id,
            imageUrl: eventDocumentations.imageUrl,
            caption: eventDocumentations.caption,
          })
          .from(eventDocumentations)
          .where(eq(eventDocumentations.eventId, event.id))
          .orderBy(
            asc(eventDocumentations.sortOrder),
            asc(eventDocumentations.uploadedAt),
          )
      : [];

  const displayStatus = getDisplayEventStatus(event.status);
  const isQuotaFull =
    event.maxQuota !== null && event.registeredCount >= event.maxQuota;
  const dateTimeLabel = `${formatEventDate(event.eventDate)} · ${formatEventTimeWib(event.eventDate)}`;

  // When OPEN and accepting registrations, render a clean focused registration-only page.
  if (event.status === "OPEN" && !isQuotaFull) {
    return (
      <div className="bdca-container py-4 pb-20 sm:py-8">
        <div className="mx-auto max-w-xl space-y-5">
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center gap-2 text-sm font-semibold text-[var(--muted-ink)] transition-colors hover:text-[var(--ink)]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Kembali ke Daftar Event</span>
          </Link>

          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <EventStatusBadge status={displayStatus} />
              <AudienceBadge audienceType={event.audienceType} />
            </div>
            <h1 className="font-display text-2xl font-extrabold tracking-[-0.03em] text-[var(--ink)] [text-wrap:balance] sm:text-3xl">
              {event.title}
            </h1>
            <p className="text-xs font-medium text-[var(--muted-ink)] tabular-nums sm:text-sm">
              {dateTimeLabel} · {event.location}
            </p>
          </div>

          <RegistrationForm
            eventSlug={event.slug}
            eventTitle={event.title}
            eventDateLabel={dateTimeLabel}
            eventLocation={event.location}
            audienceType={event.audienceType}
            customFields={event.customFields ?? []}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="bdca-container py-4 pb-20 sm:py-8">
      <Link
        href="/"
        className="inline-flex min-h-[44px] items-center gap-2 text-sm font-semibold text-[var(--muted-ink)] transition-colors hover:text-[var(--ink)]"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>Kembali ke Daftar Event</span>
      </Link>

      <div className="mt-5 grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start lg:gap-10">
        {/* Left Column: Visual Poster, About Card & Recap Gallery */}
        <div className="space-y-6 lg:col-span-7">
          {/* Sharp Event Poster (preserves full 4:5 IG poster without cropping) */}
          <div
            className={`relative w-full overflow-hidden rounded-2xl border border-[var(--line)] bg-[#101c33] shadow-xs ${
              event.posterUrl
                ? ""
                : "min-h-[300px] sm:aspect-[16/10] sm:min-h-0"
            }`}
          >
            {event.posterUrl ? (
              <Image
                src={resolveResponsiveImageUrl(event.posterUrl, 1200)}
                alt={`Poster ${event.title}`}
                width={1080}
                height={1350}
                sizes="(max-width: 1024px) 100vw, 58vw"
                className="mx-auto max-h-[640px] w-full object-contain"
                priority
              />
            ) : (
              <EventPosterFallback
                title={event.title}
                eventDate={event.eventDate}
                audienceType={event.audienceType}
                location={event.location}
                variant="detail"
              />
            )}
          </div>

          {/* About Event Card */}
          <section className="space-y-5 rounded-2xl border border-[var(--line)] bg-white p-6 sm:p-7">
            <div className="space-y-3 border-b border-[var(--line)] pb-5">
              <div className="flex flex-wrap items-center gap-2">
                <EventStatusBadge status={displayStatus} />
                <AudienceBadge audienceType={event.audienceType} />
              </div>

              <h1
                className="font-display font-extrabold tracking-[-0.04em] text-[var(--ink)] [text-wrap:balance]"
                style={{
                  fontSize: "clamp(1.6rem, 2.8vw, 2.35rem)",
                  lineHeight: 1.15,
                }}
              >
                {event.title}
              </h1>
            </div>

            {/* Key Metadata */}
            <dl className="grid grid-cols-1 gap-4 rounded-xl border border-[var(--line)] bg-[var(--paper)] p-4 sm:grid-cols-3">
              <div className="flex items-start gap-2.5">
                <Calendar
                  className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-brand)]"
                  aria-hidden="true"
                />
                <div>
                  <dt className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--muted-ink)]">
                    Jadwal
                  </dt>
                  <dd className="mt-0.5 text-sm font-semibold text-[var(--ink)] tabular-nums">
                    {formatEventDate(event.eventDate)}
                  </dd>
                  <dd className="text-xs text-[var(--muted-ink)] tabular-nums">
                    {formatEventTimeWib(event.eventDate)}
                  </dd>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <MapPin
                  className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-brand)]"
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <dt className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--muted-ink)]">
                    Lokasi
                  </dt>
                  <dd className="mt-0.5 text-sm font-semibold text-[var(--ink)]">
                    {event.location}
                  </dd>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <Users
                  className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-brand)]"
                  aria-hidden="true"
                />
                <div>
                  <dt className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--muted-ink)]">
                    Audiens
                  </dt>
                  <dd className="mt-0.5 text-sm font-semibold text-[var(--ink)]">
                    {getAudienceLabel(event.audienceType)}
                  </dd>
                </div>
              </div>
            </dl>

            <div>
              <h2 className="font-display text-lg font-bold tracking-[-0.02em] text-[var(--ink)]">
                Tentang Kegiatan
              </h2>
              <div className="mt-3 space-y-3 text-sm leading-relaxed whitespace-pre-line text-[var(--muted-ink)] sm:text-base">
                {event.description}
              </div>
            </div>
          </section>

          {/* Post-Event Documentation & Recap (When COMPLETED) */}
          {event.status === "COMPLETED" ? (
            <section className="space-y-5 rounded-2xl border border-[var(--line)] bg-white p-6 sm:p-7">
              <div className="space-y-1 border-b border-[var(--line)] pb-4">
                <h2 className="font-display text-xl font-bold tracking-[-0.02em] text-[var(--ink)]">
                  Rekap &amp; Dokumentasi
                </h2>
                <p className="text-xs text-[var(--muted-ink)]">
                  Ringkasan kegiatan dan galeri foto pasca-event.
                </p>
              </div>

              {event.recapSummary ? (
                <p className="text-sm leading-relaxed whitespace-pre-line text-[var(--muted-ink)] sm:text-base">
                  {event.recapSummary}
                </p>
              ) : (
                <p className="text-sm text-[var(--muted-ink)]">
                  Ringkasan kegiatan belum ditambahkan oleh panitia.
                </p>
              )}

              {event.materialUrl ? (
                <div>
                  <a
                    href={event.materialUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[var(--line)] bg-[var(--surface-tinted)] px-4 text-sm font-semibold text-[var(--accent-deep)] transition-colors hover:border-[var(--accent-brand)]"
                  >
                    <ExternalLink className="h-4 w-4" aria-hidden="true" />
                    <span>Akses Materi / Rekaman</span>
                    <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                  </a>
                </div>
              ) : null}

              {docs.length > 0 ? (
                <div className="grid grid-cols-1 gap-4 pt-1 sm:grid-cols-2">
                  {docs.map((doc) => (
                    <figure
                      key={doc.id}
                      className="overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--paper)]"
                    >
                      <div className="relative aspect-video w-full">
                        <Image
                          src={resolveResponsiveImageUrl(doc.imageUrl, 1200)}
                          alt={doc.caption ?? `Dokumentasi ${event.title}`}
                          fill
                          sizes="(max-width: 640px) 100vw, 50vw"
                          className="object-cover"
                        />
                      </div>
                      {doc.caption ? (
                        <figcaption className="px-3.5 py-2.5 text-xs text-[var(--muted-ink)]">
                          {doc.caption}
                        </figcaption>
                      ) : null}
                    </figure>
                  ))}
                </div>
              ) : (
                <div className="flex items-center gap-3 rounded-xl border border-dashed border-[var(--line)] bg-[var(--paper)] px-4 py-5 text-sm text-[var(--muted-ink)]">
                  <ImageIcon
                    className="h-5 w-5 shrink-0 text-[var(--accent-brand)]"
                    aria-hidden="true"
                  />
                  <span>
                    Foto dokumentasi kegiatan ini sedang disiapkan oleh panitia.
                  </span>
                </div>
              )}
            </section>
          ) : null}
        </div>

        {/* Right Column (Sticky): Registration Form or Status Panel */}
        <aside className="space-y-4 lg:sticky lg:top-8 lg:col-span-5">
          {event.status === "OPEN" && !isQuotaFull ? (
            <RegistrationForm
              eventSlug={event.slug}
              eventTitle={event.title}
              eventDateLabel={dateTimeLabel}
              eventLocation={event.location}
              audienceType={event.audienceType}
              customFields={event.customFields ?? []}
            />
          ) : event.status === "OPEN" && isQuotaFull ? (
            <div className="space-y-4 rounded-2xl border border-[var(--line)] bg-white p-6">
              <EventStatusBadge status="CLOSED" />
              <div>
                <h2 className="font-display text-xl font-bold tracking-[-0.02em] text-[var(--ink)]">
                  Kuota Peserta Sudah Penuh
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-[var(--muted-ink)]">
                  Seluruh slot untuk kegiatan ini telah terisi. Pantau jadwal
                  kegiatan BDCA berikutnya di halaman utama.
                </p>
              </div>
              <Link
                href="/"
                className="btn-bdca-primary flex w-full items-center justify-center px-4 text-sm"
              >
                Lihat Event Lainnya
              </Link>
            </div>
          ) : event.status === "CLOSED" ? (
            <div className="space-y-4 rounded-2xl border border-[var(--line)] bg-white p-6">
              <EventStatusBadge status="CLOSED" />
              <div>
                <h2 className="font-display text-xl font-bold tracking-[-0.02em] text-[var(--ink)]">
                  Pendaftaran Telah Ditutup
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-[var(--muted-ink)]">
                  Masa pendaftaran untuk event ini sudah berakhir. Hubungi
                  panitia BDCA jika kamu memiliki pertanyaan mengenai kehadiran.
                </p>
              </div>
              <Link
                href="/"
                className="btn-bdca-primary flex w-full items-center justify-center px-4 text-sm"
              >
                Lihat Event Lainnya
              </Link>
            </div>
          ) : event.status === "CANCELLED" ? (
            <div className="space-y-4 rounded-2xl border border-[#fecaca] bg-[#fef2f2] p-6">
              <EventStatusBadge status="CANCELLED" />
              <div>
                <h2 className="font-display text-xl font-bold tracking-[-0.02em] text-[#991b1b]">
                  Event Ini Dibatalkan
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-[#991b1b]">
                  Mohon maaf, kegiatan ini dibatalkan oleh panitia. Pantau
                  jadwal terbaru BDCA di halaman utama.
                </p>
              </div>
              <Link
                href="/"
                className="btn-bdca-primary flex w-full items-center justify-center px-4 text-sm"
              >
                Kembali ke Beranda
              </Link>
            </div>
          ) : (
            <div className="space-y-4 rounded-2xl border border-[var(--line)] bg-white p-6">
              <EventStatusBadge status="COMPLETED" />
              <div>
                <h2 className="font-display text-xl font-bold tracking-[-0.02em] text-[var(--ink)]">
                  Kegiatan Telah Selesai
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-[var(--muted-ink)]">
                  Diikuti oleh{" "}
                  <span className="font-semibold text-[var(--ink)] tabular-nums">
                    {event.registeredCount} peserta
                  </span>
                  . Kamu dapat membaca ringkasan dan melihat dokumentasi pada
                  halaman ini.
                </p>
              </div>
              <Link
                href="/#agenda"
                className="btn-bdca-primary flex w-full items-center justify-center px-4 text-sm"
              >
                Lihat Agenda Mendatang
              </Link>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
