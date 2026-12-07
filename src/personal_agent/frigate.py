"""Frigate NVR integration: poll finished events over Frigate's own HTTP API
(no MQTT dependency needed), notify the owner's Telegram with an AI caption,
and answer simple counting questions like "bugun nechta mashina keldi?"."""
import asyncio
import json
import time
from datetime import datetime, timezone
from urllib.parse import urlsplit

import aiohttp

from .voice_common import CONFIG, STATE, configured_secret

STATE_FILE = STATE / 'frigate.json'
POLL_SECONDS = 20
LABEL_UZ = {'car': 'mashina', 'person': 'odam', 'truck': 'yuk mashinasi',
            'dog': 'it', 'cat': 'mushuk', 'bicycle': 'velosiped', 'motorcycle': 'mototsikl'}


def checked_base_url(raw):
    value = str(raw or '').strip().rstrip('/')
    if not value:
        raise ValueError('Frigate manzilini kiriting.')
    parts = urlsplit(value)
    if parts.scheme not in ('http', 'https') or not parts.hostname:
        raise ValueError('Frigate manzilini tekshiring (masalan http://192.168.1.50:5000).')
    return value


def record():
    return json.loads(STATE_FILE.read_text(encoding='utf-8')) if STATE_FILE.exists() else {}


def save_record(state):
    from .setup_wizard import private_json
    private_json(STATE_FILE, state)


async def fetch_events(session, base_url, *, after=None, before=None, label=None, limit=50):
    params = {'limit': str(limit)}
    if after is not None:
        params['after'] = str(int(after))
    if before is not None:
        params['before'] = str(int(before))
    if label:
        params['labels'] = label
    async with session.get(base_url + '/api/events', params=params,
                           timeout=aiohttp.ClientTimeout(total=10)) as response:
        response.raise_for_status()
        return await response.json()


async def fetch_snapshot(session, base_url, event_id):
    async with session.get(f'{base_url}/api/events/{event_id}/snapshot.jpg', params={'quality': 70},
                           timeout=aiohttp.ClientTimeout(total=10)) as response:
        if response.status != 200:
            return None
        return await response.read()


def event_label_uz(event):
    label = LABEL_UZ.get(event.get('label', ''), event.get('label', 'voqea'))
    zones = ', '.join(event.get('zones') or [])
    return label + (f' ({zones})' if zones else '')


async def describe_event(image):
    if not image:
        return ''
    key = configured_secret('GEMINI_API_KEY')
    if not key:
        return ''
    from google import genai
    from google.genai import types
    client = genai.Client(api_key=key)
    try:
        async with asyncio.timeout(20):
            response = await client.aio.models.generate_content(
                model=CONFIG['transcription_model'],
                contents=[types.Part.from_bytes(data=image, mime_type='image/jpeg'),
                          "Bu xavfsizlik kamerasi kadri. O'zbek tilida bitta qisqa jumla bilan nima "
                          "bo'layotganini ayt (masalan: 'Yuk mashinasi kirdi, taxta tushirilyapti.'). "
                          "Odamlarni shaxs sifatida aniqlamang, faqat nima qilayotganini tasvirlang."])
        return (response.text or '').strip()
    except Exception:
        return ''
    finally:
        await client.aio.aclose()


async def notify_telegram(chat, text, image):
    from .setup_bot import call, send_document
    from .voice_common import configured_secret as secret

    token = secret('TELEGRAM_BOT_TOKEN')
    if not token or not chat:
        return
    async with aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=20)) as client:
        if image:
            import io
            form = aiohttp.FormData()
            form.add_field('chat_id', str(chat))
            form.add_field('caption', text[:1024])
            form.add_field('photo', io.BytesIO(image), filename='voqea.jpg', content_type='image/jpeg')
            await call(client, token, 'sendPhoto', _form=form)
        else:
            await call(client, token, 'sendMessage', chat_id=chat, text=text)


async def poll_once(session, base_url, chat, state):
    last = float(state.get('last_event_time', 0))
    events = await fetch_events(session, base_url, after=last)
    new_last = last
    for event in sorted(events, key=lambda e: e.get('end_time') or 0):
        end_time = event.get('end_time')
        if not end_time or end_time <= last:
            continue
        new_last = max(new_last, end_time)
        image = await fetch_snapshot(session, base_url, event['id'])
        caption = await describe_event(image)
        text = caption or f"{event_label_uz(event)} aniqlandi."
        await notify_telegram(chat, text, image)
    if new_last > last:
        state['last_event_time'] = new_last
        save_record(state)


async def monitor(stop_event):
    """Background loop started by the telegram-bot process when Frigate is configured."""
    base_url = CONFIG.get('frigate_url', '')
    chat = CONFIG.get('frigate_chat', '')
    if not base_url or not chat:
        return
    state = record()
    state.setdefault('last_event_time', time.time())
    async with aiohttp.ClientSession() as session:
        while not stop_event.is_set():
            try:
                await poll_once(session, base_url, chat, state)
            except (aiohttp.ClientError, ValueError, OSError, TimeoutError, asyncio.TimeoutError):
                pass
            try:
                await asyncio.wait_for(stop_event.wait(), POLL_SECONDS)
            except asyncio.TimeoutError:
                pass


async def events_today(label=None):
    base_url = checked_base_url(CONFIG.get('frigate_url', ''))
    start = datetime.now(timezone.utc).astimezone().replace(hour=0, minute=0, second=0, microsecond=0)
    async with aiohttp.ClientSession() as session:
        events = await fetch_events(session, base_url, after=start.timestamp(), label=label, limit=200)
    return {'count': len(events), 'events': [
        {'label': event.get('label'), 'camera': event.get('camera'),
         'at': datetime.fromtimestamp(event.get('start_time', 0), timezone.utc).isoformat()}
        for event in events]}


def command(argv):
    import argparse
    parser = argparse.ArgumentParser(prog='hpa frigate')
    actions = parser.add_subparsers(dest='action', required=True)
    events_cmd = actions.add_parser('events')
    events_cmd.add_argument('--today', action='store_true')
    events_cmd.add_argument('--label', default=None)
    options = parser.parse_args(argv)
    if options.action == 'events':
        if not options.today:
            raise ValueError('Hozircha faqat --today qo‘llab-quvvatlanadi.')
        return asyncio.run(events_today(options.label))
    raise ValueError('Noma’lum amal.')
