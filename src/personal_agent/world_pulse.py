"""Live world numbers for the Dunyo screen: rates, crypto, space, football and radio.

Every source is a free public endpoint that needs no account. Each one is cached
separately and fails on its own, so one slow service never blanks the panel.
"""

import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from threading import Lock
from urllib.parse import quote, urlsplit

from .observations import fetch

CBU = 'https://cbu.uz/uz/arkhiv-kursov-valyut/json/'
COINS = ('https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum,the-open-network,pax-gold'
         '&vs_currencies=usd&include_24hr_change=true')
ISS = 'https://api.wheretheiss.at/v1/satellites/25544'
LAUNCHES = 'https://ll.thespacedevs.com/2.2.0/launch/upcoming/?limit=6&mode=list'
FOOTBALL = 'https://site.api.espn.com/apis/site/v2/sports/soccer/{}/scoreboard'
LEAGUES = (('uefa.champions', 'Chempionlar ligasi'), ('eng.1', 'Premer-liga'),
           ('esp.1', 'La Liga'), ('ita.1', 'Seriya A'), ('ger.1', 'Bundesliga'))
RADIO = 'https://de1.api.radio-browser.info/json/stations/{}'
RATES = ('USD', 'EUR', 'RUB', 'KZT', 'CNY', 'TRY', 'GBP', 'AED')
COIN_NAMES = {'bitcoin': 'Bitkoin', 'ethereum': 'Ethereum', 'the-open-network': 'Toncoin',
              'pax-gold': 'Oltin (1 unsiya)'}
TTL = {'rates': 1800, 'crypto': 120, 'iss': 15, 'launches': 1800, 'football': 120, 'radio': 6 * 3600}


def _number(value):
    try:
        return float(str(value).replace(',', '.'))
    except (TypeError, ValueError):
        return None


def rates():
    rows = {row.get('Ccy'): row for row in fetch(CBU) if isinstance(row, dict)}
    result = []
    for code in RATES:
        row = rows.get(code)
        if not row:
            continue
        result.append({'code': code, 'name': row.get('CcyNm_UZ') or code, 'rate': _number(row.get('Rate')),
                       'diff': _number(row.get('Diff')), 'nominal': int(_number(row.get('Nominal')) or 1),
                       'date': row.get('Date', '')})
    return result


def crypto():
    data = fetch(COINS)
    return [{'id': key, 'name': name, 'usd': _number(data.get(key, {}).get('usd')),
             'change': _number(data.get(key, {}).get('usd_24h_change'))}
            for key, name in COIN_NAMES.items() if key in data]


def iss():
    data = fetch(ISS)
    return {'lat': _number(data.get('latitude')), 'lon': _number(data.get('longitude')),
            'altitude': _number(data.get('altitude')), 'speed': _number(data.get('velocity')),
            'visibility': data.get('visibility', '')}


def launches():
    data = fetch(LAUNCHES)
    result = []
    for row in data.get('results', [])[:6]:
        result.append({'name': row.get('name', ''), 'net': row.get('net', ''),
                       'status': (row.get('status') or {}).get('abbrev', ''),
                       'provider': row.get('lsp_name', ''), 'place': row.get('location', ''),
                       'image': row.get('image') if _safe_image(row.get('image')) else ''})
    return result


def _safe_image(url):
    return isinstance(url, str) and urlsplit(url).scheme == 'https'


def _league(code, title):
    data = fetch(FOOTBALL.format(code))
    games = []
    for event in data.get('events', [])[:8]:
        competition = (event.get('competitions') or [{}])[0]
        teams = competition.get('competitors') or []
        home = next((t for t in teams if t.get('homeAway') == 'home'), teams[0] if teams else {})
        away = next((t for t in teams if t.get('homeAway') == 'away'), teams[1] if len(teams) > 1 else {})
        status = (event.get('status') or {}).get('type') or {}
        games.append({'home': (home.get('team') or {}).get('shortDisplayName', ''), 'home_score': home.get('score', ''),
                      'away': (away.get('team') or {}).get('shortDisplayName', ''), 'away_score': away.get('score', ''),
                      'state': status.get('state', ''), 'detail': status.get('shortDetail', ''),
                      'date': event.get('date', '')})
    return {'league': title, 'games': games}


def football():
    with ThreadPoolExecutor(len(LEAGUES)) as pool:
        tables = list(pool.map(lambda item: _safe_call(_league, *item), LEAGUES))
    return [table for table in tables if table and table['games']]


def _station(row):
    url = row.get('url_resolved') or row.get('url') or ''
    if urlsplit(url).scheme != 'https':
        return None
    return {'name': (row.get('name') or '').strip()[:60], 'url': url, 'country': row.get('countrycode', ''),
            'tags': (row.get('tags') or '')[:60], 'codec': row.get('codec', '')}


def radio():
    query = 'search?hidebroken=true&order=clickcount&reverse=true&limit={}&{}'
    local = fetch(RADIO.format(query.format(25, 'countrycode=UZ')))
    world = fetch(RADIO.format(query.format(25, 'is_https=true')))
    seen, result = set(), {'uz': [], 'world': []}
    for key, rows in (('uz', local), ('world', world)):
        for row in rows:
            station = _station(row)
            if station and station['url'] not in seen and station['name']:
                seen.add(station['url'])
                result[key].append(station)
    result['uz'], result['world'] = result['uz'][:15], result['world'][:15]
    return result


def _safe_call(function, *args):
    try:
        return function(*args)
    except Exception:
        return None


class WorldPulse:
    SOURCES = {'rates': rates, 'crypto': crypto, 'iss': iss, 'launches': launches,
               'football': football, 'radio': radio}

    def __init__(self):
        self._cache = {}
        self._lock = Lock()

    def _get(self, name, force):
        now = time.monotonic()
        with self._lock:
            cached = self._cache.get(name)
        if cached and not force and now - cached[0] < TTL[name]:
            return cached[1]
        value = _safe_call(self.SOURCES[name])
        if value is None:
            return cached[1] if cached else None
        with self._lock:
            self._cache[name] = (now, value)
        return value

    def snapshot(self, parts=None, force=False):
        names = [name for name in (parts or self.SOURCES) if name in self.SOURCES]
        with ThreadPoolExecutor(max(1, len(names))) as pool:
            values = list(pool.map(lambda name: self._get(name, force), names))
        result = dict(zip(names, values))
        result['updated'] = datetime.now(timezone.utc).isoformat(timespec='seconds')
        return result


def radio_search(text):
    text = (text or '').strip()[:60]
    if not text:
        return []
    rows = fetch(RADIO.format('search?hidebroken=true&order=clickcount&reverse=true&limit=20&name=' + quote(text)))
    return [station for station in map(_station, rows) if station and station['name']]


def _site_url(value):
    value = (value or '').strip()
    if value and '://' not in value:
        value = 'https://' + value
    parts = urlsplit(value)
    if parts.scheme not in ('http', 'https') or '.' not in (parts.hostname or '') or len(value) > 300:
        raise ValueError('Sayt manzilini tekshiring, masalan uz0.uz')
    return value


def watched_sites():
    from .voice_common import CONFIG
    sites = CONFIG.get('watched_sites')
    return [site for site in sites if isinstance(site, str)][:20] if isinstance(sites, list) else []


def save_sites(urls):
    from .voice_common import save_config
    if not isinstance(urls, list) or len(urls) > 20:
        raise ValueError('Ko‘pi bilan 20 ta sayt kuzatiladi.')
    clean = list(dict.fromkeys(_site_url(url) for url in urls if str(url).strip()))
    save_config({'watched_sites': clean})
    return clean


def check_site(url):
    from .observations import request
    started = time.monotonic()
    try:
        with request(url, method='GET') as response:
            response.read(1024)
            code = response.status
    except Exception as error:  # HTTPError carries a status code; others mean unreachable.
        code = getattr(error, 'code', None)
        if code is None:
            return {'url': url, 'up': False, 'code': None, 'ms': None, 'error': type(error).__name__}
    return {'url': url, 'up': 200 <= code < 400, 'code': code,
            'ms': round((time.monotonic() - started) * 1000), 'error': ''}


def check_sites():
    sites = watched_sites()
    if not sites:
        return []
    with ThreadPoolExecutor(min(8, len(sites))) as pool:
        return list(pool.map(check_site, sites))
