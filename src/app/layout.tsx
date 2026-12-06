import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  applicationName: "Netizen Gakure",
  title: {
    default: "Netizen Gakure — Dunia Milik Warga",
    template: "%s | Netizen Gakure",
  },
  description: "Jelajahi dunia milik warga. Bangun rumah, temukan profesi, dan ikut membentuk masa depan Netizen Gakure.",
  icons: {
    icon: [
      { url: "/favicon-32x32.png", sizes: "32x32", type: "image/png" },
      { url: "/netizen-gakure-emblem.png", sizes: "512x512", type: "image/png" },
    ],
    apple: "/apple-touch-icon.png",
  },
  openGraph: {
    type: "website",
    locale: "id_ID",
    siteName: "Netizen Gakure",
    title: "Netizen Gakure — Dunia Milik Warga",
    description: "Sebuah dunia digital yang dibangun bersama warganya.",
    images: [{ url: "/netizen-gakure-logo.png", width: 1254, height: 1254, alt: "Logo Netizen Gakure — Dunia Milik Warga" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Netizen Gakure — Dunia Milik Warga",
    description: "Sebuah dunia digital yang dibangun bersama warganya.",
    images: ["/netizen-gakure-logo.png"],
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="id"><body>{children}</body></html>;
}
