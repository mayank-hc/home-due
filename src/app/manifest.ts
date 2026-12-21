import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "HomeDue",
    short_name: "HomeDue",
    start_url: "/",
    display: "standalone",
    background_color: "#fbfaf5",
    theme_color: "#113e39",
    icons: [192, 512].map((n) => ({
      src: "/home-" + n + ".png",
      sizes: n + "x" + n,
      type: "image/png",
    })),
  };
}
