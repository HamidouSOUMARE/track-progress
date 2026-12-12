import type { MetadataRoute } from "next";
import { appNames } from "@/lib/app-name";

export default function manifest(): MetadataRoute.Manifest {
  const { name, shortName } = appNames();

  return {
    name,
    short_name: shortName,
    description: "Suivi de charges et de progression à la salle de sport",
    start_url: "/",
    display: "standalone",
    background_color: "#0b0d10",
    theme_color: "#0b0d10",
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "maskable" },
    ],
  };
}
