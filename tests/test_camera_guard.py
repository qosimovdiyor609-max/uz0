import pytest

from personal_agent import camera_guard
from personal_agent.camera_guard import CameraGuard, _parse

JPEG = b'\xff\xd8' + b'0' * 100


def test_parse_reads_json_answer():
    assert _parse('```json {"alert": true, "xabar": "50 ta taxta keldi", "korinish": "ombor"} ```') == (True, '50 ta taxta keldi', 'ombor')
    assert _parse('tushunarsiz')[0] is False


@pytest.mark.asyncio
async def test_guard_compares_frames_and_notifies_once(monkeypatch):
    monkeypatch.setattr(camera_guard, '_vision_key', lambda: ('gemini', 'k'))
    monkeypatch.setattr(camera_guard, 'MIN_INTERVAL', 0)
    sent = []

    async def notify(text, jpeg):
        sent.append(text)
        return True

    calls = []

    def analyze(provider, key, question, frames):
        calls.append([label for label, _ in frames])
        return '{"alert": true, "xabar": "Taxminan 50 ta taxta olib kelindi", "korinish": "yuk mashinasi"}'

    guard = CameraGuard(analyze=analyze, notify=notify)
    first = await guard.frame(JPEG, 'taxta kelsa ayt', interval=0)
    assert first['alert'] is False and not calls
    guard.last_check = float('-inf')
    second = await guard.frame(JPEG, 'taxta kelsa ayt', interval=0)
    assert second['sent'] and calls == [['oldingi', 'hozirgi']]
    guard.last_check = float('-inf')
    third = await guard.frame(JPEG, 'taxta kelsa ayt', interval=0)
    assert third['alert'] and not third['sent'] and sent == ['Taxminan 50 ta taxta olib kelindi']


@pytest.mark.asyncio
async def test_guard_rejects_non_jpeg():
    with pytest.raises(ValueError):
        await CameraGuard(analyze=lambda *a: '', notify=None).frame(b'png', '')
