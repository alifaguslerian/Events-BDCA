"use client";

import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import Link from "next/link";
import * as React from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { AudienceType, CustomFieldDefinition } from "@/db/schema";

interface RegistrationFormProps {
  eventSlug: string;
  eventTitle: string;
  eventDateLabel: string;
  eventLocation: string;
  audienceType: AudienceType;
  customFields: CustomFieldDefinition[];
}

interface RegistrationApiError {
  error?: {
    code?: string;
    message?: string;
    fields?: Record<string, string[] | undefined>;
  };
}

interface RegistrationApiSuccess {
  message?: string;
  data?: {
    registrationId: string;
    participantId: string;
    eventSlug: string;
    registeredAt: string;
  };
}

export function RegistrationForm({
  eventSlug,
  eventTitle,
  eventDateLabel,
  eventLocation,
  audienceType,
  customFields,
}: RegistrationFormProps) {
  const isCampusOnly = audienceType === "CAMPUS_ONLY";

  const [fullName, setFullName] = React.useState("");
  const [nim, setNim] = React.useState("");
  const [whatsapp, setWhatsapp] = React.useState("");
  const [prodi, setProdi] = React.useState("");
  const [institution, setInstitution] = React.useState("");
  const [customValues, setCustomValues] = React.useState<Record<string, string>>(
    () => {
      const initial: Record<string, string> = {};
      for (const field of customFields) {
        initial[field.id] = "";
      }
      return initial;
    },
  );

  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = React.useState<
    Record<string, string[] | undefined>
  >({});
  const [submittedName, setSubmittedName] = React.useState<string | null>(null);

  const alertRef = React.useRef<HTMLDivElement>(null);

  function setCustomFieldValue(fieldId: string, value: string) {
    setCustomValues((prev) => ({ ...prev, [fieldId]: value }));
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) {
      return;
    }

    setErrorMessage(null);
    setFieldErrors({});
    setIsSubmitting(true);

    const payload = {
      fullName: fullName.trim(),
      whatsapp: whatsapp.trim(),
      email: "",
      nim: isCampusOnly ? nim.trim() : null,
      prodi: isCampusOnly ? prodi.trim() : null,
      institution: isCampusOnly ? null : institution.trim(),
      customAnswers: customFields.map((field) => ({
        fieldId: field.id,
        label: field.label,
        value: (customValues[field.id] ?? "").trim(),
      })),
    };

    try {
      const response = await fetch(`/api/events/${eventSlug}/register`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      const body = (await response
        .json()
        .catch(() => null)) as (RegistrationApiSuccess &
        RegistrationApiError) | null;

      if (!response.ok) {
        const message =
          body?.error?.message ??
          "Pendaftaran gagal diproses. Silakan periksa kembali data kamu.";
        setErrorMessage(message);
        if (body?.error?.fields) {
          setFieldErrors(body.error.fields);
        }
        requestAnimationFrame(() => {
          alertRef.current?.focus();
        });
        return;
      }

      setSubmittedName(payload.fullName);
    } catch {
      setErrorMessage(
        "Koneksi ke server terputus. Data formulir kamu tetap tersimpan — silakan coba kirim ulang.",
      );
      requestAnimationFrame(() => {
        alertRef.current?.focus();
      });
    } finally {
      setIsSubmitting(false);
    }
  }

  if (submittedName) {
    return (
      <div
        role="status"
        className="rounded-2xl border border-[#b7e4f2] bg-white p-6 sm:p-7"
      >
        <div className="flex items-start gap-3">
          <CheckCircle2
            className="mt-0.5 h-6 w-6 shrink-0 text-[#076982]"
            aria-hidden="true"
          />
          <div className="space-y-1">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#076982]">
              Pendaftaran Berhasil
            </p>
            <h2 className="font-display text-xl font-bold tracking-[-0.02em] text-[var(--ink)]">
              Terima kasih, {submittedName}!
            </h2>
          </div>
        </div>

        <p className="mt-3 text-sm leading-relaxed text-[var(--muted-ink)]">
          Data pendaftaran kamu telah tercatat di sistem BDCA Events. Simpan
          informasi jadwal berikut dan pastikan nomor WhatsApp kamu aktif untuk
          pengumuman dari panitia.
        </p>

        <dl className="mt-5 space-y-2 rounded-xl border border-[var(--line)] bg-[var(--surface-tinted)] p-4 text-sm">
          <div>
            <dt className="text-xs font-medium text-[var(--muted-ink)]">
              Event
            </dt>
            <dd className="font-semibold text-[var(--ink)]">{eventTitle}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-[var(--muted-ink)]">
              Jadwal
            </dt>
            <dd className="font-medium text-[var(--ink)] tabular-nums">
              {eventDateLabel}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-[var(--muted-ink)]">
              Lokasi
            </dt>
            <dd className="text-[var(--ink)]">{eventLocation}</dd>
          </div>
        </dl>

        <div className="mt-6">
          <Link
            href="/"
            className="btn-bdca-primary flex w-full items-center justify-center px-4 text-sm"
          >
            Kembali ke Daftar Event
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div
      id="daftar"
      className="scroll-mt-24 rounded-2xl border border-[var(--line)] bg-white p-5 shadow-xs sm:p-7"
    >
      <div className="mb-6 space-y-1.5 border-b border-[var(--line)] pb-4">
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-[var(--accent-brand)]">
          Formulir Pendaftaran
        </p>
        <h2 className="font-display text-xl font-bold tracking-[-0.02em] text-[var(--ink)]">
          Daftar Peserta
        </h2>
        <p className="text-xs leading-relaxed text-[var(--muted-ink)]">
          {isCampusOnly
            ? "Khusus mahasiswa Universitas Bina Darma. Isi data berikut dengan benar."
            : "Terbuka untuk umum. Gunakan nomor WhatsApp aktif kamu."}
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="reg-fullname">
            Nama Lengkap <span className="text-destructive">*</span>
          </Label>
          <Input
            id="reg-fullname"
            name="fullName"
            type="text"
            autoComplete="name"
            placeholder="Masukkan nama lengkap sesuai identitas"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            disabled={isSubmitting}
            required
            aria-invalid={Boolean(fieldErrors.fullName?.[0])}
            className="min-h-[44px]"
          />
          {fieldErrors.fullName?.[0] ? (
            <p className="text-xs text-[#991b1b]">{fieldErrors.fullName[0]}</p>
          ) : null}
        </div>

        {isCampusOnly ? (
          <div className="space-y-1.5">
            <Label htmlFor="reg-nim">
              NIM <span className="text-destructive">*</span>
            </Label>
            <Input
              id="reg-nim"
              name="nim"
              type="text"
              autoComplete="off"
              placeholder="Contoh: 211420001"
              value={nim}
              onChange={(e) => setNim(e.target.value)}
              disabled={isSubmitting}
              required
              aria-invalid={Boolean(fieldErrors.nim?.[0])}
              className="min-h-[44px] tabular-nums"
            />
            {fieldErrors.nim?.[0] ? (
              <p className="text-xs text-[#991b1b]">{fieldErrors.nim[0]}</p>
            ) : null}
          </div>
        ) : null}

        <div className="space-y-1.5">
          <Label htmlFor="reg-whatsapp">
            No. WhatsApp <span className="text-destructive">*</span>
          </Label>
          <Input
            id="reg-whatsapp"
            name="whatsapp"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder="081234567890"
            value={whatsapp}
            onChange={(e) => setWhatsapp(e.target.value)}
            disabled={isSubmitting}
            required
            aria-invalid={Boolean(fieldErrors.whatsapp?.[0])}
            className="min-h-[44px] tabular-nums"
          />
          <p className="text-xs text-[var(--muted-ink)]">
            Contoh: 081234567890 — dipakai sebagai identitas unik lintas event.
          </p>
          {fieldErrors.whatsapp?.[0] ? (
            <p className="text-xs text-[#991b1b]">{fieldErrors.whatsapp[0]}</p>
          ) : null}
        </div>

        {isCampusOnly ? (
          <div className="space-y-1.5">
            <Label htmlFor="reg-prodi">
              Program Studi <span className="text-destructive">*</span>
            </Label>
            <Input
              id="reg-prodi"
              name="prodi"
              type="text"
              placeholder="Contoh: Teknik Informatika / Sistem Informasi"
              value={prodi}
              onChange={(e) => setProdi(e.target.value)}
              disabled={isSubmitting}
              required
              aria-invalid={Boolean(fieldErrors.prodi?.[0])}
              className="min-h-[44px]"
            />
            {fieldErrors.prodi?.[0] ? (
              <p className="text-xs text-[#991b1b]">{fieldErrors.prodi[0]}</p>
            ) : null}
          </div>
        ) : (
          <div className="space-y-1.5">
            <Label htmlFor="reg-institution">
              Instansi / Asal <span className="text-destructive">*</span>
            </Label>
            <Input
              id="reg-institution"
              name="institution"
              type="text"
              placeholder="Contoh: Universitas Bina Darma / Umum / SMK"
              value={institution}
              onChange={(e) => setInstitution(e.target.value)}
              disabled={isSubmitting}
              required
              aria-invalid={Boolean(fieldErrors.institution?.[0])}
              className="min-h-[44px]"
            />
            {fieldErrors.institution?.[0] ? (
              <p className="text-xs text-[#991b1b]">
                {fieldErrors.institution[0]}
              </p>
            ) : null}
          </div>
        )}

        {/* Dynamic Event Custom Fields */}
        {customFields.length > 0 ? (
          <div className="space-y-4 border-t border-[var(--line)] pt-4">
            {customFields.map((field) => {
              const inputId = `reg-custom-${field.id}`;
              const value = customValues[field.id] ?? "";

              return (
                <div key={field.id} className="space-y-1.5">
                  <Label htmlFor={inputId}>
                    {field.label}{" "}
                    {field.required ? (
                      <span className="text-destructive">*</span>
                    ) : (
                      <span className="text-xs font-normal text-[var(--muted-ink)]">
                        (Opsional)
                      </span>
                    )}
                  </Label>

                  {field.type === "select" && (field.options?.length ?? 0) === 1 ? (
                    (() => {
                      const singleOption = field.options![0]!;
                      const isSelected = value === singleOption;
                      return (
                        <div className="pt-1">
                          <button
                            id={inputId}
                            type="button"
                            role="radio"
                            aria-checked={isSelected}
                            disabled={isSubmitting}
                            onClick={() =>
                              setCustomFieldValue(
                                field.id,
                                isSelected ? "" : singleOption,
                              )
                            }
                            className="inline-flex cursor-pointer items-center gap-2.5 py-1 text-sm font-medium text-[var(--ink)] disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            <span
                              aria-hidden="true"
                              className={`flex h-4 w-4 items-center justify-center rounded-full border transition-colors ${
                                isSelected
                                  ? "border-[var(--accent-deep)]"
                                  : "border-[var(--muted-ink)]/50 bg-white"
                              }`}
                            >
                              {isSelected ? (
                                <span className="h-2 w-2 rounded-full bg-[var(--accent-deep)]" />
                              ) : null}
                            </span>
                            <span>{singleOption}</span>
                          </button>
                        </div>
                      );
                    })()
                  ) : field.type === "select" ? (
                    <select
                      id={inputId}
                      name={inputId}
                      value={value}
                      onChange={(e) =>
                        setCustomFieldValue(field.id, e.target.value)
                      }
                      disabled={isSubmitting}
                      required={field.required}
                      className="flex min-h-[44px] w-full rounded-md border border-[var(--line)] bg-white px-3 py-2 text-sm text-[var(--ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-brand)] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <option value="">Pilih jawaban...</option>
                      {(field.options ?? []).map((option) => (
                        <option key={option} value={option}>
                          {option}
                        </option>
                      ))}
                    </select>
                  ) : field.type === "textarea" ? (
                    <textarea
                      id={inputId}
                      name={inputId}
                      rows={3}
                      value={value}
                      onChange={(e) =>
                        setCustomFieldValue(field.id, e.target.value)
                      }
                      disabled={isSubmitting}
                      required={field.required}
                      placeholder="Tuliskan jawaban kamu"
                      className="flex w-full rounded-md border border-[var(--line)] bg-white px-3 py-2.5 text-sm text-[var(--ink)] placeholder:text-[var(--muted-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-brand)] disabled:cursor-not-allowed disabled:opacity-50"
                    />
                  ) : (
                    <Input
                      id={inputId}
                      name={inputId}
                      type={field.type === "url" ? "url" : "text"}
                      value={value}
                      onChange={(e) =>
                        setCustomFieldValue(field.id, e.target.value)
                      }
                      disabled={isSubmitting}
                      required={field.required}
                      placeholder={
                        field.type === "url"
                          ? "https://..."
                          : "Tuliskan jawaban kamu"
                      }
                      className="min-h-[44px]"
                    />
                  )}
                </div>
              );
            })}
          </div>
        ) : null}

        {/* High-Contrast Inline Error Alert (preserves all user inputs) */}
        {errorMessage ? (
          <div
            ref={alertRef}
            tabIndex={-1}
            role="alert"
            className="flex items-start gap-2.5 rounded-lg border border-[#fecaca] bg-[#fef2f2] px-3.5 py-3 text-sm text-[#991b1b]"
          >
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0 text-[#b91c1c]"
              aria-hidden="true"
            />
            <p className="leading-relaxed">{errorMessage}</p>
          </div>
        ) : null}

        <button
          type="submit"
          disabled={isSubmitting}
          className="btn-bdca-primary mt-2 flex w-full cursor-pointer items-center justify-center gap-2 px-5 text-sm disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Mengirim Pendaftaran...</span>
            </>
          ) : (
            <span>Daftar Sekarang</span>
          )}
        </button>
      </form>
    </div>
  );
}
