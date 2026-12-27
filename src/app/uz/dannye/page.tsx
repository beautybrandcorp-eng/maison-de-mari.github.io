import type { Metadata } from "next";
import { PrivacyPage } from "@/components/ui/privacy-page";
import { PRIVACY } from "@/data/privacy";

const t = PRIVACY.uz;

export const metadata: Metadata = {
  title: `${t.title} — Maison De Mari`,
  description: t.lead,
  alternates: { canonical: "/uz/dannye/", languages: { ru: "/dannye/", uz: "/uz/dannye/", "x-default": "/dannye/" } },
};

export default function Page() {
  return <PrivacyPage t={t} />;
}
