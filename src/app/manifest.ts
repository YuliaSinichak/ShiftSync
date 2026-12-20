import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "ShiftSync — графік змін",
    short_name: "ShiftSync",
    start_url: "/dashboard",
    display: "standalone",
    background_color: "#F4F6F8",
    theme_color: "#0078BF",
    lang: "uk",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  };
}
