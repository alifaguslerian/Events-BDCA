import type { Metadata } from "next";
import { LoginForm } from "@/components/admin/LoginForm";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Masuk Admin",
  description: "Halaman masuk pengurus Bina Darma Cyber Army.",
  robots: {
    index: false,
    follow: false,
  },
};

interface AdminLoginPageProps {
  searchParams: Promise<{ next?: string | string[] }>;
}

function resolveSafeNextPath(nextParam: string | string[] | undefined): string {
  const raw = Array.isArray(nextParam) ? nextParam[0] : nextParam;
  if (!raw) {
    return "/admin";
  }
  // Prevent open redirects and self-redirect loops: only allow internal /admin paths.
  if (
    (raw === "/admin" ||
      raw.startsWith("/admin/") ||
      raw.startsWith("/admin?")) &&
    !raw.startsWith("/admin/login") &&
    !raw.includes("\\")
  ) {
    return raw;
  }
  return "/admin";
}

export default async function AdminLoginPage({
  searchParams,
}: AdminLoginPageProps) {
  const resolvedSearchParams = await searchParams;
  const nextPath = resolveSafeNextPath(resolvedSearchParams.next);

  return (
    <main className="flex min-h-dvh items-center justify-center bg-background px-4 py-12">
      <div className="w-full max-w-sm space-y-6">
        <div className="space-y-1 text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
            BDCA Events
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Masuk Admin</CardTitle>
            <CardDescription>
              Kelola event, data peserta, dan dokumentasi kegiatan Bina Darma
              Cyber Army.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <LoginForm nextPath={nextPath} />
          </CardContent>
          <CardFooter>
            Akses terbatas untuk pengurus BDCA. Hubungi Super Admin jika
            membutuhkan akun.
          </CardFooter>
        </Card>
      </div>
    </main>
  );
}
