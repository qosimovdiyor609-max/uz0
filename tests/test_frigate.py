import json
from unittest.mock import AsyncMock
import pytest
from personal_agent import frigate


def test_checked_base_url_strips_trailing_slash_and_validates_scheme():
    assert frigate.checked_base_url('http://192.168.1.50:5000/') == 'http://192.168.1.50:5000'
    for bad in ('', 'ftp://x', 'not a url', 'javascript:alert(1)'):
        with pytest.raises(ValueError):
            frigate.checked_base_url(bad)


def test_event_label_uz_translates_known_labels():
    assert frigate.event_label_uz({'label': 'car', 'zones': []}) == 'mashina'
    assert frigate.event_label_uz({'label': 'truck', 'zones': ['darvoza']}) == 'yuk mashinasi (darvoza)'
    assert frigate.event_label_uz({'label': 'unknown_thing', 'zones': []}) == 'unknown_thing'


class FakeResponse:
    def __init__(self, status=200, payload=None, body=b''):
        self.status = status
        self._payload = payload
        self._body = body

    async def __aenter__(self):
        return self

    async def __aexit__(self, *exc):
        return False

    def raise_for_status(self):
        if self.status >= 400:
            raise RuntimeError(f'HTTP {self.status}')

    async def json(self):
        return self._payload

    async def read(self):
        return self._body


class FakeSession:
    def __init__(self, response):
        self.response = response
        self.calls = []

    def get(self, url, params=None, timeout=None):
        self.calls.append((url, params))
        return self.response


@pytest.mark.asyncio
async def test_fetch_events_passes_filters_as_query_params():
    session = FakeSession(FakeResponse(payload=[{'id': '1'}]))
    result = await frigate.fetch_events(session, 'http://cam:5000', after=100, label='car', limit=5)
    assert result == [{'id': '1'}]
    url, params = session.calls[0]
    assert url == 'http://cam:5000/api/events'
    assert params == {'limit': '5', 'after': '100', 'labels': 'car'}


@pytest.mark.asyncio
async def test_fetch_snapshot_returns_none_on_non_200():
    session = FakeSession(FakeResponse(status=404))
    assert await frigate.fetch_snapshot(session, 'http://cam:5000', 'evt1') is None


@pytest.mark.asyncio
async def test_fetch_snapshot_returns_bytes_on_success():
    session = FakeSession(FakeResponse(status=200, body=b'\xff\xd8fake-jpeg'))
    data = await frigate.fetch_snapshot(session, 'http://cam:5000', 'evt1')
    assert data == b'\xff\xd8fake-jpeg'


@pytest.mark.asyncio
async def test_describe_event_returns_empty_without_a_gemini_key(monkeypatch):
    monkeypatch.setattr(frigate, 'configured_secret', lambda name: None)
    assert await frigate.describe_event(b'\xff\xd8fake') == ''


@pytest.mark.asyncio
async def test_describe_event_returns_empty_without_an_image(monkeypatch):
    monkeypatch.setattr(frigate, 'configured_secret', lambda name: 'fixture-key')
    assert await frigate.describe_event(None) == ''


@pytest.mark.asyncio
async def test_poll_once_only_notifies_events_newer_than_last_seen(monkeypatch):
    events = [
        {'id': 'old', 'end_time': 100, 'label': 'car', 'zones': []},
        {'id': 'new', 'end_time': 200, 'label': 'person', 'zones': []},
    ]
    monkeypatch.setattr(frigate, 'fetch_events', AsyncMock(return_value=events))
    monkeypatch.setattr(frigate, 'fetch_snapshot', AsyncMock(return_value=b'\xff\xd8img'))
    monkeypatch.setattr(frigate, 'describe_event', AsyncMock(return_value=''))
    notified = []
    monkeypatch.setattr(frigate, 'notify_telegram', AsyncMock(side_effect=lambda chat, text, image: notified.append((chat, text))))
    saved = {}
    monkeypatch.setattr(frigate, 'save_record', saved.update)
    state = {'last_event_time': 150}

    await frigate.poll_once(object(), 'http://cam:5000', 'chat-1', state)

    assert len(notified) == 1
    assert notified[0][0] == 'chat-1' and 'odam' in notified[0][1]
    assert saved['last_event_time'] == 200


def test_command_requires_the_today_flag():
    with pytest.raises(ValueError, match='today'):
        frigate.command(['events'])


def test_command_rejects_unknown_action():
    with pytest.raises(SystemExit):
        frigate.command(['bogus'])
