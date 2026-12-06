import { UsersManager } from "@/components/admin/users-manager";
import { requireSuperAdminOrRedirect } from "@/lib/auth";
import { listAdminUsers } from "@/lib/services/users";

export const dynamic = "force-dynamic";

export default async function AdminUsersPage() {
  const superAdmin = await requireSuperAdminOrRedirect();
  const users = await listAdminUsers();

  const serializedUsers = users.map((u) => ({
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    isActive: u.isActive,
    createdAtIso: u.createdAt.toISOString(),
  }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-extrabold tracking-[-0.03em] text-[var(--ink)]">
          Manajemen Akun Panitia
        </h1>
        <p className="mt-1 text-sm text-[var(--muted-ink)]">
          Kelola akses akun Panitia BDCA, nonaktifkan akun dengan pemutusan
          sesi instan, dan atur ulang kata sandi.
        </p>
      </div>

      <UsersManager
        currentUserId={superAdmin.user.id}
        initialUsers={serializedUsers}
      />
    </div>
  );
}
