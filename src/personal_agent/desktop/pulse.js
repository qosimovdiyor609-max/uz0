(() => {
  const panel = document.querySelector('#world-pulse');
  if (!panel) return;
  const $p = selector => panel.querySelector(selector);
  const safe = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const number = (value, digits = 2) => value == null ? '—' : Number(value).toLocaleString('uz-UZ', {maximumFractionDigits: digits});
  const delta = value => value == null ? '' : `<b class="${value >= 0 ? 'up' : 'down'}">${value >= 0 ? '▲' : '▼'} ${number(Math.abs(value), 2)}</b>`;
  const time = value => {
    const date = new Date(value);
    return isNaN(date) ? '' : date.toLocaleString('uz-UZ', {timeZone: 'Asia/Tashkent', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit'});
  };
  let open = false, radioList = 'uz', stations = {uz: [], world: []}, searchRows = null, timers = [];

  function rates(rows) {
    $p('#pulse-rates').innerHTML = rows?.length ? `<table>${rows.map(r =>
      `<tr><td>${safe(r.nominal > 1 ? r.nominal + ' ' : '')}${safe(r.code)}</td><td>${number(r.rate)} so‘m</td><td>${delta(r.diff)}</td></tr>`).join('')}</table>
      <small>${safe(rows[0].date)} holatiga</small>` : '<p class="rail-empty">Kurslar olinmadi.</p>';
  }
  function crypto(rows) {
    $p('#pulse-crypto').innerHTML = rows?.length ? `<table>${rows.map(r =>
      `<tr><td>${safe(r.name)}</td><td>$${number(r.usd, r.usd > 100 ? 0 : 3)}</td><td>${r.change == null ? '' : `<b class="${r.change >= 0 ? 'up' : 'down'}">${r.change >= 0 ? '+' : ''}${number(r.change, 1)}%</b>`}</td></tr>`).join('')}</table>`
      : '<p class="rail-empty">Kripto narxlari olinmadi.</p>';
  }
  function iss(row) {
    if (!row || row.lat == null) { $p('#pulse-iss').innerHTML = '<p class="rail-empty">XKS joylashuvi olinmadi.</p>'; return; }
    const x = (row.lon + 180) / 360 * 100, y = (90 - row.lat) / 180 * 100;
    $p('#pulse-iss').innerHTML = `<div class="pulse-mini-map"><i style="left:${x}%;top:${y}%"></i></div>
      <p>Kenglik ${number(row.lat, 2)}°, uzunlik ${number(row.lon, 2)}° · balandlik ${number(row.altitude, 0)} km · tezlik ${number(row.speed, 0)} km/soat
      ${row.visibility === 'daylight' ? '· kunduzgi tomonda' : row.visibility ? '· tungi tomonda' : ''}</p>
      <button class="atlas-action" type="button" id="pulse-iss-map">Xaritada ko‘rsatish</button>`;
    $p('#pulse-iss-map').onclick = () => window.dispatchEvent(new CustomEvent('world-focus', {detail: {id: 'pulse-iss', kind: 'iss', lat: row.lat, lon: row.lon, place: 'XKS — Xalqaro kosmik stansiya'}}));
  }
  function launches(rows) {
    $p('#pulse-launches').innerHTML = rows?.length ? `<ul>${rows.map(r =>
      `<li><strong>${safe(r.name)}</strong><span>${safe(time(r.net))} · ${safe(r.provider)}${r.status ? ' · ' + safe(r.status) : ''}</span><small>${safe(r.place)}</small></li>`).join('')}</ul>`
      : '<p class="rail-empty">Uchirishlar ro‘yxati olinmadi.</p>';
  }
  function football(tables) {
    $p('#pulse-football').innerHTML = tables?.length ? `<div class="pulse-leagues">${tables.map(t =>
      `<section><h4>${safe(t.league)}</h4><ul>${t.games.map(g =>
        `<li class="${g.state === 'in' ? 'live' : ''}"><span>${safe(g.home)}</span><b>${g.state === 'pre' ? safe(time(g.date)) : safe(g.home_score) + ' : ' + safe(g.away_score)}</b><span>${safe(g.away)}</span><small>${safe(g.state === 'in' ? 'JONLI · ' + g.detail : g.state === 'post' ? 'Tugadi' : '')}</small></li>`).join('')}</ul></section>`).join('')}</div>`
      : '<p class="rail-empty">Bugun bu ligalarda o‘yin yo‘q yoki natijalar olinmadi.</p>';
  }
  function radio() {
    const rows = searchRows || stations[radioList] || [];
    panel.querySelectorAll('[data-radio]').forEach(b => b.setAttribute('aria-pressed', String(!searchRows && b.dataset.radio === radioList)));
    $p('#pulse-radio').innerHTML = rows.length ? `<ul class="pulse-stations">${rows.map((s, i) =>
      `<li><button type="button" data-station="${i}">▶ ${safe(s.name)}</button><small>${safe(s.country)}${s.tags ? ' · ' + safe(s.tags) : ''}</small></li>`).join('')}</ul>`
      : '<p class="rail-empty">Radiolar topilmadi.</p>';
    $p('#pulse-radio').querySelectorAll('[data-station]').forEach(button => button.onclick = () => play(rows[Number(button.dataset.station)]));
  }
  function play(station) {
    const audio = $p('#pulse-audio');
    $p('#pulse-player').hidden = false;
    $p('#pulse-now').textContent = 'Hozir: ' + station.name;
    audio.src = station.url;
    audio.play().catch(() => { $p('#pulse-now').textContent = station.name + ' ochilmadi. Boshqasini tanlang.'; });
  }

  let sites = [], wasDown = new Set();
  function siteRows(rows) {
    sites = rows || [];
    $p('#pulse-sites').innerHTML = sites.length ? `<ul class="pulse-sites">${sites.map((r, i) =>
      `<li class="${r.up ? 'ok' : 'down'}"><i></i><span>${safe(r.url.replace(/^https?:\/\//, ''))}</span>
       <small>${r.up ? `ishlayapti · ${r.code} · ${r.ms} ms` : `ishlamayapti${r.code ? ' · ' + r.code : r.error ? ' · ' + safe(r.error) : ''}`}</small>
       <button type="button" data-site="${i}" aria-label="${safe(r.url)} ni olib tashlash">×</button></li>`).join('')}</ul>`
      : '<p class="rail-empty">Hali sayt qo‘shilmagan. Saytingiz ishlamay qolsa, shu yerda qizil bo‘lib ko‘rinadi.</p>';
    $p('#pulse-sites').querySelectorAll('[data-site]').forEach(button => button.onclick = () =>
      saveSites(sites.filter((_, i) => i !== Number(button.dataset.site)).map(r => r.url)));
    sites.filter(r => !r.up && !wasDown.has(r.url)).forEach(r => typeof toast === 'function' && toast(`${r.url} ishlamayapti`, true));
    wasDown = new Set(sites.filter(r => !r.up).map(r => r.url));
  }
  async function saveSites(urls) {
    try { siteRows(await rpc('sites-save', {urls})); } catch (error) { typeof toast === 'function' && toast(error.message, true); }
  }
  async function checkSites() {
    try { siteRows(await rpc('sites-check')); } catch (error) { $p('#pulse-sites').innerHTML = `<p class="rail-empty">${safe(error.message)}</p>`; }
  }
  $p('#pulse-site-form').onsubmit = event => {
    event.preventDefault();
    const url = event.target.url.value.trim();
    if (!url) return;
    event.target.url.value = '';
    $p('#pulse-sites').insertAdjacentHTML('afterbegin', '<p class="rail-empty">Tekshirilmoqda…</p>');
    saveSites([...sites.map(r => r.url), url]);
  };

  async function load(parts, refresh = false) {
    try {
      const data = await rpc('world-pulse', {parts, refresh});
      if ('rates' in data) rates(data.rates);
      if ('crypto' in data) crypto(data.crypto);
      if ('iss' in data) iss(data.iss);
      if ('launches' in data) launches(data.launches);
      if ('football' in data) football(data.football);
      if ('radio' in data && data.radio) { stations = data.radio; if (!searchRows) radio(); }
      $p('#pulse-status').textContent = 'Yangilandi: ' + new Date().toLocaleTimeString('uz-UZ', {timeZone: 'Asia/Tashkent'});
    } catch (error) {
      $p('#pulse-status').textContent = error.message;
    }
  }
  function start() {
    stop();
    load(null);
    checkSites();
    timers = [setInterval(() => load(['iss']), 15000), setInterval(() => load(['crypto', 'football']), 120000),
              setInterval(() => load(['rates', 'launches']), 1800000), setInterval(checkSites, 300000)];
  }
  function stop() { timers.forEach(clearInterval); timers = []; }

  $p('#pulse-refresh').onclick = () => load(null, true);
  $p('#pulse-ai').onclick = () => {
    const input = document.querySelector('#hud-chat-text'), form = document.querySelector('#hud-chat-form');
    if (!input || !form) return;
    input.value = 'Hozir dunyoda nima gap? Eng muhim 5 ta yangilikni o‘zbekcha, qisqa va manbasi bilan aytib ber.';
    form.requestSubmit();
    input.focus();
  };
  panel.querySelectorAll('[data-radio]').forEach(button => button.onclick = () => { searchRows = null; radioList = button.dataset.radio; radio(); });
  $p('#pulse-radio-search').onsubmit = async event => {
    event.preventDefault();
    const query = event.target.q.value.trim();
    if (!query) { searchRows = null; radio(); return; }
    $p('#pulse-radio').innerHTML = '<p class="rail-empty">Qidirilmoqda…</p>';
    try { searchRows = await rpc('radio-search', {query}); } catch (error) { searchRows = []; }
    radio();
  };
  window.addEventListener('atlas-mode', event => {
    panel.hidden = event.detail !== 'pulse';
    if (!panel.hidden && !open) { open = true; start(); }
    else if (panel.hidden && open) { open = false; stop(); }
  });
})();
