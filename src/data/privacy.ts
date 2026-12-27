/**
 * Страница о персональных данных (/dannye/ и /uz/dannye/). Здесь только то, что сайт делает на самом деле:
 * submitOrder и track (src/lib/live.ts), submitReview (src/lib/reviews.ts), чек (src/lib/receipt.ts)
 * и что остаётся в браузере (cart, saved, stories, FORM_KEY в cart-drawer.tsx). Поменялся код — поправить и текст, и дату.
 * Опирается на Закон «О персональных данных» (ЗРУ-547 в редакции ЗРУ-1125 от 26.03.2026) и ПКМ №415 от 29.07.2026.
 */
export type PrivacyText = {
  lang: "ru" | "uz";
  eyebrow: string;
  title: string;
  lead: string;
  /** та же страница на другом языке */
  other: { href: string; label: string; lang: "ru" | "uz" };
  /** что получаем: [что это, какие данные, зачем] */
  dataTitle: string;
  data: [title: string, what: string, why: string][];
  sections: { title: string; text?: string; list?: string[] }[];
  updated: string;
  card: {
    title: string;
    shop: string;
    /** адреса в написании этого языка — в том же порядке, что STORES */
    addresses: string[];
    text: string;
    remove: string;
    removeMsg: string;
    ask: string;
    askMsg: string;
  };
};

export const PRIVACY: Record<"ru" | "uz", PrivacyText> = {
  ru: {
    lang: "ru",
    eyebrow: "Покупателям",
    title: "Персональные данные",
    lead: "Какие данные собирает сайт Maison De Mari, зачем они нужны и как попросить их удалить.",
    other: { href: "/uz/dannye/", label: "O‘zbekcha", lang: "uz" },
    dataTitle: "Что мы получаем и зачем",
    data: [
      ["Заказ", "Имя, телефон, адрес доставки, комментарий, ароматы и сумма.", "Чтобы подтвердить заказ, привезти его и оформить обмен."],
      ["Отзыв", "Имя, оценка и текст.", "После проверки они появятся на сайте рядом с ароматом. Фамилию указывать не нужно."],
      [
        "Просмотры и поиск",
        "Какие ароматы смотрят, добавляют в корзину и в избранное, что ищут на сайте.",
        "Чтобы знать, что привезти. Кто именно смотрел, мы не записываем.",
      ],
    ],
    sections: [
      {
        title: "Как вы даёте согласие",
        text: "Отправляя заказ или отзыв, вы соглашаетесь на обработку данных, которые в нём указали. Заказ сохраняется в базе бутика, когда вы нажимаете кнопку «Отправить», даже если само сообщение в Telegram вы не отправили. Если не хотите оставлять данные на сайте, приходите за покупкой в бутик.",
      },
      {
        title: "Кто видит данные",
        list: [
          "Сотрудницы бутика: у каждой свой логин и пароль.",
          "Telegram: заказ приходит менеджеру в чат, там действуют правила Telegram.",
          "Supabase: в этой базе хранятся заказы и отзывы.",
          "GitHub: на его серверах работает сайт, для безопасности он записывает IP-адреса посетителей.",
          "Государственные органы, если этого требует закон.",
        ],
      },
      {
        title: "Где и сколько хранятся данные",
        text: "База находится в Германии, во Франкфурте. Эта страна входит в утверждённый Кабинетом Министров перечень государств с адекватной защитой персональных данных. Данные заказа храним, пока они нужны для доставки или обмена. Отзыв остаётся на сайте, пока вы не попросите его убрать.",
      },
      {
        title: "Что остаётся в вашем браузере",
        text: "Корзина, избранное, просмотренные истории и уведомления, чеки, а также имя, телефон и адрес из последнего заказа, чтобы не вводить их заново. Всё это хранится на вашем устройстве. Чтобы стереть, очистите данные сайта в настройках браузера.",
      },
      {
        title: "Что записано в чеке",
        text: "В QR-коде и в ссылке на чек есть номер, дата, адрес доставки, ароматы и сумма. Имени и телефона в них нет. Адрес увидит каждый, кто откроет ссылку, поэтому не публикуйте чек и показывайте его только тем, кому доверяете.",
      },
      {
        title: "Ваши права",
        text: "Они закреплены в Законе Республики Узбекистан «О персональных данных» от 2 июля 2019 года № ЗРУ-547.",
        list: [
          "Узнать, какие ваши данные у нас есть, откуда они и кто их видит.",
          "Исправить или дополнить их: сделаем это не позднее трёх дней после обращения.",
          "Отозвать согласие, приостановить обработку или попросить удалить данные.",
          "Обратиться в уполномоченный государственный орган или в суд.",
        ],
      },
      { title: "Если правила изменятся", text: "Новая версия появится на этой странице, а дата внизу обновится." },
    ],
    updated: "Обновлено 27 декабря 2026 года",
    card: {
      title: "Кто отвечает за данные",
      shop: "Бутик Maison De Mari",
      addresses: ["Ташкент, Ц5, проспект Шарафа Рашидова,\u00a060", "Ташкент, Ц1, улица Буюк Ипак Йули,\u00a026"],
      text: "Напишите менеджеру или позвоните. Назовите номер чека или телефон из заказа, чтобы мы нашли ваши данные.",
      ask: "Узнать, что у вас есть",
      askMsg: "Здравствуйте! Хочу узнать, какие мои персональные данные есть у бутика Maison De Mari. Номер чека или телефон из заказа: ",
      remove: "Удалить мои данные",
      removeMsg: "Здравствуйте! Прошу удалить мои персональные данные с сайта Maison De Mari. Номер чека или телефон из заказа: ",
    },
  },
  uz: {
    lang: "uz",
    eyebrow: "Xaridorlarga",
    title: "Shaxsga doir ma’lumotlar",
    lead: "Maison De Mari sayti qanday ma’lumotlarni oladi, ular nima uchun kerak va ularni qanday o‘chirtirish mumkin.",
    other: { href: "/dannye/", label: "Русский", lang: "ru" },
    dataTitle: "Nimani olamiz va nima uchun",
    data: [
      ["Buyurtma", "Ism, telefon, yetkazish manzili, izoh, atirlar va summa.", "Buyurtmani tasdiqlash, yetkazish va almashtirish uchun."],
      ["Sharh", "Ism, baho va matn.", "Tekshiruvdan keyin ular saytda atir yonida chiqadi. Familiyani yozish shart emas."],
      [
        "Ko‘rishlar va qidiruv",
        "Qaysi atirlar ko‘riladi, savatga va sevimlilarga qo‘shiladi, saytda nima qidiriladi.",
        "Nima olib kelishni bilish uchun. Aynan kim ko‘rganini yozib olmaymiz.",
      ],
    ],
    sections: [
      {
        title: "Rozilikni qanday berasiz",
        text: "Buyurtma yoki sharh yuborganingizda, unda ko‘rsatgan ma’lumotlaringiz qayta ishlanishiga rozilik bildirasiz. «Отправить» (Yuborish) tugmasini bosganingizda, buyurtma butik bazasida saqlanadi, hatto Telegramdagi xabarning o‘zini yubormagan bo‘lsangiz ham. Saytda ma’lumot qoldirishni istamasangiz, xarid uchun butikka keling.",
      },
      {
        title: "Ma’lumotlarni kim ko‘radi",
        list: [
          "Butik xodimlari: har birining o‘z logini va paroli bor.",
          "Telegram: buyurtma menejerga chatga keladi, u yerda Telegram qoidalari amal qiladi.",
          "Supabase: buyurtmalar va sharhlar shu bazada saqlanadi.",
          "GitHub: sayt uning serverlarida ishlaydi, xavfsizlik uchun u tashrif buyuruvchilarning IP-manzillarini yozib oladi.",
          "Davlat organlari, agar qonun buni talab qilsa.",
        ],
      },
      {
        title: "Ma’lumotlar qayerda va qancha saqlanadi",
        text: "Baza Germaniyada, Frankfurt shahrida joylashgan. Bu davlat Vazirlar Mahkamasi tasdiqlagan, shaxsga doir ma’lumotlarni yetarli darajada himoya qiladigan davlatlar ro‘yxatiga kiradi. Buyurtma ma’lumotlarini yetkazish yoki almashtirish uchun kerak bo‘lguncha saqlaymiz. Sharh esa uni olib tashlashni so‘ramaguningizcha saytda turadi.",
      },
      {
        title: "Brauzeringizda nima qoladi",
        text: "Savat, sevimlilar, ko‘rilgan hikoyalar va bildirishnomalar, cheklar, shuningdek, qayta yozmasligingiz uchun oxirgi buyurtmadagi ism, telefon va manzil. Bularning hammasi qurilmangizda saqlanadi. O‘chirish uchun brauzer sozlamalarida sayt ma’lumotlarini tozalang.",
      },
      {
        title: "Chekda nima yozilgan",
        text: "QR-kodda va chek havolasida raqam, sana, yetkazish manzili, atirlar va summa bor. Ularda ism va telefon yo‘q. Manzilni havolani ochgan har bir kishi ko‘radi, shuning uchun chekni hammaga ochiq joylamang va faqat ishongan odamlaringizga ko‘rsating.",
      },
      {
        title: "Huquqlaringiz",
        text: "Ular O‘zbekiston Respublikasining 2019-yil 2-iyuldagi O‘RQ-547-son «Shaxsga doir ma’lumotlar to‘g‘risida»gi Qonunida belgilangan.",
        list: [
          "Bizda qanday ma’lumotlaringiz borligini, ular qayerdan olinganini va kim ko‘rishini bilish.",
          "Ularni tuzatish yoki to‘ldirish: murojaatdan keyin uch kundan kechiktirmay bajaramiz.",
          "Rozilikni qaytarib olish, qayta ishlashni to‘xtatib turish yoki ma’lumotlarni o‘chirishni so‘rash.",
          "Vakolatli davlat organiga yoki sudga murojaat qilish.",
        ],
      },
      { title: "Qoidalar o‘zgarsa", text: "Yangi matn shu sahifada chiqadi va pastdagi sana yangilanadi." },
    ],
    updated: "2026-yil 27-dekabrda yangilangan",
    card: {
      title: "Ma’lumotlar uchun kim javob beradi",
      shop: "Maison De Mari butigi",
      addresses: ["Toshkent, C-5, Sharof Rashidov shoh ko‘chasi,\u00a060", "Toshkent, C-1, Buyuk Ipak Yo‘li ko‘chasi,\u00a026"],
      text: "Menejerga yozing yoki qo‘ng‘iroq qiling. Ma’lumotlaringizni topishimiz uchun chek raqamini yoki buyurtmadagi telefonni ayting.",
      ask: "Sizda nima borligini bilish",
      askMsg: "Assalomu alaykum! Maison De Mari butigida qanday shaxsiy ma’lumotlarim borligini bilmoqchiman. Chek raqami yoki buyurtmadagi telefon: ",
      remove: "Ma’lumotlarimni o‘chirish",
      removeMsg: "Assalomu alaykum! Maison De Mari saytidagi shaxsiy ma’lumotlarimni o‘chirishingizni so‘rayman. Chek raqami yoki buyurtmadagi telefon: ",
    },
  },
};
