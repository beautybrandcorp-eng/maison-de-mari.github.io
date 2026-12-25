import { aromas, type AromaWithImages, type Gender } from "./aromas";
import { FAMILIES } from "./families";

/**
 * Страницы каталога для поиска: у каждого бренда — /brendy/<бренд>/, у каждого частого запроса — /duhi/<тема>/
 * (распив, женские, мужские, нишевые, семейства). Люди ищут по-разному: «духи Creed Ташкент», «распив духов»,
 * «ванильные духи» — и сразу попадают на нужный список, а не на общую главную.
 * Тексты — только то, что бутик уже говорит о себе на сайте; цен в тексте нет: они живые, на карточках.
 */

// ───────────────────────── бренды

/** «Dolce & Gabbana» → dolce-gabbana, «Hermès» → hermes, «Penhaligon’s» → penhaligons */
export const brandSlug = (brand: string) =>
  brand
    .normalize("NFD")
    .replace(/[\u0300-\u036f’']/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9а-я]+/g, "-")
    .replace(/^-|-$/g, "");

/** как бренд пишут по-русски (и полное имя, если на сайте сокращение) — этими словами его тоже ищут */
const BRAND_RU: Record<string, string> = {
  Amouage: "Амуаж",
  "Attar Collection": "Аттар Коллекшн",
  Bvlgari: "Булгари",
  Byredo: "Байредо",
  "Carolina Herrera": "Каролина Эррера",
  Chanel: "Шанель",
  Chopard: "Шопар",
  "Clive Christian": "Клайв Кристиан",
  Creed: "Крид",
  Dior: "Диор",
  "Dolce & Gabbana": "Дольче Габбана",
  "Dries Van Noten": "Дрис Ван Нотен",
  "Essential Parfums": "Эссеншиал Парфюмс",
  Gritti: "Гритти",
  Guerlain: "Герлен",
  Hermès: "Эрмес",
  Lattafa: "Латтафа",
  "Louis Vuitton": "Луи Виттон",
  "Maison Crivelli": "Мезон Кривелли",
  "Maison Francis Kurkdjian": "Мезон Франсис Куркджян",
  "Orto Parisi": "Орто Паризи",
  "Parfums de Marly": "Парфюмс де Марли",
  "Penhaligon’s": "Пенхалигонс",
  Prada: "Прада",
  "Tom Ford": "Том Форд",
  Versace: "Версаче",
  "Vilhelm Parfumerie": "Вильгельм Парфюмери",
  YSL: "Yves Saint Laurent, Ив Сен-Лоран",
  "Zielinski & Rozen": "Зелински и Розен",
};

export type BrandPage = { slug: string; name: string; ru?: string; items: AromaWithImages[] };
export const BRAND_PAGES: BrandPage[] = [...new Set(aromas.map((a) => a.brand))]
  .sort((a, b) => a.localeCompare(b, "en"))
  .map((name) => ({ slug: brandSlug(name), name, ru: BRAND_RU[name], items: aromas.filter((a) => a.brand === name) }));

/** страница бренда; null — страницы нет (бренд вписали в админке, в каталоге из кода его ещё не было) */
export const brandHref = (brand: string) => {
  const slug = brandSlug(brand);
  return BRAND_PAGES.some((b) => b.slug === slug) ? `/brendy/${slug}/` : null;
};

/** нишевые дома — те, для кого духи главное дело, в отличие от домов моды (Chanel, Dior…) */
const NICHE = new Set(
  [
    "Amouage", "Attar Collection", "Byredo", "Clive Christian", "Creed", "Essential Parfums", "Gritti", "Hormone Paris", "Maison Crivelli",
    "Maison Francis Kurkdjian", "Orto Parisi", "Parfums de Marly", "Penhaligon’s", "Riviera Californienne", "Vilhelm Parfumerie", "Zielinski & Rozen",
  ].map(brandSlug),
);

// ───────────────────────── темы

type Item = Pick<AromaWithImages, "slug" | "brand" | "gender" | "variants" | "usd" | "bottle" | "name">;
export type Topic = {
  slug: string;
  /** подпись на кнопке-ссылке */
  chip: string;
  h1: string;
  eyebrow: string;
  title: string;
  description: string;
  text: string[];
  has: (a: Item) => boolean;
};

const forWhom = (g: Gender) => (a: Item) => a.gender === g || a.gender === "unisex";
const family = (id: string) => {
  const slugs = new Set(FAMILIES.find((f) => f.id === id)?.items.map((a) => a.slug));
  return (a: Item) => slugs.has(a.slug);
};
const END = "Maison De Mari";
const WAYS = "Заказать можно на сайте — менеджер ответит в Telegram и подтвердит наличие и доставку по Ташкенту — или прийти в магазин.";

export const TOPICS: Topic[] = [
  {
    slug: "raspiv",
    chip: "Распив духов",
    h1: "Распив духов в Ташкенте",
    eyebrow: "5 и 10 мл",
    title: `Распив духов в Ташкенте — 5 и 10 мл, цены · ${END}`,
    description: "Духи на распив в Ташкенте: 5 и 10 мл ароматов Creed, Louis Vuitton, Chanel, Byredo, Maison Francis Kurkdjian и других. Цены в сумах, доставка по городу.",
    text: [
      "Распив (духи на разлив, отливант) — это аромат в маленьком флаконе на 5 или 10 мл. Так можно поносить его несколько дней и понять, ваш он или нет, прежде чем брать полный флакон.",
      `На карточке каждого аромата — цена в сумах. ${WAYS}`,
    ],
    has: (a) => !!a.variants?.some((v) => /^(5|10)\s*(ml|мл)$/i.test(v.label)),
  },
  {
    slug: "zhenskie",
    chip: "Женские духи",
    h1: "Женские духи в Ташкенте",
    eyebrow: "Для неё",
    title: `Женские духи в Ташкенте — купить флакон или распив · ${END}`,
    description: "Женские духи в Ташкенте: Chanel, Dior, Creed, YSL, Dolce & Gabbana, Lattafa и нишевые бренды. Распив 5 и 10 мл и полные флаконы, доставка по городу.",
    text: [
      "Женские ароматы бутика: от прозрачных цветочных и свежих до сладких, ванильных и пудровых. Здесь же унисекс — его одинаково носят и женщины, и мужчины.",
      `Не уверены в выборе — начните с распива. ${WAYS}`,
    ],
    has: forWhom("women"),
  },
  {
    slug: "muzhskie",
    chip: "Мужские духи",
    h1: "Мужские духи в Ташкенте",
    eyebrow: "Для него",
    title: `Мужские духи в Ташкенте — купить флакон или распив · ${END}`,
    description: "Мужские духи в Ташкенте: Bleu de Chanel, Creed, Louis Vuitton, Bvlgari, Parfums de Marly, Guerlain и другие. Распив 5 и 10 мл и полные флаконы, доставка по городу.",
    text: [
      "Мужские ароматы бутика: свежие цитрусовые на каждый день, древесные и пряные на вечер. Здесь же унисекс — многие нишевые ароматы созданы сразу для мужчин и женщин.",
      `Духи в подарок мужчине удобно выбрать по нотам: они указаны на странице каждого аромата. ${WAYS}`,
    ],
    has: forWhom("men"),
  },
  {
    slug: "uniseks",
    chip: "Унисекс",
    h1: "Духи унисекс в Ташкенте",
    eyebrow: "Для него и для неё",
    title: `Духи унисекс в Ташкенте — нишевые ароматы для двоих · ${END}`,
    description: "Ароматы унисекс в Ташкенте: Byredo, Tom Ford, Orto Parisi, Maison Crivelli, Hermès, Zielinski & Rozen и другие. Распив 5 и 10 мл и полные флаконы.",
    text: ["Ароматы, которые не делятся на женские и мужские: древесные, кожаные, чайные, цитрусовые. На каждой коже они звучат по-своему.", WAYS],
    has: (a) => a.gender === "unisex",
  },
  {
    slug: "nishevye",
    chip: "Нишевая парфюмерия",
    h1: "Нишевая парфюмерия в Ташкенте",
    eyebrow: "Парфюмерные дома",
    title: `Нишевая парфюмерия в Ташкенте — распив и флаконы · ${END}`,
    description: "Нишевые духи в Ташкенте: Creed, Maison Francis Kurkdjian, Byredo, Amouage, Orto Parisi, Parfums de Marly, Clive Christian и другие дома. Распив 5 и 10 мл.",
    text: [
      "Нишевая парфюмерия — ароматы домов, для которых духи — главное дело, а не дополнение к моде. В них чаще необычные сочетания: кожа с малиной, перец с шоколадом, ирис с деревом.",
      `Такой аромат лучше сначала поносить: для этого есть распив на 5 и 10 мл. ${WAYS}`,
    ],
    has: (a) => NICHE.has(brandSlug(a.brand)),
  },
  {
    slug: "flakony",
    chip: "Полные флаконы",
    h1: "Полные флаконы духов под заказ",
    eyebrow: "Привозим для вас",
    title: `Духи в полных флаконах в Ташкенте под заказ · ${END}`,
    description: "Полные флаконы духов под заказ в Ташкенте: Tom Ford, Creed, Amouage, Penhaligon’s, Louis Vuitton и другие. Срок привоза и наличие подскажет менеджер.",
    text: ["Полные флаконы мы привозим под заказ. Срок привоза менеджер назовёт, когда вы оформите заказ.", "Если с ароматом вы ещё не знакомы, начните с распива: почти у всех ароматов он есть на той же странице."],
    has: (a) => !!a.usd?.length || !!a.bottle,
  },
  {
    slug: "podarochnye-nabory",
    chip: "Подарочные наборы",
    h1: "Подарочные наборы духов",
    eyebrow: "В подарок",
    title: `Подарочные наборы духов в Ташкенте — Dior, Prada · ${END}`,
    description: "Подарочные наборы парфюмерии в Ташкенте: Miss Dior Holiday Set и Prada Paradoxe Set. Заказ на сайте, доставка по городу или магазин.",
    text: ["Готовые наборы от домов Dior и Prada — подарок, к которому не нужно ничего добавлять.", WAYS],
    has: (a) => /\b(set|набор)\b/i.test(a.name),
  },
  {
    slug: "cvetochnye",
    chip: "Цветочные",
    h1: "Цветочные духи",
    eyebrow: "Пион, роза, жасмин",
    title: `Цветочные духи в Ташкенте: роза, пион, жасмин · ${END}`,
    description: "Цветочные ароматы в Ташкенте: Creed Spring Flower, Chanel Coco Mademoiselle, Louis Vuitton Moon Tale и другие. Распив 5 и 10 мл и флаконы.",
    text: ["Роза, пион, жасмин и магнолия — от прозрачных и нежных до густых вечерних букетов.", WAYS],
    has: family("floral"),
  },
  {
    slug: "drevesnye",
    chip: "Древесные",
    h1: "Древесные духи",
    eyebrow: "Сандал, кедр, ветивер",
    title: `Древесные духи в Ташкенте: сандал, кедр, ветивер · ${END}`,
    description: "Древесные ароматы в Ташкенте: Creed Original Santal, Essential Parfums Bois Impérial, Byredo Animalique и другие. Распив 5 и 10 мл и флаконы.",
    text: ["Сандал, кедр, ветивер и пачули — спокойные, сухие и тёплые ароматы, которые одинаково уместны в офисе и вечером.", WAYS],
    has: family("woody"),
  },
  {
    slug: "sladkie-vanilnye",
    chip: "Сладкие и ванильные",
    h1: "Сладкие и ванильные духи",
    eyebrow: "Ваниль, тонка, какао",
    title: `Сладкие и ванильные духи в Ташкенте · ${END}`,
    description: "Сладкие духи с ванилью, карамелью и какао в Ташкенте: Tom Ford Tobacco Vanille, Parfums de Marly Althaïr, Lattafa Eclaire, Phlur Vanilla Skin и другие.",
    text: ["Гурманские ароматы: ваниль, карамель, какао, пралине и кофе. Тёплые, уютные, с заметным шлейфом — особенно хороши в холодную погоду.", WAYS],
    has: family("gourmand"),
  },
  {
    slug: "svezhie",
    chip: "Свежие",
    h1: "Свежие и цитрусовые духи",
    eyebrow: "Бергамот, лимон, зелень",
    title: `Свежие и цитрусовые духи в Ташкенте — на лето · ${END}`,
    description: "Свежие ароматы в Ташкенте: Hermès Un Jardin, Versace Cédrat de Diamante, Bvlgari Tygar, Creed Wild Vetiver и другие. Распив 5 и 10 мл и флаконы.",
    text: ["Бергамот, лимон, грейпфрут, зелёный чай и яблоко — лёгкие ароматы для жаркой погоды и на каждый день.", WAYS],
    has: family("fresh"),
  },
  {
    slug: "fruktovye",
    chip: "Фруктовые",
    h1: "Фруктовые духи",
    eyebrow: "Персик, малина, инжир",
    title: `Фруктовые духи в Ташкенте: малина, персик, инжир · ${END}`,
    description: "Фруктовые ароматы в Ташкенте: с малиной, персиком, грушей, инжиром и чёрной смородиной. Распив 5 и 10 мл и полные флаконы, доставка по городу.",
    text: ["Малина, персик, груша, слива и чёрная смородина — сочные, яркие ароматы с хорошим настроением.", WAYS],
    has: family("fruity"),
  },
  {
    slug: "pryanye",
    chip: "Пряные",
    h1: "Пряные духи",
    eyebrow: "Перец, корица, кардамон",
    title: `Пряные духи в Ташкенте: перец, корица, кардамон · ${END}`,
    description: "Пряные ароматы в Ташкенте: Orto Parisi Boccanera, Parfums de Marly Althaïr, Dries Van Noten Raving Rose и другие. Распив 5 и 10 мл и флаконы.",
    text: ["Перец, корица, кардамон, имбирь и шафран — ароматы с характером, которые согревают и запоминаются.", WAYS],
    has: family("spicy"),
  },
  {
    slug: "ambrovye",
    chip: "Амбровые",
    h1: "Амбровые и восточные духи",
    eyebrow: "Амбра, лабданум, бензоин",
    title: `Амбровые и восточные духи в Ташкенте · ${END}`,
    description: "Амбровые и восточные ароматы в Ташкенте: амбра, лабданум, бензоин, смолы. Распив 5 и 10 мл и полные флаконы, доставка по городу.",
    text: ["Амбра, лабданум, бензоин и смолы — тёплые, обволакивающие ароматы с восточным характером.", WAYS],
    has: family("amber"),
  },
  {
    slug: "muskusnye",
    chip: "Мускусные",
    h1: "Мускусные духи",
    eyebrow: "Мускус, амбретта, кашемир",
    title: `Мускусные духи в Ташкенте — аромат чистой кожи · ${END}`,
    description: "Мускусные ароматы в Ташкенте: Attar Collection Second Skin, Maison Francis Kurkdjian 724 и другие. Распив 5 и 10 мл и полные флаконы.",
    text: ["Белый мускус, амбретта и кашемировое дерево — мягкие ароматы чистоты, которые звучат близко к коже.", WAYS],
    has: family("musk"),
  },
  {
    slug: "pudrovye",
    chip: "Пудровые",
    h1: "Пудровые духи",
    eyebrow: "Ирис, фиалка, мимоза",
    title: `Пудровые духи в Ташкенте: ирис, фиалка, мимоза · ${END}`,
    description: "Пудровые ароматы в Ташкенте: с ирисом, фиалкой, мимозой и альдегидами — Creed Iris Debonair и другие. Распив 5 и 10 мл и полные флаконы.",
    text: ["Ирис, фиалка, гелиотроп и мимоза — бархатистые, сдержанные ароматы, похожие на дорогую пудру.", WAYS],
    has: family("powdery"),
  },
  {
    slug: "kozha-ud-tabak",
    chip: "Кожа, уд, табак",
    h1: "Духи с кожей, удом и табаком",
    eyebrow: "Кожа, уд, ладан, табак",
    title: `Духи с удом, кожей и табаком в Ташкенте · ${END}`,
    description: "Ароматы с удом, кожей, ладаном и табаком в Ташкенте: Penhaligon’s Halfeti Leather, Tom Ford Tobacco Vanille, Maison Crivelli Cuir Infrarouge и другие.",
    text: ["Кожа, уд, ладан и табак — глубокие вечерние ароматы для тех, кто любит заметный шлейф.", WAYS],
    has: family("leather"),
  },
];

/** какой список показывает страница: бренд или тема */
export type PageRef = { brand: string } | { topic: string };
export const inPage = (ref: PageRef, a: Item) => ("brand" in ref ? brandSlug(a.brand) === ref.brand : !!TOPICS.find((t) => t.slug === ref.topic)?.has(a));

/** ссылка-кнопка на страницу каталога */
export type Chip = { href: string; label: string };
export const TOPIC_CHIPS: Chip[] = TOPICS.map((t) => ({ href: `/duhi/${t.slug}/`, label: t.chip }));
export const BRAND_CHIPS: Chip[] = BRAND_PAGES.map((b) => ({ href: `/brendy/${b.slug}/`, label: b.name }));
