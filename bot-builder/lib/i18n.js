// Main bot texts in Uzbek, Russian and English. The super admin panel stays in Uzbek.
import { r } from './db.js';

export const LANGS = { uz: '🇺🇿 O‘zbekcha', ru: '🇷🇺 Русский', en: '🇬🇧 English' };

const T = {
  uz: {
    pick: '🌐 Tilni tanlang / Выберите язык / Choose language:',
    menu: [['➕ Bot yaratish', '🤖 Botlarim'], ['⭐ Fikr qoldirish', '💝 Qo‘llab-quvvatlash'], ['🆘 Yordam', '🌐 Til']],
    welcome: 'Assalomu alaykum, {name}! 🤖\n\nBu bot orqali <b>bepul</b> va <b>dasturlashsiz</b> o‘z Telegram botingizni 1 daqiqada yaratasiz: do‘kon, kino, anketa, test, konkurs va boshqalar.\n\n«➕ Bot yaratish» ni bosing 👇',
    useButtons: 'Quyidagi tugmalardan foydalaning 👇',
    blocked: '⛔ Siz bloklangansiz. Savol bo‘lsa: @{sup}',
    pickTpl: '🧩 <b>Shablonni tanlang</b>',
    tokenHelp: '🔑 Endi bot tokenini yuboring:\n\n1. @BotFather ga kiring va <code>/newbot</code> yozing\n2. Botga nom va @username bering\n3. BotFather bergan tokenni (<code>123456789:AA...</code>) nusxalab shu yerga yuboring.\n\n🔒 Token serverda shifrlangan holda saqlanadi, xabaringiz chatdan o‘chiriladi.',
    openBotFather: '🤖 @BotFather ni ochish', otherTpl: '⬅️ Boshqa shablon',
    notToken: 'Bu token emas. @BotFather bergan tokenni to‘liq nusxalab yuboring.',
    badToken: '❌ Token noto‘g‘ri yoki bekor qilingan. @BotFather dan yangisini olib yuboring.',
    cantUse: '❌ Bu tokenni ishlatib bo‘lmaydi.',
    taken: '❌ Bu bot boshqa foydalanuvchiga ulangan.',
    tplFirst: 'Avval «➕ Bot yaratish» orqali shablonni tanlang, keyin tokenni yuboring.',
    limit: '❌ Bitta foydalanuvchi ko‘pi bilan {n} ta bot yarata oladi.',
    hookFail: '❌ Botni ulab bo‘lmadi: {e}',
    ready: '✅ <b>Botingiz tayyor!</b>', tokenUpd: '✅ <b>Token yangilandi</b>',
    readyHint: 'Botingizga kirib <b>/start</b>, so‘ng <b>/admin</b> yozing — u yerdan sozlaysiz.',
    openBot: '↗️ Botni ochish',
    noBots: 'Sizda hali bot yo‘q. «➕ Bot yaratish» ni bosing.',
    myBots: '🤖 <b>Botlaringiz</b> ({n}/{max}):',
    st_on: '✅ Ishlayapti', st_pause: '⏸ To‘xtatilgan', st_block: '⛔ Bloklangan',
    card: '🤖 <b>@{u}</b>\n🧩 Shablon: {tpl}\n👥 Foydalanuvchilar: {users}\n📶 Holat: {st}\n\n⚙️ Botni sozlash: botingizga kirib <b>/admin</b> yozing.\n🔑 Tokenni yangilash: yangi tokenni shu yerga yuboring.',
    resume: '▶️ Yoqish', pause: '⏸ To‘xtatish', changeTpl: '🧩 Shablonni almashtirish', del: '🗑 O‘chirish', backBots: '⬅️ Botlarim', back: '⬅️ Orqaga',
    newTpl: 'Yangi shablonni tanlang (bot ma’lumotlari saqlanadi):',
    delAsk: '🗑 @{u} ni o‘chirasizmi? Barcha ma’lumotlari ham o‘chadi.', yesDel: '✅ Ha, o‘chir', no: '❌ Yo‘q', deleted: '🗑 @{u} o‘chirildi.',
    donNone: '💝 Loyihani qo‘llab-quvvatlash bo‘yicha: @{sup}',
    donClick: '💝 <b>Loyihani qo‘llab-quvvatlash</b>\n\nBot bepul va shunday qoladi. Xohlasangiz, rivojlanishiga hissa qo‘shing — majburiy emas 🙏\n\nSummani tanlang — Click yoki Payme orqali shu yerning o‘zida to‘laysiz 👇',
    donCard: 'Yoki karta orqali:',
    don: '💝 <b>Loyihani qo‘llab-quvvatlash</b>\n\nBot bepul va shunday qoladi. Xohlasangiz, rivojlanishiga hissa qo‘shishingiz mumkin — bu majburiy emas 🙏\n\n💳 <code>{card}</code>\n👤 {name}\n\nSavol bo‘lsa: @{sup}',
    help: '🆘 <b>Yordam</b>\n\n1. «➕ Bot yaratish» → shablon tanlang\n2. @BotFather da bot oching va tokenni yuboring\n3. Botingizga kirib <b>/admin</b> — sozlamalar, hammaga xabar, majburiy obuna\n\n📜 Qoidalar: firibgarlik, spam, ruxsatsiz kontent (kino/musiqa qaroqchiligi) va noqonuniy narsalar uchun botlar bloklanadi.\n🔒 Tokenlar serverda shifrlangan holda saqlanadi.\n\n👤 Murojaat: @{sup}',
    rate: '⭐ <b>Botimizni baholang</b>\n\nQancha yulduz berasiz?',
    rateWait: '🙏 Fikringiz uchun rahmat! Keyingi fikrni 12 soatdan keyin qoldirishingiz mumkin.',
    writeRev: '✍️ Endi fikringizni yozing (nima yoqdi, nima yetishmayapti):', skip: '⏭ Izohsiz yuborish',
    revText: 'Fikringizni matn ko‘rinishida yozing ✍️', revThanks: '✅ Rahmat! Fikringiz qabul qilindi 🙏',
    langSet: '✅ Til: O‘zbekcha',
  },
  ru: {
    menu: [['➕ Создать бота', '🤖 Мои боты'], ['⭐ Оставить отзыв', '💝 Поддержать'], ['🆘 Помощь', '🌐 Язык']],
    welcome: 'Здравствуйте, {name}! 🤖\n\nЗдесь вы <b>бесплатно</b> и <b>без программирования</b> создадите своего Telegram-бота за 1 минуту: магазин, кино, анкета, тест, конкурс и многое другое.\n\nНажмите «➕ Создать бота» 👇',
    useButtons: 'Используйте кнопки ниже 👇',
    blocked: '⛔ Вы заблокированы. Вопросы: @{sup}',
    pickTpl: '🧩 <b>Выберите шаблон</b>',
    tokenHelp: '🔑 Теперь отправьте токен бота:\n\n1. Откройте @BotFather и напишите <code>/newbot</code>\n2. Задайте боту имя и @username\n3. Скопируйте токен (<code>123456789:AA...</code>) и отправьте сюда.\n\n🔒 Токен хранится на сервере в зашифрованном виде, ваше сообщение удаляется из чата.',
    openBotFather: '🤖 Открыть @BotFather', otherTpl: '⬅️ Другой шаблон',
    notToken: 'Это не токен. Скопируйте токен от @BotFather полностью.',
    badToken: '❌ Токен неверный или отозван. Получите новый в @BotFather.',
    cantUse: '❌ Этот токен использовать нельзя.',
    taken: '❌ Этот бот привязан к другому пользователю.',
    tplFirst: 'Сначала выберите шаблон через «➕ Создать бота», затем отправьте токен.',
    limit: '❌ Один пользователь может создать не более {n} ботов.',
    hookFail: '❌ Не удалось подключить бота: {e}',
    ready: '✅ <b>Ваш бот готов!</b>', tokenUpd: '✅ <b>Токен обновлён</b>',
    readyHint: 'Зайдите в бота, нажмите <b>/start</b>, затем <b>/admin</b> — там настройки.',
    openBot: '↗️ Открыть бота',
    noBots: 'У вас пока нет ботов. Нажмите «➕ Создать бота».',
    myBots: '🤖 <b>Ваши боты</b> ({n}/{max}):',
    st_on: '✅ Работает', st_pause: '⏸ Остановлен', st_block: '⛔ Заблокирован',
    card: '🤖 <b>@{u}</b>\n🧩 Шаблон: {tpl}\n👥 Пользователи: {users}\n📶 Статус: {st}\n\n⚙️ Настройка: зайдите в бота и напишите <b>/admin</b>.\n🔑 Обновить токен: отправьте новый токен сюда.',
    resume: '▶️ Включить', pause: '⏸ Остановить', changeTpl: '🧩 Сменить шаблон', del: '🗑 Удалить', backBots: '⬅️ Мои боты', back: '⬅️ Назад',
    newTpl: 'Выберите новый шаблон (данные бота сохранятся):',
    delAsk: '🗑 Удалить @{u}? Все его данные тоже удалятся.', yesDel: '✅ Да, удалить', no: '❌ Нет', deleted: '🗑 @{u} удалён.',
    donNone: '💝 По вопросам поддержки проекта: @{sup}',
    donClick: '💝 <b>Поддержать проект</b>\n\nБот бесплатный и останется таким. Если хотите, поддержите развитие — это не обязательно 🙏\n\nВыберите сумму — оплата через Click или Payme прямо здесь 👇',
    donCard: 'Или на карту:',
    don: '💝 <b>Поддержать проект</b>\n\nБот бесплатный и останется таким. Если хотите, можете поддержать развитие — это не обязательно 🙏\n\n💳 <code>{card}</code>\n👤 {name}\n\nВопросы: @{sup}',
    help: '🆘 <b>Помощь</b>\n\n1. «➕ Создать бота» → выберите шаблон\n2. Создайте бота в @BotFather и отправьте токен\n3. Зайдите в бота и напишите <b>/admin</b> — настройки, рассылка, обязательная подписка\n\n📜 Правила: боты для мошенничества, спама, пиратского контента и незаконных целей блокируются.\n🔒 Токены хранятся в зашифрованном виде.\n\n👤 Связь: @{sup}',
    rate: '⭐ <b>Оцените нашего бота</b>\n\nСколько звёзд поставите?',
    rateWait: '🙏 Спасибо за отзыв! Следующий можно оставить через 12 часов.',
    writeRev: '✍️ Теперь напишите отзыв (что понравилось, чего не хватает):', skip: '⏭ Без комментария',
    revText: 'Напишите отзыв текстом ✍️', revThanks: '✅ Спасибо! Отзыв принят 🙏',
    langSet: '✅ Язык: Русский',
  },
  en: {
    menu: [['➕ Create bot', '🤖 My bots'], ['⭐ Leave review', '💝 Support'], ['🆘 Help', '🌐 Language']],
    welcome: 'Hi, {name}! 🤖\n\nCreate your own Telegram bot in 1 minute — <b>free</b> and <b>no coding</b>: shop, movies, forms, quizzes, giveaways and more.\n\nTap «➕ Create bot» 👇',
    useButtons: 'Use the buttons below 👇',
    blocked: '⛔ You are blocked. Questions: @{sup}',
    pickTpl: '🧩 <b>Choose a template</b>',
    tokenHelp: '🔑 Now send your bot token:\n\n1. Open @BotFather and send <code>/newbot</code>\n2. Give the bot a name and @username\n3. Copy the token (<code>123456789:AA...</code>) and send it here.\n\n🔒 The token is stored encrypted, and your message is deleted from the chat.',
    openBotFather: '🤖 Open @BotFather', otherTpl: '⬅️ Another template',
    notToken: 'That is not a token. Copy the full token from @BotFather.',
    badToken: '❌ The token is wrong or revoked. Get a new one from @BotFather.',
    cantUse: '❌ This token cannot be used.',
    taken: '❌ This bot is linked to another user.',
    tplFirst: 'First choose a template via «➕ Create bot», then send the token.',
    limit: '❌ One user can create at most {n} bots.',
    hookFail: '❌ Could not connect the bot: {e}',
    ready: '✅ <b>Your bot is ready!</b>', tokenUpd: '✅ <b>Token updated</b>',
    readyHint: 'Open your bot, send <b>/start</b>, then <b>/admin</b> to set it up.',
    openBot: '↗️ Open bot',
    noBots: 'You have no bots yet. Tap «➕ Create bot».',
    myBots: '🤖 <b>Your bots</b> ({n}/{max}):',
    st_on: '✅ Running', st_pause: '⏸ Paused', st_block: '⛔ Blocked',
    card: '🤖 <b>@{u}</b>\n🧩 Template: {tpl}\n👥 Users: {users}\n📶 Status: {st}\n\n⚙️ Settings: open your bot and send <b>/admin</b>.\n🔑 New token: just send it here.',
    resume: '▶️ Resume', pause: '⏸ Pause', changeTpl: '🧩 Change template', del: '🗑 Delete', backBots: '⬅️ My bots', back: '⬅️ Back',
    newTpl: 'Choose a new template (bot data is kept):',
    delAsk: '🗑 Delete @{u}? All its data will be deleted too.', yesDel: '✅ Yes, delete', no: '❌ No', deleted: '🗑 @{u} deleted.',
    donNone: '💝 To support the project: @{sup}',
    donClick: '💝 <b>Support the project</b>\n\nThe bot is free and will stay free. If you like, support its development — totally optional 🙏\n\nPick an amount — pay with Click or Payme right here 👇',
    donCard: 'Or by card:',
    don: '💝 <b>Support the project</b>\n\nThe bot is free and will stay free. If you like, you can support its development — totally optional 🙏\n\n💳 <code>{card}</code>\n👤 {name}\n\nQuestions: @{sup}',
    help: '🆘 <b>Help</b>\n\n1. «➕ Create bot» → choose a template\n2. Create a bot in @BotFather and send the token\n3. Open your bot and send <b>/admin</b> — settings, broadcast, required subscription\n\n📜 Rules: bots for fraud, spam, pirated content or anything illegal get blocked.\n🔒 Tokens are stored encrypted.\n\n👤 Contact: @{sup}',
    rate: '⭐ <b>Rate our bot</b>\n\nHow many stars?',
    rateWait: '🙏 Thanks for your review! You can leave the next one in 12 hours.',
    writeRev: '✍️ Now write your review (what you liked, what is missing):', skip: '⏭ Send without comment',
    revText: 'Please write your review as text ✍️', revThanks: '✅ Thank you! Review received 🙏',
    langSet: '✅ Language: English',
  },
};

/** Text for key in lang, {var} placeholders filled. Falls back to Uzbek. */
export function t(lang, key, vars = {}) {
  const s = (T[lang] && T[lang][key]) ?? T.uz[key] ?? key;
  return typeof s === 'string' ? s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m)) : s;
}

/** Which menu action a pressed reply button means, in any language. */
const ACTIONS = ['create', 'my', 'review', 'donate', 'help', 'lang'];
export function menuAction(text) {
  const p = String(text || '').replace(/^[^\p{L}\p{N}]+/u, '').trim();
  for (const l of Object.keys(T)) {
    const flat = T[l].menu.flat().map(b => b.replace(/^[^\p{L}\p{N}]+/u, '').trim());
    const i = flat.indexOf(p);
    if (i >= 0) return ACTIONS[i];
  }
  return null;
}

export const getLang = uid => r('HGET', 'lang', String(uid));
export const setLang = (uid, l) => r('HSET', 'lang', String(uid), l);

// Template names for the catalogue: [title, description]
const TPL = {
  shop: [['Магазин', 'Каталог, корзина и заказы. Товары с фото, названием и ценой, заказы приходят вам.'], ['Shop', 'Catalogue, cart and orders. Add products with photo, name and price; orders come to you.']],
  restoran: [['Ресторан / доставка', 'Меню с фото и ценами, корзина, заказ с телефоном и адресом — заказы приходят вам.'], ['Restaurant / delivery', 'Menu with photos and prices, cart, orders with phone and address — sent to you.']],
  bron: [['Онлайн-запись', 'Для барбера, стоматолога, курсов: клиент выбирает услугу, день и время — запись приходит вам.'], ['Booking', 'For barbers, dentists, courses: the client picks a service, day and free time — booking comes to you.']],
  taxi: [['Заказ такси / доставки', 'Клиент отправляет локацию, адрес и телефон; заказ уходит в группу водителей, кто принял — клиенту сообщение.'], ['Taxi / delivery orders', 'Client sends location, address and phone; the order goes to drivers, whoever accepts — the client is notified.']],
  kurs: [['Продажа курсов', 'Описание и цена курса, оплата картой и чек; после подтверждения бот выдаёт ссылку на закрытый канал.'], ['Course sales', 'Course info and price, card payment with receipt; after you confirm, the bot gives the private channel link.']],
  elon: [['Доска объявлений', 'Пользователи подают объявления (фото, текст, цена), вы одобряете — публикуется в боте и канале.'], ['Classifieds board', 'Users post ads (photo, text, price), you approve — published in the bot and your channel.']],
  promokod: [['Раздача промокодов', 'Загружаете список промокодов, каждый получает по одному (с обязательной подпиской).'], ['Promo codes', 'Upload a list of codes, each user gets one (with required subscription).']],
  bonus_karta: [['Бонусная карта', 'Цифровая бонусная карта клиента: вы начисляете баллы, клиент видит уровень и баланс.'], ['Loyalty card', 'Digital loyalty card: you add points, the client sees level and balance.']],
  vizitka: [['Визитка бизнеса', 'О нас, телефон, адрес на карте, часы работы и соцсети.'], ['Business card', 'About us, phone, map location, working hours and social links.']],
  kino: [['Кино (по коду)', 'Пользователь пишет код фильма — бот присылает видео.'], ['Movies by code', 'The user sends a movie code — the bot sends the video.']],
  fayl: [['Библиотека файлов', 'Книги (PDF), музыка, файлы с названием и кодом; поиск по списку или коду.'], ['File library', 'Books (PDF), music and files with name and code; pick from a list or search.']],
  aichat: [['AI-чат', 'Бот отвечает как ChatGPT. Бесплатный ключ Groq ставите в /admin, задаёте характер.'], ['AI chat', 'Answers like ChatGPT. Put your free Groq key in /admin and set its persona.']],
  quiz: [['Тест / викторина', 'Вопросы с вариантами, пользователи проходят тест, ведётся рейтинг.'], ['Quiz', 'Questions with options, users take the quiz, leaderboard included.']],
  lugat: [['Словарь и заучивание', 'Пары слов (apple - яблоко): перевод по слову и тренировка.'], ['Vocabulary', 'Word pairs: translation lookup and practice tests.']],
  jadval: [['Расписание', 'Расписание на каждый день: «Сегодня», «Завтра» или любой день.'], ['Schedule', 'A timetable for each day: “Today”, “Tomorrow” or any day.']],
  moderator: [['Модератор группы', 'Приветствует новых, удаляет рекламу и мат, /mute /ban /warn.'], ['Group moderator', 'Greets newcomers, removes ads and swearing, /mute /ban /warn.']],
  taklif: [['Предложка для канала', 'Подписчики присылают посты, вы одобряете одной кнопкой — пост выходит в канал.'], ['Channel suggestions', 'Followers send posts, you approve with one tap — it goes to your channel.']],
  faq: [['Меню вопросов (FAQ)', 'Кнопки «Цены», «Адрес», «Доставка» — готовые ответы, можно с фото.'], ['FAQ menu', 'Buttons like “Prices”, “Address”, “Delivery” with ready answers, photos too.']],
  anketa: [['Анкета / заявка', 'Свои вопросы, пользователь отвечает по очереди, заявка приходит вам.'], ['Application form', 'Your own questions, answered one by one; the full form comes to you.']],
  support: [['Поддержка', 'Клиенты пишут — сообщение приходит вам, отвечаете реплаем. Ваш номер скрыт.'], ['Support', 'Clients write, you reply with “reply”. Your number stays hidden.']],
  anonim: [['Анонимные вопросы', 'Вам пишут анонимно, вы отвечаете реплаем.'], ['Anonymous questions', 'People write to you anonymously, you reply.']],
  vakansiya: [['Вакансии', 'Публикуете вакансии; кандидат отправляет имя, телефон и резюме.'], ['Job posts', 'Post vacancies; candidates send name, phone and CV.']],
  davomat: [['Учёт посещаемости', 'Сотрудники жмут «Пришёл/Ушёл», вы получаете отчёт и CSV.'], ['Staff attendance', 'Staff tap “In/Out”, you get reports and monthly CSV.']],
  navbat: [['Электронная очередь', 'Клиент берёт номер, видит сколько перед ним; вы вызываете следующего.'], ['Queue', 'Clients take a number and see the line; you call the next one.']],
  autoreply: [['Автоответчик', 'Готовые ответы на ключевые слова; если нет ответа — сообщение вам.'], ['Auto-reply', 'Ready answers for keywords; otherwise the message is forwarded to you.']],
  baho: [['Оценки и отзывы', 'Клиент ставит 1–5 звёзд и пишет отзыв, считается средний рейтинг.'], ['Ratings & feedback', 'Clients rate 1–5 stars and comment; average rating is tracked.']],
  donat: [['Донат', 'Показывает вашу карту, люди присылают чек, ведётся ТОП донатеров.'], ['Donations', 'Shows your card, people send receipts, top donors leaderboard.']],
  referal: [['Реферальная система', 'Личная ссылка у каждого, считаются приглашённые, ТОП рейтинг.'], ['Referrals', 'Personal invite links, counted invites and leaderboard.']],
  giveaway: [['Конкурс / розыгрыш', 'Участие одной кнопкой, победителя бот выбирает случайно.'], ['Giveaway', 'Join with one tap; the bot picks a random winner.']],
  sorovnoma: [['Опрос / голосование', 'Вопрос и варианты, каждый голосует один раз, результаты в процентах.'], ['Poll', 'Question and options, one vote each, results in percent.']],
  bonus: [['Ежедневный бонус и игры', 'Бонус каждый день, игра в кубик и ТОП — возвращает людей в бота.'], ['Daily bonus & games', 'Daily coins, dice game and leaderboard to bring users back.']],
  anonchat: [['Анонимный чат', 'Случайный собеседник, имена и номера скрыты.'], ['Anonymous chat', 'Random chat partner; names and numbers stay hidden.']],
  tugilgan: [['Дни рождения', 'Записывает дни рождения команды и показывает ближайшие.'], ['Birthdays', 'Stores team birthdays and shows upcoming ones.']],
  valyuta: [['Курсы валют и погода', 'Курсы ЦБ, конвертер («100 usd») и погода в любом городе.'], ['Rates & weather', 'Central bank rates, converter (“100 usd”) and weather anywhere.']],
  qr: [['QR-код и короткие ссылки', 'Делает QR-код из текста или ссылки и сокращает ссылки.'], ['QR & short links', 'Makes QR codes from text or links and shortens URLs.']],
  iqtibos: [['Цитаты / совет дня', 'Ваши цитаты и советы; случайная или «цитата дня».'], ['Quotes / tip of the day', 'Your quotes and tips; random or quote of the day.']],
  fol: [['Гадание (шутка)', 'Каждый день одно весёлое «предсказание». Только для развлечения.'], ['Fortune (for fun)', 'One fun “prediction” a day. Just for entertainment.']],
};

export function tplText(tpl, lang) {
  if (!tpl) return { title: '', desc: '' };
  const x = TPL[tpl.id]?.[lang === 'ru' ? 0 : lang === 'en' ? 1 : -1];
  return x ? { title: x[0], desc: x[1] } : { title: tpl.title, desc: tpl.desc };
}
