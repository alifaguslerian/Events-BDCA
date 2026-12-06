"use client";

import { AlertCircle, AlertTriangle, Loader2, X } from "lucide-react";
import * as React from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export interface EditableParticipantData {
  id: string;
  nim: string | null;
  whatsapp: string;
  fullName: string;
  email: string;
  institution: string | null;
  prodi: string | null;
}

interface ParticipantCorrectionModalProps {
  participant: EditableParticipantData;
  onClose: () => void;
  onSaved: (updated: EditableParticipantData) => void;
}

export function ParticipantCorrectionModal({
  participant,
  onClose,
  onSaved,
}: ParticipantCorrectionModalProps) {
  const [fullName, setFullName] = React.useState(participant.fullName);
  const [whatsapp, setWhatsapp] = React.useState(participant.whatsapp);
  const [nim, setNim] = React.useState(participant.nim ?? "");
  const [email, setEmail] = React.useState(participant.email ?? "");
  const [prodi, setProdi] = React.useState(participant.prodi ?? "");
  const [institution, setInstitution] = React.useState(
    participant.institution ?? "",
  );
  const [reason, setReason] = React.useState("");

  const [isSaving, setIsSaving] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const dialogRef = React.useRef<HTMLDivElement | null>(null);
  const firstInputRef = React.useRef<HTMLInputElement | null>(null);

  React.useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null;
    firstInputRef.current?.focus();

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !isSaving) {
        onClose();
      } else if (e.key === "Tab" && dialogRef.current) {
        const focusables = dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [href], [tabindex]:not([tabindex="-1"])',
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
      previouslyFocused?.focus();
    };
  }, [isSaving, onClose]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setIsSaving(true);

    try {
      const response = await fetch(`/api/admin/participants/${participant.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: fullName.trim(),
          whatsapp: whatsapp.trim(),
          nim: nim.trim() || null,
          email: email.trim(),
          prodi: prodi.trim() || null,
          institution: institution.trim() || null,
          reason: reason.trim() || null,
        }),
      });

      const body = (await response.json().catch(() => null)) as {
        data?: EditableParticipantData;
        error?: { message?: string };
      } | null;

      if (!response.ok || !body?.data) {
        // Keep all form inputs intact on 409 Conflict / validation error.
        setErrorMessage(
          body?.error?.message ?? "Gagal menyimpan koreksi identitas peserta.",
        );
        return;
      }

      onSaved(body.data);
    } catch {
      setErrorMessage("Koneksi ke server terputus. Silakan coba lagi.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="corr-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#091224]/60 p-4"
      onClick={() => !isSaving && onClose()}
    >
      <div
        className="max-h-[90dvh] w-full max-w-xl overflow-y-auto rounded-xl border border-[var(--line)] bg-white p-5 sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2
              id="corr-modal-title"
              className="font-display text-lg font-bold text-[var(--ink)]"
            >
              Koreksi Identitas Master Peserta
            </h2>
            <p className="mt-0.5 text-xs text-[var(--muted-ink)]">
              Khusus Super Admin untuk memperbaiki typo data inti peserta.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            aria-label="Tutup modal koreksi peserta"
            className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-lg border border-[var(--line)] text-[var(--muted-ink)] hover:text-[var(--ink)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-[#fde68a] bg-[#fffbeb] px-3.5 py-2.5 text-xs text-[#92400e]">
          <AlertTriangle
            className="mt-0.5 h-4 w-4 shrink-0"
            aria-hidden="true"
          />
          <span>
            Perubahan <strong>WhatsApp</strong> dan <strong>NIM</strong>{" "}
            berlaku pada profil master lintas seluruh event dan akan otomatis
            dinormalisasi. Nilai sebelum &amp; sesudah perubahan dicatat ke{" "}
            <strong>Audit Log</strong>.
          </span>
        </div>

        {errorMessage ? (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2 rounded-lg border border-[#fecaca] bg-[#fef2f2] px-3.5 py-2.5 text-xs text-[#991b1b]"
          >
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0"
              aria-hidden="true"
            />
            <span>{errorMessage}</span>
          </div>
        ) : null}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="corr-full-name">Nama Lengkap</Label>
              <Input
                ref={firstInputRef}
                id="corr-full-name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
                minLength={2}
                disabled={isSaving}
                className="min-h-[44px]"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="corr-wa">Nomor WhatsApp</Label>
              <Input
                id="corr-wa"
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                placeholder="08... atau 628..."
                required
                disabled={isSaving}
                className="min-h-[44px] tabular-nums"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="corr-nim">NIM (Kosongkan jika eksternal)</Label>
              <Input
                id="corr-nim"
                value={nim}
                onChange={(e) => setNim(e.target.value)}
                placeholder="Opsional"
                disabled={isSaving}
                className="min-h-[44px] tabular-nums"
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="corr-email">Email</Label>
              <Input
                id="corr-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Opsional"
                disabled={isSaving}
                className="min-h-[44px]"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="corr-prodi">Program Studi</Label>
              <Input
                id="corr-prodi"
                value={prodi}
                onChange={(e) => setProdi(e.target.value)}
                placeholder="Opsional"
                disabled={isSaving}
                className="min-h-[44px]"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="corr-institution">Instansi / Kampus</Label>
              <Input
                id="corr-institution"
                value={institution}
                onChange={(e) => setInstitution(e.target.value)}
                placeholder="Opsional"
                disabled={isSaving}
                className="min-h-[44px]"
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="corr-reason">Alasan Koreksi (Opsional)</Label>
              <Input
                id="corr-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Contoh: Perbaikan typo 1 digit NIM sesuai KTM peserta"
                maxLength={300}
                disabled={isSaving}
                className="min-h-[44px]"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="inline-flex min-h-[44px] cursor-pointer items-center rounded-lg border border-[var(--line)] bg-white px-4 text-xs font-semibold text-[var(--ink)] hover:bg-[#f7faff]"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="btn-bdca-primary inline-flex min-h-[44px] cursor-pointer items-center gap-2 px-5 text-xs disabled:opacity-60"
            >
              {isSaving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Menyimpan...</span>
                </>
              ) : (
                <span>Simpan Koreksi</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
