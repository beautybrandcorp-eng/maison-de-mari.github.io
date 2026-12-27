/** Адрес сайта (свой домен) — для полных ссылок: превью в Telegram/WhatsApp, карта сайта, разметка для поисковиков */
export const SITE = "https://www.maisondemari.store";

/** страница бутика на разных языках — поисковик покажет каждому свою */
export const LANGS = { ru: "/", uz: "/uz/", en: "/en/", "x-default": "/" };

/** Картинка превью ссылки: круглый стол витрины с флаконами (1200×630, снят с живой 3D-сцены) */
export const OG_IMAGE = { url: "/og/vitrina.jpg", width: 1200, height: 630, alt: "Круглая витрина Maison De Mari: стол с флаконами ароматов" };

/** Возврат — для Google: возврата нет, обмен — через менеджера (ответ в «Вопросах», /voprosy/#vozvrat) */
export const RETURNS = {
  "@type": "MerchantReturnPolicy",
  applicableCountry: "UZ",
  returnPolicyCategory: "https://schema.org/MerchantReturnNotPermitted",
  merchantReturnLink: `${SITE}/voprosy/#vozvrat`,
};
