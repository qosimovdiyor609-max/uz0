# Bot yaratuvchi (uz0)

Telegram orqali dasturlashsiz bot yasash platformasi. Hammasi bitta bepul Vercel serverida ishlaydi,
ma'lumotlar Upstash Redis'da (bepul tarif) saqlanadi.

## Ishga tushirish
1. Vercel → bot-yaratuvchi loyihasi → **Storage → Upstash (Redis) → Create** (bepul).
2. `sozlash.cmd` — asosiy bot tokeni va admin ID so'raladi, server ulanadi.
3. Kod o'zgarsa: `yangilash.cmd`.

## Imkoniyatlar
- Foydalanuvchi: shablon tanlaydi → @BotFather tokenini yuboradi → bot darhol ishlaydi.
  Botlarim: to'xtatish/yoqish, shablonni almashtirish, o'chirish, tokenni yangilash.
- Har bir botda egasi uchun `/admin`: statistika, hammaga xabar, majburiy obuna, start matni + shablon sozlamalari.
- Bosh admin (`/admin`, ADMIN_ID): botlar (egasi, shablon, foydalanuvchilar, yashirin token, bloklash, o'chirish),
  foydalanuvchilar, CSV eksport, hammaga xabar, majburiy obuna, donat (karta va ism-familiya admin paneldan),
  bloklash, reklama yozuvi, yordam @username.
- Tokenlar AES-256-GCM bilan shifrlanadi (`ENC_KEY`, uni o'zgartirmang).

## Shablonlar
Do'kon, Kino (kod bo'yicha), Anketa, Support, Anonim savol-javob, Donat, Test, Avto-javob, Konkurs, Referal.
Yangi shablon: `lib/templates/` ga fayl qo'shib, `index.js` ga yozing.

Testlar: `node --test test/*.test.js`
