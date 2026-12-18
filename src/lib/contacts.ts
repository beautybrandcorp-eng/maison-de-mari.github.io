/**
 * Куда писать, чтобы заказать: два менеджера в Telegram. Первый — основной (в кнопках «спросить», где ссылка одна).
 * Меняются здесь — и везде на сайте сразу: корзина, «Как заказать», вопросы и ответы, подвал, кнопки «спросить».
 */
export const MANAGERS = ["beautybranduzz", "Beautybrandcosmetics"] as const;
export type Manager = (typeof MANAGERS)[number];

/** ссылка на чат; с text — Telegram подставит готовое сообщение */
export const tgLink = (user: string, text?: string) => `https://t.me/${user}${text ? `?text=${encodeURIComponent(text)}` : ""}`;

/** одна ссылка «спросить / заказать» — основной менеджер */
export const ORDER_TG = tgLink(MANAGERS[0]);

/** «@beautybranduzz или @Beautybrandcosmetics» — для текстов */
export const MANAGERS_TEXT = MANAGERS.map((m) => `@${m}`).join(" или ");

/** телефон бутика — кнопка «Позвонить» в блоке «Магазины в Ташкенте» */
export const PHONE = "+998 90 049 88 80";
export const PHONE_TEL = "tel:+998900498880";
/** Telegram-канал бутика и WhatsApp по тому же номеру */
export const CHANNEL_TG = "https://t.me/Maisondemari";
export const WHATSAPP = "https://wa.me/998900498880";

/** магазины в Ташкенте (те же, что у BeautyBrand): метка на золотой монете и адрес */
export const STORES = [
  { badge: "Ц5", address: "проспект Шарафа Рашидова, 60" },
  { badge: "Ц1", address: "улица Буюк Ипак Йули, 26" },
] as const;

/** часы работы по дням с понедельника, минуты от полуночи по Ташкенту: [открытие, закрытие] */
export const HOURS: readonly (readonly [number, number])[] = [
  [8 * 60, 18 * 60],
  [8 * 60, 18 * 60],
  [8 * 60, 18 * 60],
  [8 * 60, 18 * 60],
  [8 * 60, 18 * 60],
  [8 * 60, 18 * 60],
  [10 * 60, 17 * 60],
];
