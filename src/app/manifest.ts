import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Parcela",
    short_name: "Parcela",
    description: "Cada euro en su sitio.",
    lang: "es",
    start_url: "/panel",
    display: "standalone",
    background_color: "#f3f6f6",
    theme_color: "#f3f6f6",
    icons: [
      { src: "/icono-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icono-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icono-recortable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [{ name: "Apuntar", url: "/movimientos/nuevo" }],
  };
}
