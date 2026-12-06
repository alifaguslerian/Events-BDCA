"use client";

import { AlertCircle, ImagePlus, Loader2, RefreshCw, Trash2 } from "lucide-react";
import Image from "next/image";
import * as React from "react";
import { resolveResponsiveImageUrl } from "@/lib/format";
import {
  ALLOWED_MEDIA_MIME_TYPES,
  MEDIA_MAX_BYTES,
} from "@/lib/validators/media";

export interface PosterMediaValue {
  posterUrl: string | null;
  posterPublicId: string | null;
  posterFormat?: string;
  posterBytes?: number;
}

interface PosterUploaderProps {
  value: PosterMediaValue;
  onChange: (next: PosterMediaValue) => void;
  isDirty?: boolean;
  disabled?: boolean;
}

const ALLOWED_MIME_SET = new Set<string>(ALLOWED_MEDIA_MIME_TYPES);

export function PosterUploader({
  value,
  onChange,
  isDirty = false,
  disabled = false,
}: PosterUploaderProps) {
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const [isUploading, setIsUploading] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  async function handleFileSelect(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    // Reset input so choosing the same file again still triggers onChange.
    event.target.value = "";
    if (!file) {
      return;
    }

    setErrorMessage(null);

    if (!ALLOWED_MIME_SET.has(file.type)) {
      setErrorMessage(
        "Format poster harus JPG, PNG, atau WebP.",
      );
      return;
    }

    if (file.size > MEDIA_MAX_BYTES.poster) {
      setErrorMessage("Ukuran poster maksimal 5 MB.");
      return;
    }

    const format = file.type.split("/")[1]?.toLowerCase() || "jpg";

    setIsUploading(true);
    try {
      // 1. Request server-side upload signature.
      const signRes = await fetch("/api/admin/upload/sign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "poster",
          fileSize: file.size,
          format,
        }),
      });

      const signBody = (await signRes.json().catch(() => null)) as {
        data?: {
          signature: string;
          timestamp: number;
          apiKey: string;
          folder: string;
          allowedFormats: string;
          uploadUrl: string;
        };
        error?: { message?: string };
      } | null;

      if (!signRes.ok || !signBody?.data) {
        setErrorMessage(
          signBody?.error?.message ??
            "Gagal memulai proses unggah ke server. Silakan coba lagi.",
        );
        return;
      }

      // 2. Upload directly from browser to Cloudinary.
      const formData = new FormData();
      formData.append("file", file);
      formData.append("api_key", signBody.data.apiKey);
      formData.append("timestamp", String(signBody.data.timestamp));
      formData.append("signature", signBody.data.signature);
      formData.append("folder", signBody.data.folder);
      formData.append("allowed_formats", signBody.data.allowedFormats);

      const uploadRes = await fetch(signBody.data.uploadUrl, {
        method: "POST",
        body: formData,
      });

      const uploadBody = (await uploadRes.json().catch(() => null)) as {
        secure_url?: string;
        public_id?: string;
        format?: string;
        bytes?: number;
        error?: { message?: string };
      } | null;

      if (
        !uploadRes.ok ||
        !uploadBody?.secure_url ||
        !uploadBody?.public_id
      ) {
        setErrorMessage(
          uploadBody?.error?.message ??
            "Gagal mengunggah poster ke Cloudinary. Silakan coba lagi.",
        );
        return;
      }

      onChange({
        posterUrl: uploadBody.secure_url,
        posterPublicId: uploadBody.public_id,
        posterFormat: uploadBody.format,
        posterBytes: uploadBody.bytes,
      });
    } catch {
      setErrorMessage(
        "Koneksi terputus saat mengunggah poster. Silakan coba lagi.",
      );
    } finally {
      setIsUploading(false);
    }
  }

  function handleRemovePoster() {
    setErrorMessage(null);
    onChange({
      posterUrl: null,
      posterPublicId: null,
    });
  }

  return (
    <div className="space-y-3 rounded-xl border border-[var(--line)] bg-[#f7faff] p-4 sm:p-5">
      <div className="flex flex-col gap-1">
        <h3 className="font-display text-sm font-bold text-[var(--ink)]">
          Poster Event (Opsional)
        </h3>
        <p className="text-xs text-[var(--muted-ink)]">
          Direkomendasikan rasio 4:5 (poster Instagram BDCA) atau 1:1. Format
          JPG/PNG/WebP, maks 5 MB.
        </p>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={handleFileSelect}
        disabled={disabled || isUploading}
        className="sr-only"
        aria-label="Pilih file poster event"
      />

      {errorMessage ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-[#fecaca] bg-[#fef2f2] px-3 py-2.5 text-xs text-[#991b1b]"
        >
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{errorMessage}</span>
        </div>
      ) : null}

      {value.posterUrl ? (
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
          <div className="relative aspect-[4/5] w-40 shrink-0 overflow-hidden rounded-xl border border-[var(--line)] bg-[#101c33]">
            <Image
              src={resolveResponsiveImageUrl(value.posterUrl, 600)}
              alt="Preview poster event"
              fill
              sizes="160px"
              className="object-contain"
            />
          </div>

          <div className="flex flex-col gap-2">
            {isDirty ? (
              <p className="text-xs font-semibold text-[#076982]">
                Poster siap digunakan. Klik tombol simpan di bawah untuk
                menerapkan perubahan.
              </p>
            ) : (
              <p className="text-xs text-[var(--muted-ink)]">
                Poster aktif tersimpan untuk event ini.
              </p>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={disabled || isUploading}
                className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--line)] bg-white px-3.5 text-xs font-semibold text-[var(--ink)] transition-colors hover:border-[var(--accent-brand)] hover:text-[var(--accent-brand)] disabled:opacity-50"
              >
                {isUploading ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    <span>Mengunggah...</span>
                  </>
                ) : (
                  <>
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Ganti Poster</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleRemovePoster}
                disabled={disabled || isUploading}
                className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-lg border border-[#fecaca] bg-white px-3.5 text-xs font-semibold text-[#b91c1c] transition-colors hover:bg-[#fef2f2] disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Hapus Poster</span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-2.5">
          {isDirty ? (
            <p className="text-xs font-semibold text-[#9a3412]">
              Poster dihapus. Klik tombol simpan di bawah untuk menerapkan
              perubahan.
            </p>
          ) : null}
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={disabled || isUploading}
            className="flex min-h-[112px] w-full cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--line)] bg-white px-4 py-6 text-center transition-colors hover:border-[var(--accent-brand)] hover:bg-[#f7faff] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isUploading ? (
              <>
                <Loader2
                  className="h-6 w-6 animate-spin text-[var(--accent-brand)]"
                  aria-hidden="true"
                />
                <span className="text-xs font-semibold text-[var(--ink)]">
                  Mengunggah poster ke Cloudinary...
                </span>
              </>
            ) : (
              <>
                <ImagePlus
                  className="h-6 w-6 text-[var(--accent-brand)]"
                  aria-hidden="true"
                />
                <span className="text-xs font-semibold text-[var(--ink)]">
                  Klik untuk memilih poster event
                </span>
                <span className="text-[11px] text-[var(--muted-ink)]">
                  JPG, PNG, atau WebP · Maksimal 5 MB
                </span>
              </>
            )}
          </button>
        </div>
      )}
    </div>
  );
}
