# Frigate bilan biznes kamera kuzatuvi

Frigate — IP kameralardagi mashina, odam va boshqa voqealarni aniqlaydigan bepul, ochiq kodli NVR (video yozuvchi). uz0 Frigate'ga ulanib, voqealarni Telegram botingiz (@Jarves_1005bot) orqali rasm + qisqa izoh bilan yuboradi va "bugun nechta mashina keldi?" kabi savollarga javob beradi.

## 1. Frigate'ni o'rnatish

Frigate alohida kompyuter yoki NAS'da, Docker orqali ishlaydi (uz0 bilan bir xil kompyuterda ham bo'lishi mumkin). Eng oddiy yo'l — Docker Compose:

```yaml
# docker-compose.yml
services:
  frigate:
    image: ghcr.io/blakeblackshear/frigate:stable
    restart: unless-stopped
    shm_size: "256mb"
    ports:
      - "5000:5000"    # veb panel va API
      - "8554:8554"    # RTSP qayta uzatish (ixtiyoriy)
    volumes:
      - ./config:/config
      - ./storage:/media/frigate
    environment:
      FRIGATE_RTSP_PASSWORD: "parolingiz"
```

`config/config.yml` faylida har bir kamerani RTSP manzili bilan ro'yxatdan o'tkazing (Frigate'ning o'z hujjati: https://docs.frigate.video/configuration/). Masalan, mashina va odamni aniqlash uchun:

```yaml
cameras:
  hovli:
    ffmpeg:
      inputs:
        - path: rtsp://login:parol@192.168.1.20:554/stream
          roles: [detect]
    detect:
      width: 1280
      height: 720
    objects:
      track: [person, car, truck]
```

`docker compose up -d` bilan ishga tushiring. Veb panel: `http://<kompyuter-ip>:5000`.

## 2. uz0'da sozlash

1. uz0 ilovasida **Ulanishlar → Bot** bo'limiga kiring (@Jarves_1005bot allaqachon ulangan bo'lishi kerak).
2. "Biznes kamera (Frigate)" bo'limini oching.
3. **Frigate manzili**: `http://192.168.1.50:5000` kabi (Frigate ishlayotgan kompyuterning IP manzili va porti).
4. **Telegram chat**: voqealar yuboriladigan chat — shaxsiy chat uchun o'zingizning Telegram ID'ingiz, guruh uchun guruh ID'si (manfiy son, masalan `-1001234567890`) yoki guruh usernamesi.
5. "Saqlash"ni bosing.

Shundan keyin bot avtomatik ishga tushgan sayin Frigate'ni har 20 soniyada tekshiradi va yangi tugagan voqealarni Telegram'ga yuboradi: masalan *"Yuk mashinasi kirdi, taxta tushirilyapti."*

## 3. Savol berish

Botga oddiy xabar yozing: *"Bugun nechta mashina keldi?"* — Hermes Frigate'dan bugungi voqealarni so'rab, sonini aytadi. Boshqa yorliqlar (masalan `person`, `dog`) bo'yicha ham so'rash mumkin, Frigate'da shu obyekt kuzatilayotgan bo'lsa.

## Cheklovlar

- Hozircha HTTP API orqali ishlaydi (MQTT shart emas). Frigate'ning `/api/events` manzili ochiq (parolsiz) bo'lishi kerak — agar Frigate'ga parol qo'yilgan bo'lsa, uni teskari proksi (masalan Caddy/Nginx) orqali ochib, uz0 tomonidan kalitsiz ko'rinadigan qiling, yoki kelajakda token qo'llab-quvvatlanishini so'rang.
- Rasm tavsifi uchun Gemini API kaliti kerak (Ulanishlar bo'limida). Kalit bo'lmasa, bot shunchaki Frigate'ning o'z yorlig'i bilan xabar beradi (masalan "mashina aniqlandi"), AI tavsifisiz.
- "Oila Budjeti" (mybujet1) loyihasiga aloqasi yo'q — bu alohida, faqat uz0'ga tegishli funksiya.
