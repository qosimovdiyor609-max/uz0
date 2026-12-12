# uz0 bot (Vercel, 24/7, bepul)

Jarves Telegram botini serverless ishlatadi: matn, ovozli xabar, video va rasmni
tushunadi (Groq: Llama + Whisper), Telegram Business orqali begonalarga javob beradi.

- `api/telegram.js` — webhook (Telegram yuborgan har bir xabar)
- `api/setup.js` — webhookni shu loyihaga ulaydi (`/api/setup` ni oching)
- Sozlamalar (Vercel env): `TELEGRAM_BOT_TOKEN`, `GROQ_API_KEY`, ixtiyoriy `OWNER_NAME`, `NOTIFY_OWNER=0`

Windows'da `sozlash.cmd` ni ishga tushiring. Eslatma: webhook ulanganda kompyuterdagi uz0
shu botni boshqa o'qiy olmaydi (bitta bot — bitta joy).
