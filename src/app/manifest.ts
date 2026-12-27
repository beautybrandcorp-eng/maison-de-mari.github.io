import type { MetadataRoute } from "next";

// статический экспорт для GitHub Pages: файл собирается при сборке
export const dynamic = "force-static";

/** «Добавить на экран «Домой»»: имя, цвета и иконка MDM */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Maison De Mari — парфюмерный бутик в Ташкенте",
    short_name: "De Mari",
    description: "Распив 5 и 10 мл и полные флаконы в наличии.",
    start_url: "/",
    display: "standalone",
    background_color: "#f7f4ef",
    theme_color: "#f1efea",
    lang: "ru",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
    ],
  };
}
