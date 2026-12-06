# uz0 — Claude Code uchun topshiriq (holat: 2026-12-06)

uz0 — ustozning **A01** (github.com/xamidjonovk/A01, MIT) loyihasi asosidagi o'zbekcha shaxsiy AI yordamchi.
Rebrend: `A01` → `uz0`, env o'zgaruvchilar `A01_` → `UZ0_`. MIT litsenziyasi va A01 muallifligi saqlanadi.
Interfeys va javoblar **o'zbekcha**.

## Qayerda nima turibdi

| Narsa | Joyi |
|---|---|
| Kod (GitHub) | `https://github.com/qosimovdiyor609-max/uz0`, `main` branch. Kompyuterda klon yo'q: `git clone https://github.com/qosimovdiyor609-max/uz0` |
| O'rnatilgan ilova | `C:\Users\user\AppData\Local\Programs\Yordamchi\uz0.exe` |
| Ilova ma'lumotlari va jurnallar | `%LOCALAPPDATA%\HermesPersonalAgent\data\` → `telegram-bot.log`, `process.log`, `telegram-bot.json`; Hermes jurnallari: `HERMES_HOME\logs\errors.log`, `agent.log` |
| Hermes o'rnatish jurnali | `%LOCALAPPDATA%\HermesPersonalAgent\hermes-install.log` |
| uz0.uz sayti (Vercel, `uz0-sayt` loyihasi) | `C:\Users\user\Desktop\mybujet1\uz0-sayt\deploy\index.html` (+ `vercel.json`) |
| Saytni joylash | `C:\Users\user\Desktop\mybujet1\vercel\sayt.cmd` → natija `mybujet1\logs\sayt.log` |
| Oxirgi o'rnatuvchi | `C:\Users\user\Desktop\mybujet1\uz0-Setup.exe` |
| DNS | Cloudflare, zona `uz0.uz` (`A uz0.uz 216.198.79.1`, `CNAME www/budjet → cname.vercel-dns.com`) |

**Oila Budjeti** (`budjet.uz0.uz`, `mybujet1` papkasi) — alohida loyiha. uz0 ga **qo'shmang**.

## Muhim fayllar (repo ichida)

| Fayl | Nima uchun |
|---|---|
| `src/personal_agent/desktop_app.py` | Ilova oynasi; JS `rpc(action,args)` → `DesktopApp.invoke` |
| `src/personal_agent/desktop_setup.py` | AI hisobi (provayderlar, `test_ai`, `ai_test_error`), Hermes o'rnatish, bot holati |
| `src/personal_agent/hermes_tasks.py` | `run_task`: Hermes `chat --oneshot` chaqiruvi, provayder kalitlari, `hermes_log_tail` |
| `src/personal_agent/setup_bot.py` | **Telegram bot**: juftlash (`pair`), ega (`owner_chat`), xabarlar (`handle_message`, `poll_updates`) |
| `src/personal_agent/voice_service.py`, `setup_wizard.py` | Telegram akkaunt xizmati, egani tanlash (`telegram_owner`) |
| `src/personal_agent/desktop_cameras.py` | IP kameralar, kadr olish, `analyze` (AI ko'rish) |
| `src/personal_agent/mobile_link.py`, `phone_tunnel.py`, `desktop/phone.html` | Telefonni QR orqali ulash (PWA, Android/iPhone) |
| `src/personal_agent/desktop_deploy.py` | Botni VPS'ga o'rnatish (SSH + Docker) |
| `src/personal_agent/world_pulse.py`, `desktop/pulse.js`, `desktop/pulse.css` | "Jonli" panel: kurslar, kripto, XKS, raketalar, futbol, radio, sayt nazorati |
| `src/personal_agent/desktop/avatar.js` | Animatsiyali robot (qo'l silkitadi, ko'z pirpiratadi, `voiceAvatar.setPose`) |
| `src/personal_agent/desktop/setup.js` | Sozlash oynalari (AI, bot, Telegram, VPS) |
| `src/personal_agent/desktop/brand-mark.png`, `a01-app.ico`, `app.icns`, `phone-icon*.png`, `android/res/drawable/a01.png` | Ikonkalar (robot boshi) |
| `scripts/uz0.nsi`, `scripts/build_desktop.py` | Windows o'rnatuvchi |
| `.github/workflows/ci.yml` | Testlar, build, reliz fayllarini yuklash |

## Reliz qilish tartibi

1. Versiyani 3 joyda oshiring: `pyproject.toml`, `uv.lock` (15-qator, `name = "a01"` paketi), `src/personal_agent/__init__.py`.
2. `main` ga push qiling.
3. GitHub'da `v<versiya>` relizini **Pre-release** qilib oching. Tag push qilish ham bo'ladi.
4. CI (~10–15 daq) `uz0-Setup.exe`, `uz0-Windows.zip`, `uz0-macOS.dmg`, `uz0-source.zip` ni yuklaydi. Keyin `gh release edit --prerelease=false --latest` bilan relizni "latest" qiladi. Shu sabab uz0.uz dagi `releases/latest/download/...` havolasi 404 bermaydi.

Testlar: `uv run --extra desktop pytest -q --deselect tests/test_voice_stream.py`.
`tests/test_contact_calls.py` dagi 4 ta xato oldindan bor (A01 da ham bor).

## Ochiq muammolar (muhimlik tartibida)

1. **Telegram bot (@Jarves_1005bot) /start ga javob bermayapti.**
   - Holat: AI ishlaydi (Claude Max, sinovda "Salom!" deb javob berdi), bot "Ishlayapti".
   - Bot oynasida ega: **@Diyorbek_Qsv**. `setup_bot.owner_chat()` ega sifatida birinchi navbatda Telegram akkaunt xizmatidagi `owner_id` ni oladi. Botni juftlagan chat esa faqat ikkinchi o'rinda.
   - v0.12.24 dan boshlab: agar `owner_id == agent_id` bo'lsa (bitta akkaunt rejimi), ega juftlagan chat hisoblanadi.
   - Tekshirish: egadan (@Diyorbek_Qsv) yozilganda ham jim tursa, `telegram-bot.log` ni o'qing. Unda 409 conflict, polling xatosi yoki `Bot update failed` bo'lishi mumkin.
   - Egani o'zgartirish faqat Telegram akkauntni qayta ulash orqali bo'ladi. Ulangan holatda "egani o'zgartirish" tugmasi yo'q, uni `setup.js` (`case 'telegram'`) va `setup_wizard.telegram_owner` ga qo'shish kerak.
2. **Bepul AI (Google Gemini) — v0.12.23 da qo'shildi, sinalmagan.**
   - Provayder `gemini`, kalit `GEMINI_API_KEY` (aistudio.google.com/apikey), standart model `gemini-2.5-flash`.
   - Hermes interaktiv sozlashda bepul kalitni rad etadi, lekin `--provider gemini` bilan ishlashi kerak. Haqiqiy kalit bilan sinang.
3. **Kamera qorovuli (yangi funksiya, biznes uchun).**
   - Telefon yoki IP kamerani N soniyada bir kuzatadi.
   - Foydalanuvchi qoidalari o'zbekcha: "KAMAZ taxta kelsa ayt", "axlat qolsa ayt", "kechasi harakat".
   - Voqea bo'lsa, ega Telegram'iga rasm bilan xabar yuboradi.
   - Asos: `desktop_cameras.py` (`frames`, `analyze`) va `setup_bot.call(..., 'sendPhoto')`.
   - Telefon kamerasi manba bo'lishi uchun `phone.html` dagi `getUserMedia` kadrlarini `mobile_link` orqali kompyuterga yuborish kerak.
   - Saytda "Biznes · tez orada" deb e'lon qilingan.
4. **Telefonni kod bilan ulash.** QR bor. 6 xonali kod bilan ulashni qo'shish (`mobile_link.py`, `phone.html`) va Android APK / iPhone (PWA) yo'riqnomasini soddalashtirish.
5. **VPS (24/7).** Foydalanuvchida server yo'q. CloudBlaze (Minecraft paneli) to'g'ri kelmaydi, SSH + Docker bor Linux kerak. Oracle Free kartani rad etgan. Kod tayyor: `desktop_deploy.py`.
6. **Rejadagi funksiyalar** (AI ishlagach):
   - ertalabki xabar, eslatmalar, Telegram xulosasi;
   - mijozlar daftari, kod yordamchisi, kontent g'oyalari, tarjimon;
   - kompyuter buyruqlari, YouTube xulosasi;
   - OLX/Uzum kuzatuvchi, kanal kuzatuvchi, kundalik, fayl qidirish.

   Kiritilmaydi: viktorina, "Bu kuni tarixda".
7. **Google'da uz0.uz eski nom "Oila Budjeti" bilan chiqyapti.** Sayt allaqachon uz0. Google Search Console'ga qo'shib, qayta indekslashni so'rash kerak.

## Qoidalar

- Parol, API kalit va bir martalik kodlarni foydalanuvchi o'zi kiritadi.
- Foydalanuvchining kompyuterida yuklab olingan imzosiz o'rnatuvchilarni o'zingiz ishga tushirmang.
- Oila Budjeti funksiyalarini uz0 ga qo'shmang.
- MIT litsenziyasi va A01 muallifligini saqlang.
