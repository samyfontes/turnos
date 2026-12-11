import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "TurnOS",
    short_name: "TurnOS",
    description: "Agenda de turnos para tu barbería",
    start_url: "/panel",
    display: "standalone",
    background_color: "#f7f7f5",
    theme_color: "#111111",
    icons: [{ src: "/favicon.ico", sizes: "any", type: "image/x-icon" }],
  };
}
