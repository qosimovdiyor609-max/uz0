from unittest.mock import AsyncMock
import pytest
from personal_agent import setup_bot


def test_business_connection_is_recorded_as_owner_mapping():
    state = {}
    setup_bot.handle_business_connection(state, {'id': 'conn-1', 'user_chat_id': 777, 'is_enabled': True})
    assert state['business_connections']['conn-1'] == {'owner_chat_id': 777, 'enabled': True}


@pytest.mark.asyncio
async def test_customer_business_message_gets_ai_reply_and_owner_notification(monkeypatch):
    state = {'chat_id': 15, 'business_connections': {'conn-1': {'owner_chat_id': 777, 'enabled': True}}}
    sent = []

    async def fake_call(client, token, method, _form=None, **data):
        sent.append((method, data))
        return {}

    async def fake_run_task(prompt, **kwargs):
        assert kwargs['learn'] is False
        return {'ok': True, 'text': 'Narxlar haqida Diyorbekka yetkazaman.'}

    monkeypatch.setattr(setup_bot, 'call', fake_call)
    monkeypatch.setattr(setup_bot, 'owner_chat', lambda _state: 777)
    msg = {'business_connection_id': 'conn-1', 'chat': {'id': 333, 'type': 'private'},
           'from': {'id': 333, 'first_name': 'Mijoz'}, 'text': 'Narxi qancha?'}
    await setup_bot.handle_business_message(None, 'fixture', state, msg, fake_run_task)

    customer_sends = [data for method, data in sent if method == 'sendMessage' and data.get('chat_id') == 333]
    assert customer_sends and customer_sends[0]['text'] == 'Narxlar haqida Diyorbekka yetkazaman.'
    assert customer_sends[0]['business_connection_id'] == 'conn-1'
    owner_sends = [data for method, data in sent if method == 'sendMessage' and data.get('chat_id') == 777]
    assert owner_sends and 'Mijoz' in owner_sends[0]['text']


@pytest.mark.asyncio
async def test_owners_own_business_message_is_not_answered():
    state = {'chat_id': 15, 'business_connections': {'conn-1': {'owner_chat_id': 777, 'enabled': True}}}
    run = AsyncMock()
    msg = {'business_connection_id': 'conn-1', 'chat': {'id': 333, 'type': 'private'},
           'from': {'id': 777}, 'text': 'Salom, men xizmatdaman'}
    await setup_bot.handle_business_message(None, 'fixture', state, msg, run)
    run.assert_not_awaited()


@pytest.mark.asyncio
async def test_business_reply_respects_stranger_ai_reply_toggle(monkeypatch):
    monkeypatch.setattr(setup_bot, 'CONFIG', {**setup_bot.CONFIG, 'stranger_ai_reply': False})
    state = {'chat_id': 15, 'business_connections': {'conn-1': {'owner_chat_id': 777, 'enabled': True}}}
    run = AsyncMock()
    msg = {'business_connection_id': 'conn-1', 'chat': {'id': 333, 'type': 'private'},
           'from': {'id': 333}, 'text': 'Salom'}
    await setup_bot.handle_business_message(None, 'fixture', state, msg, run)
    run.assert_not_awaited()


@pytest.mark.asyncio
async def test_disabled_business_connection_is_ignored():
    state = {'chat_id': 15, 'business_connections': {'conn-1': {'owner_chat_id': 777, 'enabled': False}}}
    run = AsyncMock()
    msg = {'business_connection_id': 'conn-1', 'chat': {'id': 333, 'type': 'private'},
           'from': {'id': 333}, 'text': 'Salom'}
    await setup_bot.handle_business_message(None, 'fixture', state, msg, run)
    run.assert_not_awaited()
