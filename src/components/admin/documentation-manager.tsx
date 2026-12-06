"use client";

import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  ImagePlus,
  Loader2,
  Save,
  Trash2,
} from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import * as React from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { resolveResponsiveImageUrl } from "@/lib/format";
import {
  ALLOWED_MEDIA_MIME_TYPES,
  MEDIA_MAX_BYTES,
} from "@/lib/validators/media";

export interface SerializedDocumentationItem {
  id: string;
  imageUrl: string;
  imagePublicId: string;
  caption: string | null;
  sortOrder: number;
}

interface UploadQueueStatus {
  fileName: string;
  status: "uploading" | "done" | "error";
  message?: string;
}

interface DocumentationManagerProps {
  eventId: string;
  initialDocs: SerializedDocumentationItem[];
  initialRecapSummary: string | null;
  initialMaterialUrl: string | null;
}

const ALLOWED_MIME_SET = new Set<string>(ALLOWED_MEDIA_MIME_TYPES);

export function DocumentationManager({
  eventId,
  initialDocs,
  initialRecapSummary,
  initialMaterialUrl,
}: DocumentationManagerProps) {
  const router = useRouter();
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const [docs, setDocs] = React.useState<SerializedDocumentationItem[]>(
    initialDocs,
  );
  const [uploadQueue, setUploadQueue] = React.useState<UploadQueueStatus[]>([]);
  const [isUploading, setIsUploading] = React.useState(false);
  const [isSavingOrder, setIsSavingOrder] = React.useState(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = React.useState(false);
  const [deletingId, setDeletingId] = React.useState<string | null>(null);
  const [docError, setDocError] = React.useState<string | null>(null);
  const [docSuccess, setDocSuccess] = React.useState<string | null>(null);

  // Recap & Material form state
  const [recapSummary, setRecapSummary] = React.useState(
    initialRecapSummary ?? "",
  );
  const [materialUrl, setMaterialUrl] = React.useState(
    initialMaterialUrl ?? "",
  );
  const [isSavingRecap, setIsSavingRecap] = React.useState(false);
  const [recapError, setRecapError] = React.useState<string | null>(null);
  const [recapSuccess, setRecapSuccess] = React.useState<string | null>(null);

  async function handleFilesSelected(
    event: React.ChangeEvent<HTMLInputElement>,
  ) {
    const fileList = event.target.files;
    if (!fileList || fileList.length === 0) {
      return;
    }

    const files = Array.from(fileList);
    event.target.value = "";

    setDocError(null);
    setDocSuccess(null);

    const validFiles: File[] = [];
    const initialQueue: UploadQueueStatus[] = [];

    for (const file of files) {
      if (!ALLOWED_MIME_SET.has(file.type)) {
        initialQueue.push({
          fileName: file.name,
          status: "error",
          message: "Format harus JPG, PNG, atau WebP.",
        });
      } else if (file.size > MEDIA_MAX_BYTES.documentation) {
        initialQueue.push({
          fileName: file.name,
          status: "error",
          message: "Ukuran maksimal 8 MB per foto.",
        });
      } else {
        validFiles.push(file);
        initialQueue.push({
          fileName: file.name,
          status: "uploading",
        });
      }
    }

    setUploadQueue(initialQueue);

    if (validFiles.length === 0) {
      return;
    }

    setIsUploading(true);
    try {
      // Request one server signature for the batch (folder: bdca-events/docs).
      const signRes = await fetch("/api/admin/upload/sign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "documentation" }),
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
        const signErrorMsg =
          signBody?.error?.message ??
          "Gagal memulai proses unggah ke server. Silakan coba lagi.";
        setDocError(signErrorMsg);
        setUploadQueue((prev) =>
          prev.map((q) =>
            q.status === "uploading"
              ? { ...q, status: "error", message: "Gagal memulai unggah." }
              : q,
          ),
        );
        return;
      }

      const signed = signBody.data;
      const uploadedItems: Array<{
        imageUrl: string;
        imagePublicId: string;
        caption: string | null;
        format?: string;
        bytes?: number;
      }> = [];

      for (const file of validFiles) {
        try {
          const formData = new FormData();
          formData.append("file", file);
          formData.append("api_key", signed.apiKey);
          formData.append("timestamp", String(signed.timestamp));
          formData.append("signature", signed.signature);
          formData.append("folder", signed.folder);
          formData.append("allowed_formats", signed.allowedFormats);

          const uploadRes = await fetch(signed.uploadUrl, {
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
            setUploadQueue((prev) =>
              prev.map((q) =>
                q.fileName === file.name
                  ? {
                      ...q,
                      status: "error",
                      message:
                        uploadBody?.error?.message ?? "Gagal upload ke Cloudinary.",
                    }
                  : q,
              ),
            );
            continue;
          }

          uploadedItems.push({
            imageUrl: uploadBody.secure_url,
            imagePublicId: uploadBody.public_id,
            caption: null,
            format: uploadBody.format,
            bytes: uploadBody.bytes,
          });

          setUploadQueue((prev) =>
            prev.map((q) =>
              q.fileName === file.name ? { ...q, status: "done" } : q,
            ),
          );
        } catch {
          setUploadQueue((prev) =>
            prev.map((q) =>
              q.fileName === file.name
                ? { ...q, status: "error", message: "Koneksi terputus." }
                : q,
            ),
          );
        }
      }

      if (uploadedItems.length === 0) {
        setDocError("Tidak ada foto yang berhasil diunggah ke Cloudinary.");
        return;
      }

      const saveRes = await fetch(`/api/admin/events/${eventId}/documentation`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items: uploadedItems }),
      });

      const saveBody = (await saveRes.json().catch(() => null)) as {
        data?: SerializedDocumentationItem[];
        message?: string;
        error?: { message?: string };
      } | null;

      if (!saveRes.ok || !saveBody?.data) {
        setDocError(
          saveBody?.error?.message ??
            "Foto terunggah namun gagal disimpan ke database.",
        );
        return;
      }

      setDocs((prev) => [...prev, ...saveBody.data!]);
      setDocSuccess(
        saveBody.message ??
          `${saveBody.data.length} foto dokumentasi berhasil ditambahkan.`,
      );
      router.refresh();
    } catch {
      setDocError("Terjadi kesalahan saat mengunggah dokumentasi.");
    } finally {
      setIsUploading(false);
    }
  }

  function handleMoveDoc(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= docs.length) {
      return;
    }
    const next = [...docs];
    const current = next[index]!;
    next[index] = next[target]!;
    next[target] = current;
    setDocs(next.map((item, idx) => ({ ...item, sortOrder: idx })));
    setHasUnsavedChanges(true);
    setDocSuccess(null);
  }

  function handleCaptionChange(docId: string, caption: string) {
    setDocs((prev) =>
      prev.map((doc) => (doc.id === docId ? { ...doc, caption } : doc)),
    );
    setHasUnsavedChanges(true);
    setDocSuccess(null);
  }

  async function handleSaveOrderAndCaptions() {
    if (docs.length === 0) {
      return;
    }
    setIsSavingOrder(true);
    setDocError(null);
    setDocSuccess(null);

    try {
      const response = await fetch(`/api/admin/events/${eventId}/documentation`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: docs.map((doc, idx) => ({
            id: doc.id,
            caption: doc.caption?.trim() || null,
            sortOrder: idx,
          })),
        }),
      });
      const body = (await response.json().catch(() => null)) as {
        message?: string;
        error?: { message?: string };
      } | null;

      if (!response.ok) {
        setDocError(
          body?.error?.message ?? "Gagal menyimpan urutan dan caption foto.",
        );
        return;
      }

      setHasUnsavedChanges(false);
      setDocSuccess(
        body?.message ?? "Urutan dan caption dokumentasi berhasil disimpan.",
      );
      router.refresh();
    } catch {
      setDocError("Koneksi ke server terputus.");
    } finally {
      setIsSavingOrder(false);
    }
  }

  async function handleDeleteDoc(doc: SerializedDocumentationItem) {
    const confirmed = window.confirm(
      "Hapus foto dokumentasi ini secara permanen dari galeri dan Cloudinary?",
    );
    if (!confirmed) {
      return;
    }

    setDeletingId(doc.id);
    setDocError(null);
    setDocSuccess(null);

    try {
      const response = await fetch(
        `/api/admin/events/${eventId}/documentation/${doc.id}`,
        { method: "DELETE" },
      );
      const body = (await response.json().catch(() => null)) as {
        error?: { message?: string };
      } | null;

      if (!response.ok) {
        setDocError(body?.error?.message ?? "Gagal menghapus foto dokumentasi.");
        return;
      }

      setDocs((prev) => prev.filter((item) => item.id !== doc.id));
      setDocSuccess("Foto dokumentasi berhasil dihapus.");
      router.refresh();
    } catch {
      setDocError("Koneksi ke server terputus.");
    } finally {
      setDeletingId(null);
    }
  }

  async function handleSaveRecap(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsSavingRecap(true);
    setRecapError(null);
    setRecapSuccess(null);

    try {
      const response = await fetch(`/api/admin/events/${eventId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          recapSummary: recapSummary.trim() || null,
          materialUrl: materialUrl.trim() || null,
        }),
      });
      const body = (await response.json().catch(() => null)) as {
        error?: { message?: string };
      } | null;

      if (!response.ok) {
        setRecapError(
          body?.error?.message ?? "Gagal menyimpan rekap dan tautan materi.",
        );
        return;
      }

      setRecapSuccess("Ringkasan rekap dan tautan materi berhasil disimpan.");
      router.refresh();
    } catch {
      setRecapError("Koneksi ke server terputus.");
    } finally {
      setIsSavingRecap(false);
    }
  }

  return (
    <div className="space-y-8">
      {/* Section 1: Multi-Photo Upload & Gallery Order */}
      <section className="space-y-5 rounded-xl border border-[var(--line)] bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-lg font-bold tracking-[-0.02em] text-[var(--ink)]">
              Galeri Foto Dokumentasi{" "}
              <span className="tabular-nums">({docs.length})</span>
            </h2>
            <p className="text-xs text-[var(--muted-ink)]">
              Unggah beberapa foto sekaligus (JPG/PNG/WebP, maks 8 MB per foto).
              Foto pertama akan menjadi cover pada kartu Arsip publik.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp"
              onChange={handleFilesSelected}
              disabled={isUploading}
              className="sr-only"
              aria-label="Pilih foto dokumentasi event"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isUploading}
              className="btn-bdca-primary inline-flex cursor-pointer items-center justify-center gap-2 px-4 text-xs disabled:opacity-60"
            >
              {isUploading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Mengunggah...</span>
                </>
              ) : (
                <>
                  <ImagePlus className="h-4 w-4" aria-hidden="true" />
                  <span>Unggah Foto</span>
                </>
              )}
            </button>

            {docs.length > 0 ? (
              <button
                type="button"
                onClick={handleSaveOrderAndCaptions}
                disabled={isSavingOrder || isUploading}
                className={
                  hasUnsavedChanges
                    ? "inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[var(--accent-brand)] bg-[#edf5fd] px-4 text-xs font-semibold text-[#0c3687] transition-colors hover:bg-[#dce9fc] disabled:opacity-50"
                    : "inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[var(--line)] bg-white px-4 text-xs font-semibold text-[var(--ink)] transition-colors hover:border-[var(--accent-brand)] hover:text-[var(--accent-brand)] disabled:opacity-50"
                }
              >
                {isSavingOrder ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Save className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>
                  {hasUnsavedChanges
                    ? "Simpan Perubahan Urutan & Caption"
                    : "Simpan Urutan & Caption"}
                </span>
              </button>
            ) : null}
          </div>
        </div>

        {hasUnsavedChanges ? (
          <div
            role="status"
            className="flex items-center gap-2 rounded-lg border border-[#fde68a] bg-[#fffbeb] px-4 py-2.5 text-xs font-medium text-[#92400e]"
          >
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              Ada perubahan urutan atau caption yang belum disimpan. Klik{" "}
              <strong>Simpan Perubahan Urutan &amp; Caption</strong> agar tidak
              hilang.
            </span>
          </div>
        ) : null}

        {docError ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-[#fecaca] bg-[#fef2f2] px-4 py-3 text-sm text-[#991b1b]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{docError}</span>
          </div>
        ) : null}

        {docSuccess ? (
          <div
            role="status"
            className="flex items-start gap-2 rounded-lg border border-[#b7e4f2] bg-[#e1f6fc] px-4 py-3 text-sm text-[#076982]"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{docSuccess}</span>
          </div>
        ) : null}

        {/* Per-file upload queue feedback */}
        {uploadQueue.length > 0 ? (
          <ul className="space-y-1.5 rounded-lg border border-[var(--line)] bg-[#f7faff] p-3 text-xs">
            {uploadQueue.map((item, idx) => (
              <li
                key={`${item.fileName}-${idx}`}
                className="flex items-center justify-between gap-2"
              >
                <span className="truncate font-medium text-[var(--ink)]">
                  {item.fileName}
                </span>
                {item.status === "uploading" ? (
                  <span className="inline-flex shrink-0 items-center gap-1 text-[var(--accent-brand)]">
                    <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                    Mengunggah
                  </span>
                ) : item.status === "done" ? (
                  <span className="shrink-0 font-semibold text-[#076982]">
                    Selesai
                  </span>
                ) : (
                  <span className="shrink-0 font-semibold text-[#b91c1c]">
                    {item.message ?? "Gagal"}
                  </span>
                )}
              </li>
            ))}
          </ul>
        ) : null}

        {docs.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--line)] bg-[#f7faff] px-6 py-10 text-center">
            <p className="font-display text-sm font-bold text-[var(--ink)]">
              Belum ada foto dokumentasi
            </p>
            <p className="mt-1 text-xs text-[var(--muted-ink)]">
              Klik <strong>Unggah Foto</strong> untuk menambahkan momen kegiatan
              ke arsip publik.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {docs.map((doc, index) => (
              <div
                key={doc.id}
                className="flex flex-col overflow-hidden rounded-xl border border-[var(--line)] bg-[#f7faff]"
              >
                <div className="relative aspect-[4/3] w-full bg-[#101c33]">
                  <Image
                    src={resolveResponsiveImageUrl(doc.imageUrl, 600)}
                    alt={doc.caption || `Foto dokumentasi ${index + 1}`}
                    fill
                    sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                    className="object-contain p-1.5"
                  />
                  <span className="absolute top-2.5 left-2.5 rounded-full bg-[#101c33]/80 px-2.5 py-0.5 text-[11px] font-bold text-white tabular-nums">
                    {index === 0 ? "#1 Cover" : `#${index + 1}`}
                  </span>
                </div>

                <div className="flex flex-1 flex-col gap-3 p-3.5">
                  <div className="space-y-1">
                    <Label
                      htmlFor={`doc-caption-${doc.id}`}
                      className="text-xs"
                    >
                      Caption (Opsional)
                    </Label>
                    <Input
                      id={`doc-caption-${doc.id}`}
                      value={doc.caption ?? ""}
                      onChange={(e) =>
                        handleCaptionChange(doc.id, e.target.value)
                      }
                      placeholder="Tambahkan keterangan foto..."
                      className="min-h-[44px] bg-white text-xs"
                    />
                  </div>

                  <div className="mt-auto flex items-center justify-between gap-2 pt-1">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleMoveDoc(index, -1)}
                        disabled={index === 0}
                        aria-label={`Pindahkan foto ${index + 1} ke kiri/atas`}
                        className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-md border border-[var(--line)] bg-white text-[var(--muted-ink)] hover:text-[var(--ink)] disabled:opacity-40"
                      >
                        <ArrowUp className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMoveDoc(index, 1)}
                        disabled={index === docs.length - 1}
                        aria-label={`Pindahkan foto ${index + 1} ke kanan/bawah`}
                        className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-md border border-[var(--line)] bg-white text-[var(--muted-ink)] hover:text-[var(--ink)] disabled:opacity-40"
                      >
                        <ArrowDown className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleDeleteDoc(doc)}
                      disabled={deletingId === doc.id}
                      aria-label={`Hapus foto ${index + 1}`}
                      className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-md border border-[#fecaca] bg-white px-3 text-xs font-semibold text-[#b91c1c] hover:bg-[#fef2f2] disabled:opacity-50"
                    >
                      {deletingId === doc.id ? (
                        <>
                          <Loader2
                            className="h-3.5 w-3.5 animate-spin"
                            aria-hidden="true"
                          />
                          <span>Menghapus...</span>
                        </>
                      ) : (
                        <>
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Hapus</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Section 2: Post-Event Recap (Markdown) & Material Link */}
      <form
        onSubmit={handleSaveRecap}
        className="space-y-4 rounded-xl border border-[var(--line)] bg-white p-5 sm:p-6"
      >
        <div>
          <h2 className="font-display text-lg font-bold tracking-[-0.02em] text-[var(--ink)]">
            Ringkasan Rekap &amp; Materi
          </h2>
          <p className="text-xs text-[var(--muted-ink)]">
            Mendukung format Markdown dasar (heading, daftar poin, teks tebal,
            dan tautan). Tampil di halaman publik saat status event{" "}
            <strong>COMPLETED</strong>.
          </p>
        </div>

        {recapError ? (
          <div
            role="alert"
            className="rounded-lg border border-[#fecaca] bg-[#fef2f2] px-4 py-3 text-sm text-[#991b1b]"
          >
            {recapError}
          </div>
        ) : null}

        {recapSuccess ? (
          <div
            role="status"
            className="rounded-lg border border-[#b7e4f2] bg-[#e1f6fc] px-4 py-3 text-sm text-[#076982]"
          >
            {recapSuccess}
          </div>
        ) : null}

        <div className="space-y-1.5">
          <Label htmlFor="doc-recap-summary">Ringkasan Rekap (Markdown)</Label>
          <textarea
            id="doc-recap-summary"
            rows={6}
            value={recapSummary}
            onChange={(e) => setRecapSummary(e.target.value)}
            placeholder="### Ringkasan Kegiatan&#10;- Diikuti oleh mahasiswa lintas jurusan&#10;- Pembahasan materi OWASP Top 10..."
            disabled={isSavingRecap}
            className="flex w-full rounded-lg border border-[var(--line)] bg-white px-3 py-2.5 text-sm text-[var(--ink)] placeholder:text-[var(--muted-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-brand)]"
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="doc-material-url">
            Tautan Materi / Rekaman (Opsional)
          </Label>
          <Input
            id="doc-material-url"
            type="url"
            value={materialUrl}
            onChange={(e) => setMaterialUrl(e.target.value)}
            placeholder="https://drive.google.com/... atau https://youtube.com/..."
            disabled={isSavingRecap}
            className="min-h-[44px]"
          />
        </div>

        <div className="flex justify-end pt-1">
          <button
            type="submit"
            disabled={isSavingRecap}
            className="btn-bdca-primary inline-flex cursor-pointer items-center justify-center gap-2 px-5 text-sm disabled:opacity-60"
          >
            {isSavingRecap ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Menyimpan...</span>
              </>
            ) : (
              <span>Simpan Rekap &amp; Materi</span>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
