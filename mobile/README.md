# uz0 mobil (Expo)

uz0 shaxsiy yordamchisining mustaqil mobil ilovasi: AI chat (Groq / Gemini), animatsion robot,
ovozli javob, eslatmali vazifalar. Kompyuter kerak emas — kalit faqat telefonda saqlanadi.

## Ishga tushirish

```bash
cd mobile
npm install
npx expo start        # Expo Go ilovasida QR kodni skanerlang
npm run typecheck
```

## Arxitektura

Clean Architecture, har bir funksiya alohida modul:

```
src/
  app/            kompozitsiya ildizi (DI), navigatsiya, AppRoot
  core/           Result, KeyValueStore porti, HTTP, id — hech bir modulga bog'liq emas
  shared/         dizayn tizimi (theme) va umumiy UI komponentlar
  modules/
    chat/         domain (Message, portlar, use case) → data (Groq, Gemini, AsyncStorage) → presentation
    tasks/        vazifalar va eslatmalar (expo-notifications)
    settings/     AI xizmati, kalit, model, ovoz
    speech/       matnni ovozga aylantirish (expo-speech)
```

Qoidalar: `domain` faqat o'zidan foydalanadi; `data` portlarni amalga oshiradi;
`presentation` use case'larni `useContainer()` orqali oladi; aniq klasslar faqat
`app/di/createContainer.ts` da ulanadi.
