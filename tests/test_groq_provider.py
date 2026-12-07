from unittest.mock import AsyncMock, Mock
import pytest
from personal_agent import desktop_setup as setup
from personal_agent import hermes_tasks


def make_desktop():
    desktop = object.__new__(setup.DesktopSetup)
    desktop.wizard = setup.SetupWizard()
    desktop.wizard.ensure_stopped = AsyncMock()
    desktop.wizard.configure = AsyncMock()
    desktop.ai_check = {}
    return desktop


@pytest.mark.asyncio
async def test_groq_rejects_a_malformed_key(monkeypatch):
    desktop = make_desktop()
    desktop.test_ai = AsyncMock()
    with pytest.raises(ValueError, match='Groq Console'):
        await desktop.choose_ai('groq', 'llama-3.3-70b-versatile', 'not-a-groq-key')
    desktop.test_ai.assert_not_awaited()


@pytest.mark.asyncio
async def test_choose_groq_saves_the_key_and_config(monkeypatch):
    desktop = make_desktop()
    desktop.test_ai = AsyncMock(return_value={'ok': True})
    saved_secret = Mock()
    saved_config = Mock()
    monkeypatch.setattr(setup, 'save_secret', saved_secret)
    monkeypatch.setattr(setup, 'save_config', saved_config)
    key = 'gsk_' + 'a' * 20

    result = await desktop.choose_ai('groq', 'llama-3.3-70b-versatile', key)

    assert result == {'ok': True}
    desktop.test_ai.assert_awaited_once_with(model='llama-3.3-70b-versatile', api=('groq', key))
    saved_secret.assert_called_once_with('GROQ_API_KEY', key)
    # This Hermes build has no built-in 'groq' provider profile; it must be registered as a
    # named custom endpoint before test_ai runs, the same way Ollama is.
    configured = [call.args for call in desktop.wizard.configure.call_args_list]
    assert ('providers.groq.base_url', setup.GROQ_BASE_URL) in configured
    assert saved_config.call_args.args[0]['hermes_provider'] == 'groq'
    assert saved_config.call_args.args[0]['hermes_model'] == 'llama-3.3-70b-versatile'


def test_credentials_available_checks_groq_key(monkeypatch):
    desktop = object.__new__(setup.DesktopSetup)
    monkeypatch.setattr(setup, 'configured_secret', lambda name: 'fixture' if name == 'GROQ_API_KEY' else None)
    assert desktop.credentials_available('groq') is True
    monkeypatch.setattr(setup, 'configured_secret', lambda name: None)
    assert desktop.credentials_available('groq') is False


@pytest.mark.asyncio
async def test_run_task_passes_groq_key_and_strips_other_provider_keys(monkeypatch):
    captured = {}

    async def fake_exec(*args, **kwargs):
        captured['args'] = args
        captured['env'] = kwargs['env']
        process = Mock(returncode=0)
        process.communicate = AsyncMock(return_value=(b'{"type":"result","ok":true,"text":"salom"}\n', b''))
        return process

    monkeypatch.setattr(hermes_tasks, 'session_record', lambda key: None)
    monkeypatch.setattr(hermes_tasks.asyncio, 'create_subprocess_exec', fake_exec)
    monkeypatch.setattr(hermes_tasks, 'find_hermes', lambda: 'hermes-fixture')
    result = await hermes_tasks.run_task('salom', session_key='fixture', learn=False, api=('groq', 'groq-fixture-key'))
    assert result['ok'] and result['text'] == 'salom'
    assert '--provider' in captured['args'] and 'groq' in captured['args']
    assert captured['env']['GROQ_API_KEY'] == 'groq-fixture-key'
    assert 'OPENROUTER_API_KEY' not in captured['env']
    # Confirmed live (2026-12-07): the managed-worker path can't resolve a
    # custom-registered provider (groq, ollama) under --safe-mode at all
    # ("Unknown provider"), and separately needs --api-key, not just the env
    # var, to actually authenticate — both regressions this test guards.
    assert '--safe-mode' not in captured['args']
    assert captured['args'][captured['args'].index('--api-key') + 1] == 'groq-fixture-key'


@pytest.mark.asyncio
async def test_run_task_passes_openrouter_key_via_cli_flag_too(monkeypatch):
    captured = {}

    async def fake_exec(*args, **kwargs):
        captured['args'] = args
        captured['env'] = kwargs['env']
        process = Mock(returncode=0)
        process.communicate = AsyncMock(return_value=(b'{"type":"result","ok":true,"text":"salom"}\n', b''))
        return process

    monkeypatch.setattr(hermes_tasks, 'session_record', lambda key: None)
    monkeypatch.setattr(hermes_tasks.asyncio, 'create_subprocess_exec', fake_exec)
    monkeypatch.setattr(hermes_tasks, 'find_hermes', lambda: 'hermes-fixture')
    monkeypatch.setattr(hermes_tasks, 'configured_secret', lambda name: 'or-fixture-key' if name == 'OPENROUTER_API_KEY' else None)
    monkeypatch.setattr(hermes_tasks, 'CONFIG', {**hermes_tasks.CONFIG, 'hermes_provider': 'openrouter', 'hermes_model': 'openrouter/auto'})
    # Steady-state call (no `api` tuple) — same path a real bot reply takes once
    # OpenRouter is the configured provider.
    result = await hermes_tasks.run_task('salom', session_key='fixture', learn=False)
    assert result['ok']
    assert captured['env']['OPENROUTER_API_KEY'] == 'or-fixture-key'
    assert captured['args'][captured['args'].index('--api-key') + 1] == 'or-fixture-key'
