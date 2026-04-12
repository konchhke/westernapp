import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "School Desk",
    short_name: "School Desk",
    description: "School management: attendance, schedule, seating, and class roster.",
    start_url: "/",
    display: "standalone",
    background_color: "#f1f5f9",
    theme_color: "#e8eef7",
    orientation: "any",
    icons: [
      {
        src: "/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
    ],
  };
}
