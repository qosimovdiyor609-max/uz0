"""Kamera qorovuli: telefon kamerasidan kelgan kadrlarni AI bilan kuzatadi va egasining
o'zbekcha qoidalari bo'yicha voqea bo'lsa, Telegram botga rasm bilan xabar yuboradi.

Masalan, taxta bozori: "Taxta olib kelinsa yoki olib ketilsa ayt, taxminan nechta ekanini yoz".
"""
import asyncio
import json
import os
import re
import time
from dataclasses import dataclass
from datetime import datetime

MIN_INTERVAL = 20          # soniya: AI ga ikki so'rov orasidagi eng kam vaqt
ALERT_COOLDOWN = 90        # soniya: ketma-ket xabarlar orasidagi eng kam vaqt
MAX_JPEG = 900 * 1024
DEFAULT_RULES = 'Taxta olib kelinsa yoki olib ketilsa ayt, taxminan nechta ekanini yoz.'


@dataclass
class Frame:
    jpeg: bytes
    at: str


def _question(rules):
    return (
        'Sen do‘kon yoki ombor kamerasini kuzatuvchi yordamchisan. Ikki kadr berilgan: "oldingi" va "hozirgi". '
        'Egasining qoidalari: «' + rules.strip()[:800] + '». '
        'Faqat qoidaga mos aniq o‘zgarish bo‘lsagina xabar ber. Sonlarni taxminiy ayt ("taxminan 50 ta"). '
        'Odamlarni tanima va ismini aytma. Javobni faqat JSON qilib ber: '
        '{"alert": true yoki false, "xabar": "egaga qisqa o‘zbekcha xabar", "korinish": "hozirgi kadrda nima bor, 1 jumla"}'
    )


def _parse(answer):
    match = re.search(r'\{.*\}', answer, re.S)
    if match:
        try:
            data = json.loads(match.group())
            return bool(data.get('alert')), str(data.get('xabar') or '')[:600], str(data.get('korinish') or '')[:300]
        except ValueError:
            pass
    return False, '', answer.strip()[:300]


def _vision_key():
    from .desktop_cameras import vision_provider
    from .voice_common import configured_secret

    provider, key = vision_provider('gemini')
    if not key and (secret := configured_secret('GEMINI_API_KEY')):
        provider, key = 'gemini', secret
    if not key:
        raise ValueError('Kamera uchun Gemini kaliti kerak: uz0 → Sozlamalar → Ovoz → Gemini API kaliti.')
    return provider, key


async def notify_owner(text, jpeg):
    """Bot orqali egaga rasm bilan xabar yuboradi. Bot ulanmagan bo'lsa False qaytaradi."""
    import aiohttp

    from .setup_bot import call, owner_chat, record
    from .voice_common import configured_secret

    token = configured_secret('TELEGRAM_BOT_TOKEN')
    state = record()
    chat = owner_chat(state) if state.get('bot_id') else None
    if not token or not chat:
        return False
    form = aiohttp.FormData()
    form.add_field('chat_id', str(chat))
    form.add_field('caption', ('📷 uz0 kamera: ' + text)[:1000])
    form.add_field('photo', jpeg, filename='kamera.jpg', content_type='image/jpeg')
    async with aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=30)) as client:
        await call(client, token, 'sendPhoto', _form=form)
    return True


class CameraGuard:
    def __init__(self, analyze=None, notify=None):
        from .desktop_cameras import analyze as default_analyze

        self._analyze = analyze or default_analyze
        self._notify = notify or notify_owner
        self.previous = None
        self.last_check = float('-inf')
        self.last_alert = (float('-inf'), '')
        self.lock = asyncio.Lock()

    async def frame(self, jpeg, rules='', interval=60):
        if not isinstance(jpeg, (bytes, bytearray)) or not jpeg.startswith(b'\xff\xd8') or len(jpeg) > MAX_JPEG:
            raise ValueError('Kamera kadri JPEG bo‘lishi va 900 KB dan oshmasligi kerak.')
        rules = (rules or DEFAULT_RULES).strip()[:1000]
        now = time.monotonic()
        async with self.lock:
            if now - self.last_check < max(MIN_INTERVAL, min(int(60 if interval is None else interval), 900)) - 2:
                return {'skipped': True}
            self.last_check = now
            current = Frame(bytes(jpeg), datetime.now().astimezone().strftime('%H:%M:%S'))
            previous, self.previous = self.previous, current
        if previous is None:
            return {'alert': False, 'seen': 'Kuzatuv boshlandi. Keyingi kadrdan o‘zgarishlarni solishtiraman.'}
        provider, key = _vision_key()
        answer = await asyncio.to_thread(self._analyze, provider, key, _question(rules),
                                         [('oldingi', previous), ('hozirgi', current)])
        alert, message, seen = _parse(answer)
        sent = False
        if alert and message:
            at, last = self.last_alert
            if now - at >= ALERT_COOLDOWN and message != last:
                self.last_alert = (now, message)
                try:
                    sent = await self._notify(message, current.jpeg)
                except Exception:
                    sent = False
        return {'alert': alert, 'text': message, 'seen': seen, 'sent': sent}
