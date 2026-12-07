from pathlib import Path
from unittest.mock import AsyncMock
import pytest
from personal_agent import setup_bot


async def fake_download(client, token, item, path, limit=20 * 1024 * 1024):
    Path(path).write_bytes(b'fake-media-bytes')


@pytest.mark.parametrize('attachment_field,expect_name', [
    ({'photo': [{'file_id': 'f1', 'width': 300, 'height': 300}]}, 'Rasm.jpg'),
    ({'video': {'file_id': 'f2', 'file_name': None}}, 'Video.mp4'),
])
@pytest.mark.asyncio
async def test_private_media_with_a_question_is_indexed_before_answering(monkeypatch, attachment_field, expect_name):
    sent = []

    async def fake_call(client, token, method, _form=None, **data):
        sent.append((method, data))
        return {'message_id': 1}

    async def fake_import_path(path, *, uri=None, caption=''):
        assert caption == ''
        assert path.name == expect_name
        return {'source_id': 'media-src-123'}

    captured = {}

    async def fake_run_task(task, **kwargs):
        captured['task'] = task
        captured['attachments'] = kwargs.get('attachments')
        return {'ok': True, 'text': 'Bu avtoturargoh kamerasidagi tasvir.'}

    monkeypatch.setattr(setup_bot, 'call', fake_call)
    monkeypatch.setattr(setup_bot, 'download', fake_download)
    monkeypatch.setattr('personal_agent.media_knowledge.import_path', fake_import_path)
    state = {'bot_id': 1, 'chat_id': 50, 'username': 'Jarves_1005bot'}
    msg = {'message_id': 9, 'chat': {'id': 50, 'type': 'private'}, 'from': {'id': 50},
           'text': 'Bu nima?', **attachment_field}

    await setup_bot.handle_message(None, 'fixture', state, msg, fake_run_task)

    assert 'media-src-123' in captured['task']
    assert 'Retrieve its relevant content' in captured['task']
    assert captured['attachments']
    customer_replies = [data for method, data in sent if method == 'sendMessage']
    assert customer_replies and customer_replies[0]['text'] == 'Bu avtoturargoh kamerasidagi tasvir.'


@pytest.mark.asyncio
async def test_indexing_failure_still_lets_hermes_try_native_extraction(monkeypatch):
    async def fake_call(client, token, method, _form=None, **data):
        return {'message_id': 1}

    async def failing_import_path(path, *, uri=None, caption=''):
        raise ValueError('Rasm, video va ovozni tahlil qilish uchun Gemini API kalitini ulang.')

    captured = {}

    async def fake_run_task(task, **kwargs):
        captured['task'] = task
        return {'ok': True, 'text': 'Javob.'}

    monkeypatch.setattr(setup_bot, 'call', fake_call)
    monkeypatch.setattr(setup_bot, 'download', fake_download)
    monkeypatch.setattr('personal_agent.media_knowledge.import_path', failing_import_path)
    state = {'bot_id': 1, 'chat_id': 50, 'username': 'Jarves_1005bot'}
    msg = {'message_id': 9, 'chat': {'id': 50, 'type': 'private'}, 'from': {'id': 50},
           'text': 'Bu nima?', 'video_note': {'file_id': 'f3'}}

    await setup_bot.handle_message(None, 'fixture', state, msg, fake_run_task)

    assert 'Automatic indexing needs help' in captured['task']
    assert 'Gemini API kalitini ulang' in captured['task']
