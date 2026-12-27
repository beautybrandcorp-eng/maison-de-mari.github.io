import type { MetadataRoute } from "next";
import { aromas } from "@/data/aromas";
import { BRAND_PAGES, TOPICS } from "@/data/catalog";
import { SITE } from "@/lib/site";

export const dynamic = "force-static";


/** карта сайта для Google и Яндекса: разделы, подборки, бренды и страница каждого аромата */
export default function sitemap(): MetadataRoute.Sitemap {
  const pages = ["/", "/aromaty/", "/brendy/", ...TOPICS.map((t) => `/duhi/${t.slug}/`), "/vitrina/", "/poisk/", "/voprosy/", "/dannye/", "/uz/", "/uz/dannye/", "/en/"];
  return [
    ...pages.map((p) => ({ url: `${SITE}${p}`, changeFrequency: "weekly" as const, priority: p === "/" ? 1 : 0.8 })),
    ...BRAND_PAGES.map((b) => ({ url: `${SITE}/brendy/${b.slug}/`, changeFrequency: "weekly" as const, priority: 0.7 })),
    ...aromas.map((a) => ({ url: `${SITE}/aromaty/${a.slug}/`, changeFrequency: "weekly" as const, priority: 0.7 })),
  ];
}
