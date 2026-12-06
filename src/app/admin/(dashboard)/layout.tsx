import type { Metadata } from "next";
import { AdminShell } from "@/components/admin/admin-shell";
import { requireStaffOrRedirect } from "@/lib/auth";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  robots: {
    index: false,
    follow: false,
  },
};

export default async function AdminDashboardLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const staff = await requireStaffOrRedirect();

  return (
    <AdminShell
      user={{
        name: staff.user.name,
        email: staff.user.email,
        role: staff.user.role,
      }}
    >
      {children}
    </AdminShell>
  );
}
