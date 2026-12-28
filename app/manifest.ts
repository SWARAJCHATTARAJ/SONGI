import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "songi — visual multi-agent builder",
    short_name: "songi",
    description: "Build, wire, and test multi-agent AI workflows.",
    start_url: "/agents",
    display: "standalone",
    background_color: "#0E0E10",
    theme_color: "#151518",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
