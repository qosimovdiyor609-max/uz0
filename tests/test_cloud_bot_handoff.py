import asyncio

from personal_agent import setup_bot


class FakeResponse:
    status = 200

    async def __aenter__(self):
        return self

    async def __aexit__(self, *exc):
        return False


class FakeClient:
    def __init__(self):
        self.gets = []

    def get(self, url):
        self.gets.append(url)
        return FakeResponse()


def run(coro):
    return asyncio.run(coro)


def test_cloud_webhook_is_remembered_and_desktop_stays_off(monkeypatch, tmp_path):
    monkeypatch.setattr(setup_bot, 'STATE_FILE', tmp_path / 'bot.json')

    async def call(client, token, method, **data):
        return {'url': 'https://uz0-bot.vercel.app/api/telegram'}

    monkeypatch.setattr(setup_bot, 'call', call)
    state = {}
    assert run(setup_bot.cloud_webhook(FakeClient(), 'token', state)) == 'https://uz0-bot.vercel.app/api/telegram'
    assert state['cloud_webhook'].startswith('https://uz0-bot.vercel.app')


def test_removed_cloud_webhook_is_re_attached_not_taken_over(monkeypatch, tmp_path):
    monkeypatch.setattr(setup_bot, 'STATE_FILE', tmp_path / 'bot.json')

    async def call(client, token, method, **data):
        return {'url': ''}

    monkeypatch.setattr(setup_bot, 'call', call)
    client = FakeClient()
    state = {'cloud_webhook': 'https://uz0-bot.vercel.app/api/telegram'}
    assert run(setup_bot.cloud_webhook(client, 'token', state))
    assert client.gets == ['https://uz0-bot.vercel.app/api/setup']


def test_bot_without_cloud_is_polled_here(monkeypatch, tmp_path):
    monkeypatch.setattr(setup_bot, 'STATE_FILE', tmp_path / 'bot.json')

    async def call(client, token, method, **data):
        return {'url': ''}

    monkeypatch.setattr(setup_bot, 'call', call)
    assert run(setup_bot.cloud_webhook(FakeClient(), 'token', {})) == ''
