"use client";

import { AlertCircle, CheckCircle2, Loader2, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import * as React from "react";
import { CustomFieldBuilder } from "@/components/admin/custom-field-builder";
import {
  type PosterMediaValue,
  PosterUploader,
} from "@/components/admin/poster-uploader";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import type {
  AudienceType,
  CustomFieldDefinition,
  EventStatus,
} from "@/db/schema";

export interface EditableEventData {
  id: string;
  slug: string;
  title: string;
  description: string;
  posterUrl: string | null;
  posterPublicId: string | null;
  eventDateIso: string;
  location: string;
  audienceType: AudienceType;
  status: EventStatus;
  maxQuota: number | null;
  customFields: CustomFieldDefinition[];
  recapSummary: string | null;
  materialUrl: string | null;
  registeredCount: number;
}

interface EventFormProps {
  mode: "create" | "edit";
  initialEvent?: EditableEventData;
}

function toDatetimeLocalWib(isoString: string | undefined): string {
  const date = isoString ? new Date(isoString) : new Date(Date.now() + 7 * 86400_000);
  // Shift to WIB (UTC+7) for datetime-local input value.
  const wibDate = new Date(date.getTime() + 7 * 60 * 60 * 1000);
  return wibDate.toISOString().slice(0, 16);
}

function fromDatetimeLocalWib(localValue: string): string {
  return `${localValue}:00+07:00`;
}

export function EventForm({ mode, initialEvent }: EventFormProps) {
  const router = useRouter();

  const [title, setTitle] = React.useState(initialEvent?.title ?? "");
  const [slug, setSlug] = React.useState(initialEvent?.slug ?? "");
  const [status, setStatus] = React.useState<EventStatus>(
    initialEvent?.status ?? "DRAFT",
  );
  const [audienceType, setAudienceType] = React.useState<AudienceType>(
    initialEvent?.audienceType ?? "CAMPUS_ONLY",
  );
  const [eventDateLocal, setEventDateLocal] = React.useState(() =>
    toDatetimeLocalWib(initialEvent?.eventDateIso),
  );
  const [location, setLocation] = React.useState(initialEvent?.location ?? "");
  const [maxQuotaInput, setMaxQuotaInput] = React.useState(
    initialEvent?.maxQuota !== null && initialEvent?.maxQuota !== undefined
      ? String(initialEvent.maxQuota)
      : "",
  );
  const [description, setDescription] = React.useState(
    initialEvent?.description ?? "",
  );
  const [recapSummary, setRecapSummary] = React.useState(
    initialEvent?.recapSummary ?? "",
  );
  const [materialUrl, setMaterialUrl] = React.useState(
    initialEvent?.materialUrl ?? "",
  );
  const [customFields, setCustomFields] = React.useState<
    CustomFieldDefinition[]
  >(initialEvent?.customFields ?? []);
  const [posterMedia, setPosterMedia] = React.useState<PosterMediaValue>({
    posterUrl: initialEvent?.posterUrl ?? null,
    posterPublicId: initialEvent?.posterPublicId ?? null,
  });
  const [posterDirty, setPosterDirty] = React.useState(false);

  const [isSaving, setIsSaving] = React.useState(false);
  const [isDeleting, setIsDeleting] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [successMessage, setSuccessMessage] = React.useState<string | null>(
    null,
  );

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    const parsedQuota =
      maxQuotaInput.trim() === "" ? null : Number.parseInt(maxQuotaInput, 10);
    if (
      parsedQuota !== null &&
      (!Number.isInteger(parsedQuota) || parsedQuota < 1)
    ) {
      setErrorMessage("Kuota maksimal harus berupa angka bulat minimal 1.");
      return;
    }

    setIsSaving(true);
    try {
      const payload = {
        title: title.trim(),
        ...(slug.trim() ? { slug: slug.trim().toLowerCase() } : {}),
        status,
        audienceType,
        eventDate: fromDatetimeLocalWib(eventDateLocal),
        location: location.trim(),
        maxQuota: parsedQuota,
        description: description.trim(),
        recapSummary: recapSummary.trim() || null,
        materialUrl: materialUrl.trim() || null,
        customFields,
        ...(posterDirty || mode === "create"
          ? {
              posterUrl: posterMedia.posterUrl,
              posterPublicId: posterMedia.posterPublicId,
              ...(posterMedia.posterFormat
                ? { posterFormat: posterMedia.posterFormat }
                : {}),
              ...(posterMedia.posterBytes
                ? { posterBytes: posterMedia.posterBytes }
                : {}),
            }
          : {}),
      };

      const endpoint =
        mode === "create"
          ? "/api/admin/events"
          : `/api/admin/events/${initialEvent!.id}`;

      const response = await fetch(endpoint, {
        method: mode === "create" ? "POST" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const body = (await response.json().catch(() => null)) as {
        data?: { id: string; slug: string };
        message?: string;
        error?: { message?: string };
      } | null;

      if (!response.ok) {
        setErrorMessage(
          body?.error?.message ?? "Gagal menyimpan event. Periksa input Anda.",
        );
        return;
      }

      if (mode === "create" && body?.data?.id) {
        router.push(`/admin/events/${body.data.id}`);
        router.refresh();
        return;
      }

      setPosterDirty(false);
      setSuccessMessage(body?.message ?? "Perubahan event berhasil disimpan.");
      router.refresh();
    } catch {
      setErrorMessage("Koneksi ke server terputus. Silakan coba lagi.");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDelete() {
    if (!initialEvent) {
      return;
    }
    const confirmed = window.confirm(
      `Hapus event "${initialEvent.title}"? Data pendaftaran event ini akan ikut terhapus (profil master peserta tetap tersimpan).`,
    );
    if (!confirmed) {
      return;
    }

    setIsDeleting(true);
    setErrorMessage(null);
    try {
      const response = await fetch(`/api/admin/events/${initialEvent.id}`, {
        method: "DELETE",
      });
      const body = (await response.json().catch(() => null)) as {
        error?: { message?: string };
      } | null;

      if (!response.ok) {
        setErrorMessage(body?.error?.message ?? "Gagal menghapus event.");
        return;
      }

      router.push("/admin/events");
      router.refresh();
    } catch {
      setErrorMessage("Tidak dapat terhubung ke server.");
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-6 rounded-xl border border-[var(--line)] bg-white p-5 sm:p-7"
    >
      {errorMessage ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-lg border border-[#fecaca] bg-[#fef2f2] px-4 py-3 text-sm text-[#991b1b]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{errorMessage}</span>
        </div>
      ) : null}

      {successMessage ? (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-lg border border-[#b7e4f2] bg-[#e1f6fc] px-4 py-3 text-sm text-[#076982]"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{successMessage}</span>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="ev-title">
            Judul Event <span className="text-destructive">*</span>
          </Label>
          <Input
            id="ev-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Contoh: Sharing Session #6 — Inside the Internet"
            disabled={isSaving || isDeleting}
            required
            className="min-h-[44px]"
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="ev-slug">
            Slug URL{" "}
            <span className="text-xs font-normal text-[var(--muted-ink)]">
              (kosongkan untuk otomatis)
            </span>
          </Label>
          <Input
            id="ev-slug"
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
            placeholder="sharing-session-6-inside-the-internet"
            disabled={isSaving || isDeleting}
            className="min-h-[44px]"
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="ev-status">Status Lifecycle</Label>
          <Select
            id="ev-status"
            value={status}
            onChange={(e) => setStatus(e.target.value as EventStatus)}
            disabled={isSaving || isDeleting}
          >
            <option value="DRAFT">DRAFT (Belum dipublikasi)</option>
            <option value="OPEN">OPEN (Pendaftaran Dibuka)</option>
            <option value="CLOSED">CLOSED (Pendaftaran Ditutup)</option>
            <option value="COMPLETED">COMPLETED (Selesai / Arsip)</option>
            <option value="CANCELLED">CANCELLED (Dibatalkan)</option>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="ev-audience">Mode Audiens</Label>
          <Select
            id="ev-audience"
            value={audienceType}
            onChange={(e) => setAudienceType(e.target.value as AudienceType)}
            disabled={isSaving || isDeleting}
          >
            <option value="CAMPUS_ONLY">Khusus Mahasiswa UBD (Wajib NIM)</option>
            <option value="PUBLIC">Terbuka untuk Umum</option>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="ev-date">
            Tanggal &amp; Jam (WIB) <span className="text-destructive">*</span>
          </Label>
          <Input
            id="ev-date"
            type="datetime-local"
            value={eventDateLocal}
            onChange={(e) => setEventDateLocal(e.target.value)}
            disabled={isSaving || isDeleting}
            required
            className="min-h-[44px] tabular-nums"
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="ev-location">
            Lokasi / Platform <span className="text-destructive">*</span>
          </Label>
          <Input
            id="ev-location"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder="Contoh: Gedung Utama, Smart Class LT6 / Online Zoom"
            disabled={isSaving || isDeleting}
            required
            className="min-h-[44px]"
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="ev-quota">
            Kuota Maksimal{" "}
            <span className="text-xs font-normal text-[var(--muted-ink)]">
              (kosong = tanpa batas)
            </span>
          </Label>
          <Input
            id="ev-quota"
            type="number"
            min={1}
            value={maxQuotaInput}
            onChange={(e) => setMaxQuotaInput(e.target.value)}
            placeholder="Tanpa batas"
            disabled={isSaving || isDeleting}
            className="min-h-[44px] tabular-nums"
          />
          {initialEvent ? (
            <p className="text-xs text-[var(--muted-ink)] tabular-nums">
              Pendaftar saat ini: {initialEvent.registeredCount} peserta.
            </p>
          ) : null}
        </div>

        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="ev-description">
            Deskripsi Event <span className="text-destructive">*</span>
          </Label>
          <textarea
            id="ev-description"
            rows={6}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Tuliskan detail acara, pembicara, dan topik yang akan dibahas..."
            disabled={isSaving || isDeleting}
            required
            className="flex w-full rounded-md border border-[var(--line)] bg-white px-3 py-2.5 text-sm text-[var(--ink)] placeholder:text-[var(--muted-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-brand)]"
          />
        </div>
      </div>

      <PosterUploader
        value={posterMedia}
        onChange={(next) => {
          setPosterMedia(next);
          setPosterDirty(true);
        }}
        isDirty={posterDirty}
        disabled={isSaving || isDeleting}
      />

      <CustomFieldBuilder
        fields={customFields}
        onChange={setCustomFields}
        disabled={isSaving || isDeleting}
      />

      {mode === "edit" ? (
        <div className="space-y-4 rounded-xl border border-[var(--line)] bg-[#f7faff] p-4 sm:p-5">
          <div>
            <h3 className="font-display text-sm font-bold text-[var(--ink)]">
              Pasca-Event &amp; Arsip
            </h3>
            <p className="text-xs text-[var(--muted-ink)]">
              Diisi setelah kegiatan selesai untuk tampil di halaman arsip
              publik (status COMPLETED).
            </p>
          </div>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="ev-recap">Ringkasan Rekap (Opsional)</Label>
              <textarea
                id="ev-recap"
                rows={3}
                value={recapSummary}
                onChange={(e) => setRecapSummary(e.target.value)}
                placeholder="Ringkasan jalannya acara, jumlah peserta, atau poin penting..."
                disabled={isSaving || isDeleting}
                className="flex w-full rounded-md border border-[var(--line)] bg-white px-3 py-2.5 text-sm text-[var(--ink)] placeholder:text-[var(--muted-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-brand)]"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ev-material">
                Tautan Materi / Rekaman (Opsional)
              </Label>
              <Input
                id="ev-material"
                type="url"
                value={materialUrl}
                onChange={(e) => setMaterialUrl(e.target.value)}
                placeholder="https://..."
                disabled={isSaving || isDeleting}
                className="min-h-[44px]"
              />
            </div>
          </div>
        </div>
      ) : null}

      <div className="flex flex-col-reverse gap-3 border-t border-[var(--line)] pt-5 sm:flex-row sm:items-center sm:justify-between">
        {mode === "edit" && initialEvent ? (
          <button
            type="button"
            onClick={handleDelete}
            disabled={isSaving || isDeleting}
            className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-lg border border-[#fecaca] bg-white px-4 text-sm font-semibold text-[#b91c1c] transition-colors hover:bg-[#fef2f2] disabled:opacity-50"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            <span>{isDeleting ? "Menghapus..." : "Hapus Event"}</span>
          </button>
        ) : (
          <div />
        )}

        <button
          type="submit"
          disabled={isSaving || isDeleting}
          className="btn-bdca-primary inline-flex cursor-pointer items-center justify-center gap-2 px-6 text-sm disabled:opacity-60"
        >
          {isSaving ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Menyimpan...</span>
            </>
          ) : (
            <span>{mode === "create" ? "Buat Event" : "Simpan Perubahan"}</span>
          )}
        </button>
      </div>
    </form>
  );
}
