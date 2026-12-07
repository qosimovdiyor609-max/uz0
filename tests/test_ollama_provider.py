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
async def test_ollama_rejects_a_malformed_server_address(monkeypatch):
    desktop = make_desktop()
    desktop.test_ai = AsyncMock()
    with pytest.raises(ValueError, match='Ollama serveri manzilini'):
        await desktop.choose_ai('ollama', 'llama3.3', 'not a url')
    desktop.test_ai.assert_not_awaited()


@pytest.mark.asyncio
async def test_choose_ollama_configures_base_url_and_saves_config(monkeypatch):
    desktop = make_desktop()
    desktop.test_ai = AsyncMock(return_value={'ok': True})
    saved_config = Mock()
    monkeypatch.setattr(setup, 'save_config', saved_config)

    result = await desktop.choose_ai('ollama', 'llama3.3', 'http://localhost:11434/v1')

    assert result == {'ok': True}
    desktop.test_ai.assert_awaited_once_with(model='llama3.3', api=('ollama', ''))
    configured = [call.args for call in desktop.wizard.configure.call_args_list]
    assert ('providers.ollama.base_url', 'http://localhost:11434/v1') in configured
    assert ('model.provider', 'ollama') in configured
    assert ('model.default', 'llama3.3') in configured
    saved = saved_config.call_args.args[0]
    assert saved['hermes_provider'] == 'ollama' and saved['ollama_base_url'] == 'http://localhost:11434/v1'


@pytest.mark.asyncio
async def test_choose_ollama_defaults_to_localhost_when_no_address_given(monkeypatch):
    desktop = make_desktop()
    desktop.test_ai = AsyncMock(return_value={'ok': True})
    monkeypatch.setattr(setup, 'save_config', Mock())
    monkeypatch.setattr(setup, 'CONFIG', {**setup.CONFIG, 'ollama_base_url': ''})

    await desktop.choose_ai('ollama', 'llama3.3', '')

    configured = dict(call.args for call in desktop.wizard.configure.call_args_list)
    assert configured['providers.ollama.base_url'] == 'http://localhost:11434/v1'


def test_credentials_available_checks_ollama_base_url(monkeypatch):
    desktop = object.__new__(setup.DesktopSetup)
    monkeypatch.setattr(setup, 'CONFIG', {**setup.CONFIG, 'ollama_base_url': 'http://localhost:11434/v1'})
    assert desktop.credentials_available('ollama') is True
    monkeypatch.setattr(setup, 'CONFIG', {**setup.CONFIG, 'ollama_base_url': ''})
    assert desktop.credentials_available('ollama') is False


@pytest.mark.asyncio
async def test_run_task_ollama_sends_no_credential_env(monkeypatch):
    captured = {}

    async def fake_exec(*args, **kwargs):
        captured['args'] = args
        captured['env'] = kwargs['env']
        process = Mock(returncode=0)
        process.communicate = AsyncMock(return_value=(b'{"type":"result","ok":true,"text":"salom"}\n', b''))
        return process

    monkeypatch.delenv('GEMINI_API_KEY', raising=False)
    monkeypatch.setattr(hermes_tasks, 'session_record', lambda key: None)
    monkeypatch.setattr(hermes_tasks.asyncio, 'create_subprocess_exec', fake_exec)
    monkeypatch.setattr(hermes_tasks, 'find_hermes', lambda: 'hermes-fixture')
    result = await hermes_tasks.run_task('salom', session_key='fixture', learn=False, api=('ollama', ''))
    assert result['ok'] and result['text'] == 'salom'
    assert '--provider' in captured['args'] and 'ollama' in captured['args']
    assert all(name not in captured['env'] for name in
               ('GROQ_API_KEY', 'GEMINI_API_KEY', 'OPENROUTER_API_KEY', 'ANTHROPIC_API_KEY'))
