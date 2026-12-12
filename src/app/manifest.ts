import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Quelli del Giovedì",
    short_name: "Giovedì",
    description: "Partite, statistiche, pagelle e premi del calcetto del giovedì.",
    lang: "it",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#0b0d0c",
    theme_color: "#0b0d0c",
    categories: ["sports"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Nuova partita", url: "/partite/nuova", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Classifiche", url: "/classifiche", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
