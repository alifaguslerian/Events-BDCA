"use client";

import {
  AlertCircle,
  CheckCircle2,
  KeyRound,
  Loader2,
  Power,
  ShieldCheck,
  UserPlus,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import * as React from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { UserRole } from "@/db/schema";
import { formatDateTimeWib } from "@/lib/format";

export interface SerializedAdminUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  isActive: boolean;
  createdAtIso: string;
}

interface UsersManagerProps {
  currentUserId: string;
  initialUsers: SerializedAdminUser[];
}

export function UsersManager({
  currentUserId,
  initialUsers,
}: UsersManagerProps) {
  const router = useRouter();
  const [users, setUsers] = React.useState<SerializedAdminUser[]>(initialUsers);

  // Create form state
  const [showCreateForm, setShowCreateForm] = React.useState(false);
  const [newName, setNewName] = React.useState("");
  const [newEmail, setNewEmail] = React.useState("");
  const [newPassword, setNewPassword] = React.useState("");
  const [isCreating, setIsCreating] = React.useState(false);

  // Action feedback
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [successMessage, setSuccessMessage] = React.useState<string | null>(
    null,
  );
  const [togglingId, setTogglingId] = React.useState<string | null>(null);

  // Reset password modal state
  const [resetTarget, setResetTarget] =
    React.useState<SerializedAdminUser | null>(null);
  const [resetPasswordInput, setResetPasswordInput] = React.useState("");
  const [isResetting, setIsResetting] = React.useState(false);
  const [resetError, setResetError] = React.useState<string | null>(null);
  const resetDialogRef = React.useRef<HTMLDivElement | null>(null);
  const resetInputRef = React.useRef<HTMLInputElement | null>(null);

  React.useEffect(() => {
    if (!resetTarget) {
      return;
    }

    const previouslyFocused = document.activeElement as HTMLElement | null;
    resetInputRef.current?.focus();

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !isResetting) {
        setResetTarget(null);
      } else if (e.key === "Tab" && resetDialogRef.current) {
        const focusables = resetDialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), [href], [tabindex]:not([tabindex="-1"])',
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
  }, [resetTarget, isResetting]);

  const activeSuperAdminCount = React.useMemo(
    () => users.filter((u) => u.role === "SUPER_ADMIN" && u.isActive).length,
    [users],
  );

  async function handleCreateUser(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    setIsCreating(true);

    try {
      const response = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newName.trim(),
          email: newEmail.trim().toLowerCase(),
          password: newPassword,
        }),
      });

      const body = (await response.json().catch(() => null)) as {
        data?: {
          id: string;
          name: string;
          email: string;
          role: UserRole;
          isActive: boolean;
          createdAt: string;
        };
        message?: string;
        error?: { message?: string };
      } | null;

      if (!response.ok || !body?.data) {
        setErrorMessage(
          body?.error?.message ?? "Gagal membuat akun panitia baru.",
        );
        return;
      }

      const created: SerializedAdminUser = {
        id: body.data.id,
        name: body.data.name,
        email: body.data.email,
        role: body.data.role,
        isActive: body.data.isActive,
        createdAtIso: body.data.createdAt,
      };

      setUsers((prev) => [created, ...prev]);
      setNewName("");
      setNewEmail("");
      setNewPassword("");
      setShowCreateForm(false);
      setSuccessMessage(
        body.message ?? `Akun panitia "${created.name}" berhasil dibuat.`,
      );
      router.refresh();
    } catch {
      setErrorMessage("Koneksi ke server terputus. Silakan coba lagi.");
    } finally {
      setIsCreating(false);
    }
  }

  async function handleToggleActive(target: SerializedAdminUser) {
    const nextState = !target.isActive;
    const confirmed = window.confirm(
      nextState
        ? `Aktifkan kembali akun "${target.name}" (${target.email})?`
        : `Nonaktifkan akun "${target.name}" (${target.email})? Seluruh sesi login aktif milik akun ini akan langsung diputus.`,
    );
    if (!confirmed) {
      return;
    }

    setTogglingId(target.id);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const response = await fetch(`/api/admin/users/${target.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: nextState }),
      });

      const body = (await response.json().catch(() => null)) as {
        data?: { isActive: boolean };
        message?: string;
        error?: { message?: string };
      } | null;

      if (!response.ok || !body?.data) {
        setErrorMessage(
          body?.error?.message ?? "Gagal memperbarui status akun.",
        );
        return;
      }

      setUsers((prev) =>
        prev.map((u) =>
          u.id === target.id ? { ...u, isActive: body.data!.isActive } : u,
        ),
      );
      setSuccessMessage(
        body.message ??
          (nextState
            ? `Akun "${target.name}" berhasil diaktifkan kembali.`
            : `Akun "${target.name}" telah dinonaktifkan dan sesinya diputus.`),
      );
      router.refresh();
    } catch {
      setErrorMessage("Koneksi ke server terputus. Silakan coba lagi.");
    } finally {
      setTogglingId(null);
    }
  }

  async function handleResetPassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!resetTarget) {
      return;
    }

    setResetError(null);
    setIsResetting(true);

    try {
      const response = await fetch(`/api/admin/users/${resetTarget.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ newPassword: resetPasswordInput }),
      });

      const body = (await response.json().catch(() => null)) as {
        message?: string;
        error?: { message?: string };
      } | null;

      if (!response.ok) {
        setResetError(
          body?.error?.message ?? "Gagal mengatur ulang kata sandi.",
        );
        return;
      }

      setSuccessMessage(
        body?.message ??
          `Kata sandi untuk "${resetTarget.name}" berhasil direset dan seluruh sesi aktifnya telah diputus.`,
      );
      setResetTarget(null);
      setResetPasswordInput("");
      router.refresh();
    } catch {
      setResetError("Koneksi ke server terputus. Silakan coba lagi.");
    } finally {
      setIsResetting(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Top Action Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-[var(--muted-ink)] tabular-nums">
          Total{" "}
          <strong className="font-semibold text-[var(--ink)]">
            {users.length}
          </strong>{" "}
          akun terdaftar ({activeSuperAdminCount} Super Admin aktif)
        </p>

        <button
          type="button"
          onClick={() => {
            setShowCreateForm((prev) => !prev);
            setErrorMessage(null);
            setSuccessMessage(null);
          }}
          className="btn-bdca-primary inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 px-4 text-xs"
        >
          <UserPlus className="h-4 w-4" aria-hidden="true" />
          <span>
            {showCreateForm ? "Tutup Form Tambah" : "Tambah Akun Panitia"}
          </span>
        </button>
      </div>

      {errorMessage ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-[#fecaca] bg-[#fef2f2] px-4 py-3 text-sm text-[#991b1b]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{errorMessage}</span>
        </div>
      ) : null}

      {successMessage ? (
        <div
          role="status"
          className="flex items-start gap-2 rounded-xl border border-[#b7e4f2] bg-[#e1f6fc] px-4 py-3 text-sm text-[#076982]"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{successMessage}</span>
        </div>
      ) : null}

      {/* Create COMMITTEE Form */}
      {showCreateForm ? (
        <form
          onSubmit={handleCreateUser}
          className="space-y-4 rounded-xl border border-[var(--line)] bg-white p-5 sm:p-6"
        >
          <div>
            <h2 className="font-display text-base font-bold text-[var(--ink)]">
              Buat Akun Panitia Baru
            </h2>
            <p className="mt-0.5 text-xs text-[var(--muted-ink)]">
              Akun baru otomatis diberi hak akses Panitia (kelola event,
              pendaftar, dan dokumentasi). Promosi ke Super Admin tidak tersedia
              melalui form ini.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="new-user-name">Nama Lengkap</Label>
              <Input
                id="new-user-name"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Nama panitia"
                required
                minLength={2}
                disabled={isCreating}
                className="min-h-[44px]"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="new-user-email">Email Login</Label>
              <Input
                id="new-user-email"
                type="email"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="panitia@bidarcyberarmy.org"
                required
                disabled={isCreating}
                className="min-h-[44px]"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="new-user-password">Kata Sandi Awal</Label>
              <Input
                id="new-user-password"
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Minimal 8 karakter"
                required
                minLength={8}
                disabled={isCreating}
                className="min-h-[44px]"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              disabled={isCreating}
              className="inline-flex min-h-[44px] cursor-pointer items-center rounded-lg border border-[var(--line)] bg-white px-4 text-xs font-semibold text-[var(--ink)] hover:bg-[#f7faff]"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isCreating}
              className="btn-bdca-primary inline-flex min-h-[44px] cursor-pointer items-center gap-2 px-5 text-xs disabled:opacity-60"
            >
              {isCreating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Membuat...</span>
                </>
              ) : (
                <span>Simpan Akun Panitia</span>
              )}
            </button>
          </div>
        </form>
      ) : null}

      {/* Accounts Table */}
      <div className="overflow-hidden rounded-xl border border-[var(--line)] bg-white">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[var(--line)] bg-[#f7faff] text-xs font-semibold uppercase tracking-[0.08em] text-[var(--muted-ink)]">
                <th scope="col" className="px-4 py-3">Nama &amp; Email</th>
                <th scope="col" className="px-4 py-3">Role</th>
                <th scope="col" className="px-4 py-3">Status</th>
                <th scope="col" className="px-4 py-3">Dibuat</th>
                <th scope="col" className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--line)]">
              {users.map((item) => {
                const isLastSuperAdmin =
                  item.role === "SUPER_ADMIN" &&
                  item.isActive &&
                  activeSuperAdminCount <= 1;
                const isSelf = item.id === currentUserId;

                return (
                  <tr key={item.id} className="align-middle hover:bg-[#f7faff]/60">
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-2">
                        <p className="font-semibold text-[var(--ink)]">
                          {item.name}
                        </p>
                        {isSelf ? (
                          <span className="rounded-full bg-[#edf5fd] px-2 py-0.5 text-[10px] font-bold text-[#0c3687]">
                            Anda
                          </span>
                        ) : null}
                      </div>
                      <p className="text-xs text-[var(--muted-ink)]">
                        {item.email}
                      </p>
                    </td>

                    <td className="whitespace-nowrap px-4 py-3.5">
                      {item.role === "SUPER_ADMIN" ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-[#bfd7fa] bg-[#dce9fc] px-2.5 py-0.5 text-xs font-bold text-[#0c3687]">
                          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Super Admin</span>
                        </span>
                      ) : (
                        <span className="inline-flex rounded-full border border-[var(--line)] bg-[#f7faff] px-2.5 py-0.5 text-xs font-semibold text-[var(--muted-ink)]">
                          Panitia
                        </span>
                      )}
                    </td>

                    <td className="whitespace-nowrap px-4 py-3.5">
                      {item.isActive ? (
                        <span className="inline-flex rounded-full border border-[#b7e4f2] bg-[#e1f6fc] px-2.5 py-0.5 text-xs font-semibold text-[#076982]">
                          Aktif
                        </span>
                      ) : (
                        <span className="inline-flex rounded-full border border-[#fecaca] bg-[#fef2f2] px-2.5 py-0.5 text-xs font-semibold text-[#b91c1c]">
                          Nonaktif
                        </span>
                      )}
                    </td>

                    <td className="whitespace-nowrap px-4 py-3.5 text-xs text-[var(--muted-ink)] tabular-nums">
                      {formatDateTimeWib(item.createdAtIso)}
                    </td>

                    <td className="whitespace-nowrap px-4 py-3.5 text-right">
                      <div className="inline-flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setResetTarget(item);
                            setResetPasswordInput("");
                            setResetError(null);
                          }}
                          className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--line)] bg-white px-3 text-xs font-semibold text-[var(--ink)] transition-colors hover:border-[var(--accent-brand)] hover:text-[var(--accent-brand)]"
                        >
                          <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Reset Sandi</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleToggleActive(item)}
                          disabled={
                            togglingId === item.id || isLastSuperAdmin
                          }
                          title={
                            isLastSuperAdmin
                              ? "Tidak dapat menonaktifkan satu-satunya Super Admin aktif"
                              : undefined
                          }
                          className={
                            item.isActive
                              ? "inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-lg border border-[#fecaca] bg-white px-3 text-xs font-semibold text-[#b91c1c] transition-colors hover:bg-[#fef2f2] disabled:cursor-not-allowed disabled:opacity-45"
                              : "inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-lg border border-[#b7e4f2] bg-[#e1f6fc] px-3 text-xs font-semibold text-[#076982] transition-colors hover:bg-[#cbeff9] disabled:opacity-45"
                          }
                        >
                          {togglingId === item.id ? (
                            <Loader2
                              className="h-3.5 w-3.5 animate-spin"
                              aria-hidden="true"
                            />
                          ) : (
                            <Power className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          <span>
                            {item.isActive ? "Nonaktifkan" : "Aktifkan"}
                          </span>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Reset Password Modal */}
      {resetTarget ? (
        <div
          ref={resetDialogRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-password-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#091224]/60 p-4"
          onClick={() => !isResetting && setResetTarget(null)}
        >
          <div
            className="w-full max-w-md space-y-4 rounded-xl border border-[var(--line)] bg-white p-5 sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2
                  id="reset-password-modal-title"
                  className="font-display text-lg font-bold text-[var(--ink)]"
                >
                  Reset Kata Sandi
                </h2>
                <p className="mt-0.5 text-xs text-[var(--muted-ink)]">
                  {resetTarget.name} ({resetTarget.email})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setResetTarget(null)}
                disabled={isResetting}
                aria-label="Tutup dialog reset kata sandi"
                className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-lg border border-[var(--line)] text-[var(--muted-ink)] hover:text-[var(--ink)]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <p className="rounded-lg border border-[#fde68a] bg-[#fffbeb] px-3.5 py-2.5 text-xs text-[#92400e]">
              Seluruh sesi login aktif milik akun ini akan langsung terputus
              setelah kata sandi diperbarui.
            </p>

            {resetError ? (
              <div
                role="alert"
                className="rounded-lg border border-[#fecaca] bg-[#fef2f2] px-3.5 py-2.5 text-xs text-[#991b1b]"
              >
                {resetError}
              </div>
            ) : null}

            <form onSubmit={handleResetPassword} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="reset-password-input">Kata Sandi Baru</Label>
                <Input
                  ref={resetInputRef}
                  id="reset-password-input"
                  type="password"
                  value={resetPasswordInput}
                  onChange={(e) => setResetPasswordInput(e.target.value)}
                  placeholder="Minimal 8 karakter"
                  required
                  minLength={8}
                  disabled={isResetting}
                  className="min-h-[44px]"
                />
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setResetTarget(null)}
                  disabled={isResetting}
                  className="inline-flex min-h-[44px] cursor-pointer items-center rounded-lg border border-[var(--line)] bg-white px-4 text-xs font-semibold text-[var(--ink)]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isResetting}
                  className="btn-bdca-primary inline-flex min-h-[44px] cursor-pointer items-center gap-2 px-5 text-xs disabled:opacity-60"
                >
                  {isResetting ? (
                    <>
                      <Loader2
                        className="h-4 w-4 animate-spin"
                        aria-hidden="true"
                      />
                      <span>Menyimpan...</span>
                    </>
                  ) : (
                    <span>Simpan Kata Sandi Baru</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
