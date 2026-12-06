import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Netizen Gakure — Dunia Milik Warga",
    short_name: "Netizen Gakure",
    description: "Sebuah dunia digital yang dibangun bersama warganya.",
    start_url: "/",
    display: "standalone",
    background_color: "#00311f",
    theme_color: "#064b32",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
