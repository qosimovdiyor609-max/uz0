from personal_agent import world_pulse


SAMPLES = {
    world_pulse.CBU: [
        {'Ccy': 'USD', 'CcyNm_UZ': 'AQSh dollari', 'Rate': '12850.12', 'Diff': '-10.5', 'Nominal': '1', 'Date': '06.12.2026'},
        {'Ccy': 'KZT', 'CcyNm_UZ': 'Qozog‘iston tengesi', 'Rate': '24.9', 'Diff': '0.1', 'Nominal': '1', 'Date': '06.12.2026'},
        {'Ccy': 'XXX', 'Rate': '1'},
    ],
    world_pulse.COINS: {'bitcoin': {'usd': 101000.5, 'usd_24h_change': -1.2}, 'pax-gold': {'usd': 2700}},
    world_pulse.ISS: {'latitude': 41.3, 'longitude': 69.2, 'altitude': 420.1, 'velocity': 27600, 'visibility': 'daylight'},
    world_pulse.LAUNCHES: {'results': [{'name': 'Falcon 9 | Starlink', 'net': '2026-12-07T10:00:00Z',
                                        'status': {'abbrev': 'Go'}, 'lsp_name': 'SpaceX', 'location': 'Florida',
                                        'image': 'http://insecure.example/x.png'}]},
}


def fake_fetch(url):
    if url in SAMPLES:
        return SAMPLES[url]
    if 'espn' in url:
        if 'eng.1' not in url:
            raise OSError('offline')
        return {'events': [{'date': '2026-12-06T15:00Z', 'status': {'type': {'state': 'in', 'shortDetail': "67'"}},
                            'competitions': [{'competitors': [
                                {'homeAway': 'home', 'score': '2', 'team': {'shortDisplayName': 'Arsenal'}},
                                {'homeAway': 'away', 'score': '1', 'team': {'shortDisplayName': 'Chelsea'}}]}]}]}
    if 'radio-browser' in url:
        return [{'name': 'Radio A', 'url_resolved': 'https://stream.example/a', 'countrycode': 'UZ'},
                {'name': 'Plain', 'url_resolved': 'http://stream.example/b', 'countrycode': 'UZ'}]
    raise OSError('unexpected ' + url)


def test_snapshot_parses_sources_and_survives_failures(monkeypatch):
    monkeypatch.setattr(world_pulse, 'fetch', fake_fetch)
    data = world_pulse.WorldPulse().snapshot()
    assert [row['code'] for row in data['rates']] == ['USD', 'KZT']
    assert data['rates'][0]['rate'] == 12850.12 and data['rates'][0]['diff'] == -10.5
    assert {row['id'] for row in data['crypto']} == {'bitcoin', 'pax-gold'}
    assert data['iss']['lat'] == 41.3 and data['iss']['visibility'] == 'daylight'
    assert data['launches'][0]['provider'] == 'SpaceX' and data['launches'][0]['image'] == ''
    assert data['football'] == [{'league': 'Premer-liga', 'games': [
        {'home': 'Arsenal', 'home_score': '2', 'away': 'Chelsea', 'away_score': '1',
         'state': 'in', 'detail': "67'", 'date': '2026-12-06T15:00Z'}]}]
    # Only HTTPS streams are offered, and duplicates across lists are dropped.
    assert data['radio']['uz'] == [{'name': 'Radio A', 'url': 'https://stream.example/a', 'country': 'UZ',
                                    'tags': '', 'codec': ''}]
    assert data['radio']['world'] == []


def test_cached_value_kept_when_source_fails(monkeypatch):
    pulse = world_pulse.WorldPulse()
    monkeypatch.setattr(world_pulse, 'fetch', fake_fetch)
    first = pulse.snapshot(['iss'])['iss']

    def broken(url):
        raise OSError('down')
    monkeypatch.setattr(world_pulse, 'fetch', broken)
    assert pulse.snapshot(['iss'], force=True)['iss'] == first
    assert world_pulse.WorldPulse().snapshot(['rates'])['rates'] is None


def test_radio_search_requires_text(monkeypatch):
    monkeypatch.setattr(world_pulse, 'fetch', fake_fetch)
    assert world_pulse.radio_search('  ') == []
    assert world_pulse.radio_search('radio')[0]['name'] == 'Radio A'


def test_site_urls_are_normalised_and_checked(monkeypatch):
    saved = {}
    monkeypatch.setattr('personal_agent.voice_common.save_config', lambda values: saved.update(values))
    assert world_pulse.save_sites(['uz0.uz', 'https://uz0.uz', ' ']) == ['https://uz0.uz']
    assert saved == {'watched_sites': ['https://uz0.uz']}
    for bad in (['ftp://x'], ['javascript:alert(1)'], ['x'] * 21):
        try:
            world_pulse.save_sites(bad)
        except ValueError:
            continue
        raise AssertionError(bad)

    class Response:
        status = 200
        def __enter__(self): return self
        def __exit__(self, *a): return False
        def read(self, n): return b''
    monkeypatch.setattr('personal_agent.observations.request', lambda url, method='GET': Response())
    row = world_pulse.check_site('https://uz0.uz')
    assert row['up'] and row['code'] == 200

    def down(url, method='GET'):
        raise OSError('refused')
    monkeypatch.setattr('personal_agent.observations.request', down)
    assert world_pulse.check_site('https://uz0.uz') == {'url': 'https://uz0.uz', 'up': False, 'code': None,
                                                        'ms': None, 'error': 'OSError'}


def test_hermes_log_tail_reads_recent_errors(tmp_path, monkeypatch):
    import time
    from personal_agent import hermes_tasks
    logs = tmp_path / 'logs'
    logs.mkdir()
    (logs / 'errors.log').write_text('ok line\nERROR openrouter 402 key sk-or-v1-abcdef123456789 insufficient\n', encoding='utf-8')
    monkeypatch.setattr(hermes_tasks, 'HERMES_HOME', tmp_path)
    tail = hermes_tasks.hermes_log_tail(time.time())
    assert tail == ['ERROR openrouter 402 key sk-or-v…1… insufficient'] or (len(tail) == 1 and '123456789' not in tail[0])
    assert hermes_tasks.hermes_log_tail(time.time() + 100) == []


def test_hermes_log_tail_ignores_stale_entries_still_in_the_tail_window(tmp_path, monkeypatch):
    import time
    from datetime import datetime, timedelta
    from personal_agent import hermes_tasks
    logs = tmp_path / 'logs'
    logs.mkdir()
    now = datetime.now()
    stale_stamp = (now - timedelta(hours=1)).strftime('%Y-%m-%d %H:%M:%S,000')
    fresh_stamp = now.strftime('%Y-%m-%d %H:%M:%S,000')
    # A call that started a moment ago must not surface an hour-old error that happens to
    # still sit inside the file's read window just because the file was touched again since.
    content = (f'{stale_stamp} ERROR old.module Stale failure from an earlier run\n'
               'Traceback (most recent call last):\n  File "old.py", line 1\nValueError: old detail\n'
               f'{fresh_stamp} ERROR new.module Fresh failed request\n')
    (logs / 'errors.log').write_text(content, encoding='utf-8')
    monkeypatch.setattr(hermes_tasks, 'HERMES_HOME', tmp_path)
    tail = hermes_tasks.hermes_log_tail(time.time() - 5)
    assert any('Fresh failed request' in line for line in tail)
    assert not any('Stale failure' in line or 'old detail' in line for line in tail)
