import asyncio
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch
import pytest
from personal_agent.telegram_agent import TelegramAgent


def make_agent():
    agent = TelegramAgent.__new__(TelegramAgent)
    agent.relay_slots = asyncio.Semaphore(2)
    agent.notify = AsyncMock()
    agent.send = AsyncMock()
    agent.store = SimpleNamespace(data={}, save=lambda: None)
    return agent


def make_event(text='Salom, narxi qancha?', sender_id=222, chat_id=222):
    return SimpleNamespace(raw_text=text, message=SimpleNamespace(voice=False, audio=False),
        chat_id=chat_id, sender_id=sender_id, id=3, is_private=True,
        get_sender=AsyncMock(return_value=SimpleNamespace(id=sender_id, first_name='Mijoz', last_name='')))


@pytest.mark.asyncio
async def test_stranger_gets_a_real_reply_and_owner_is_notified_once_per_day():
    agent = make_agent()
    event = make_event()
    with patch('personal_agent.telegram_agent.run_task', new_callable=AsyncMock,
               return_value={'ok': True, 'text': 'Narxlar haqida Diyorbekka yetkazaman.'}) as run:
        await agent.relay_incoming(event)
    assert agent.send.await_args.args == (222, 'Narxlar haqida Diyorbekka yetkazaman.', 3)
    assert run.await_args.kwargs['learn'] is False
    assert agent.notify.await_count == 1
    assert 'Mijoz' in agent.notify.await_args.args[0]
    # A second message from the same sender the same day still gets a reply...
    agent.send.reset_mock()
    with patch('personal_agent.telegram_agent.run_task', new_callable=AsyncMock,
               return_value={'ok': True, 'text': 'Yana javob.'}):
        await agent.relay_incoming(make_event(text='Yana savol', sender_id=222, chat_id=222))
    assert agent.send.await_count == 1
    # ...but the owner is not notified again for the same sender/day.
    assert agent.notify.await_count == 1


@pytest.mark.asyncio
async def test_stranger_reply_can_be_turned_off():
    from personal_agent import telegram_agent
    agent = make_agent()
    with patch.object(telegram_agent, 'CONFIG', {**telegram_agent.CONFIG, 'stranger_ai_reply': False}):
        with patch('personal_agent.telegram_agent.run_task', new_callable=AsyncMock) as run:
            await agent.relay_incoming(make_event())
    run.assert_not_awaited()
    agent.send.assert_not_awaited()
    agent.notify.assert_not_awaited()


@pytest.mark.asyncio
async def test_failed_ai_reply_still_notifies_owner_without_sending_to_stranger():
    agent = make_agent()
    with patch('personal_agent.telegram_agent.run_task', new_callable=AsyncMock,
               return_value={'ok': False, 'error': 'provider_error'}):
        await agent.relay_incoming(make_event())
    agent.send.assert_not_awaited()
    assert agent.notify.await_count == 1


@pytest.mark.asyncio
async def test_bots_and_channels_get_no_reply_and_no_notice():
    agent = make_agent()
    for sender in (SimpleNamespace(id=5, bot=True, first_name='Promo'),
                   SimpleNamespace(id=6, broadcast=True, title='Kanal')):
        event = make_event(text='Tebe dostupno 25 ⭐', sender_id=sender.id, chat_id=sender.id)
        event.get_sender = AsyncMock(return_value=sender)
        with patch('personal_agent.telegram_agent.run_task', new_callable=AsyncMock) as run:
            await agent.relay_incoming(event)
        run.assert_not_awaited()
    agent.send.assert_not_awaited()
    agent.notify.assert_not_awaited()
