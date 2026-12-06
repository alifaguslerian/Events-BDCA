import { AuditLogsViewer } from "@/components/admin/audit-logs-viewer";
import { requireSuperAdminOrRedirect } from "@/lib/auth";
import { listAuditLogs } from "@/lib/services/audit";

export const dynamic = "force-dynamic";

export default async function AdminAuditLogsPage() {
  await requireSuperAdminOrRedirect();

  const initialData = await listAuditLogs({ page: 1, limit: 25 });

  const serializedItems = initialData.items.map((item) => ({
    id: item.id,
    actorId: item.actorId,
    actorName: item.actorName,
    actorEmail: item.actorEmail,
    actorRole: item.actorRole,
    action: item.action,
    entityType: item.entityType,
    entityId: item.entityId,
    metadata: item.metadata,
    createdAtIso: item.createdAt.toISOString(),
  }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-extrabold tracking-[-0.03em] text-[var(--ink)]">
          Audit Log Sistem
        </h1>
        <p className="mt-1 text-sm text-[var(--muted-ink)]">
          Rekam jejak seluruh aksi administratif, koreksi identitas peserta,
          perubahan akun panitia, serta peringatan pembersihan media.
        </p>
      </div>

      <AuditLogsViewer
        initialItems={serializedItems}
        initialTotalCount={initialData.totalCount}
        initialTotalPages={initialData.totalPages}
        filterOptions={initialData.filterOptions}
      />
    </div>
  );
}
