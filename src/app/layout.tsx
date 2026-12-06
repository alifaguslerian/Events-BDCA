import type { Metadata, Viewport } from "next";
import { Inter, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["600", "700", "800"],
  variable: "--font-display",
  display: "swap",
});

const appUrl =
  process.env.NEXT_PUBLIC_APP_URL?.trim() || "https://events.bidarcyberarmy.org";

export const viewport: Viewport = {
  themeColor: "#f7faff",
  colorScheme: "light",
};

export const metadata: Metadata = {
  metadataBase: new URL(appUrl),
  title: {
    default: "BDCA Events — Bina Darma Cyber Army",
    template: "%s | BDCA Events",
  },
  description:
    "Pusat pendaftaran event, workshop, dan arsip dokumentasi kegiatan Bina Darma Cyber Army (BDCA) Universitas Bina Darma.",
  icons: {
    icon: [
      { url: "/assets/bdca-emblem-96.webp", type: "image/webp", sizes: "96x96" },
    ],
    apple: [{ url: "/assets/bdca-emblem-96.webp", type: "image/webp" }],
  },
  openGraph: {
    type: "website",
    locale: "id_ID",
    siteName: "BDCA Events",
    title: "BDCA Events — Bina Darma Cyber Army",
    description:
      "Pusat pendaftaran event, workshop, dan arsip dokumentasi kegiatan Bina Darma Cyber Army (BDCA).",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="id"
      className={`${inter.variable} ${plusJakartaSans.variable}`}
    >
      <body className="min-h-dvh bg-background font-sans text-foreground antialiased">
        {children}
      </body>
    </html>
  );
}
