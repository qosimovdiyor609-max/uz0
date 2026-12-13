// Live facts the model must not guess: exchange rates (Central Bank of Uzbekistan) and weather (Open-Meteo).
const CITIES = {
  toshkent: [41.31, 69.28, 'Toshkent'], tashkent: [41.31, 69.28, 'Toshkent'], ташкент: [41.31, 69.28, 'Toshkent'],
  samarqand: [39.65, 66.96, 'Samarqand'], buxoro: [39.77, 64.42, 'Buxoro'], andijon: [40.78, 72.34, 'Andijon'],
  namangan: [41.0, 71.67, 'Namangan'], "farg'ona": [40.39, 71.79, 'Farg‘ona'], fargona: [40.39, 71.79, 'Farg‘ona'],
  qarshi: [38.86, 65.79, 'Qarshi'], nukus: [42.46, 59.6, 'Nukus'], xiva: [41.38, 60.36, 'Xiva'],
  urganch: [41.55, 60.63, 'Urganch'], termiz: [37.22, 67.28, 'Termiz'], jizzax: [40.12, 67.84, 'Jizzax'],
  navoiy: [40.1, 65.38, 'Navoiy'], guliston: [40.49, 68.78, 'Guliston'], moskva: [55.76, 37.62, 'Moskva'],
};

const WEATHER = {
  0: 'ochiq ☀️', 1: 'asosan ochiq 🌤', 2: 'qisman bulutli ⛅', 3: 'bulutli ☁️', 45: 'tuman 🌫', 48: 'tuman 🌫',
  51: 'mayda yomg‘ir 🌦', 53: 'mayda yomg‘ir 🌦', 55: 'yomg‘ir 🌧', 61: 'yomg‘ir 🌧', 63: 'yomg‘ir 🌧', 65: 'kuchli yomg‘ir 🌧',
  66: 'muzli yomg‘ir 🌧', 67: 'muzli yomg‘ir 🌧', 71: 'qor 🌨', 73: 'qor 🌨', 75: 'kuchli qor ❄️', 77: 'qor donalari 🌨',
  80: 'jala 🌦', 81: 'jala 🌧', 82: 'kuchli jala ⛈', 85: 'qor 🌨', 86: 'kuchli qor ❄️', 95: 'momaqaldiroq ⛈', 96: 'do‘l ⛈', 99: 'do‘l ⛈',
};

const getJson = async (url) => {
  const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error(`${url.split('/')[2]} ${response.status}`);
  return response.json();
};

export const wantsRates = (text) => /kurs|dollar|valyut|usd|rubl|yevro|evro|euro|so['‘’`]?m\b|курс|доллар/i.test(text);
export const wantsWeather = (text) => /havo|ob-havo|weather|pogoda|погода|yomg['‘’`]?ir|qor yog|harorat|sovuq|issiq/i.test(text);

export async function rates() {
  const list = await getJson('https://cbu.uz/uz/arkhiv-kursov-valyut/json/');
  const pick = (code) => list.find((item) => item.Ccy === code);
  const line = (code, flag) => {
    const item = pick(code);
    if (!item) return null;
    const diff = Number(item.Diff);
    return `${flag} 1 ${code} = ${Number(item.Rate).toLocaleString('ru-RU')} so‘m (${diff >= 0 ? '+' : ''}${diff})`;
  };
  return [`Markaziy bank kursi (${pick('USD')?.Date || 'bugun'}):`, line('USD', '💵'), line('EUR', '💶'), line('RUB', '🇷🇺')]
    .filter(Boolean)
    .join('\n');
}

export async function weather(text = '') {
  const lower = text.toLowerCase();
  const [lat, lon, name] = Object.entries(CITIES).find(([key]) => lower.includes(key))?.[1] || CITIES.toshkent;
  const data = await getJson(
    `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
      '&current=temperature_2m,weather_code,wind_speed_10m' +
      '&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code' +
      '&timezone=Asia%2FTashkent&forecast_days=2',
  );
  const now = data.current;
  const day = (i, label) =>
    `${label}: ${Math.round(data.daily.temperature_2m_min[i])}…${Math.round(data.daily.temperature_2m_max[i])}°C, ` +
    `${WEATHER[data.daily.weather_code[i]] || ''}, yog‘ingarchilik ehtimoli ${data.daily.precipitation_probability_max[i] ?? 0}%`;
  return [
    `${name} ob-havosi:`,
    `Hozir: ${Math.round(now.temperature_2m)}°C, ${WEATHER[now.weather_code] || ''}, shamol ${Math.round(now.wind_speed_10m)} km/soat`,
    day(0, 'Bugun'),
    day(1, 'Ertaga'),
  ].join('\n');
}

/** Facts to put in front of the model for this question (empty when none apply). */
export async function liveFacts(text) {
  const facts = [];
  if (wantsRates(text)) facts.push(await rates().catch(() => 'Valyuta kursini hozir olib bo‘lmadi.'));
  if (wantsWeather(text)) facts.push(await weather(text).catch(() => 'Ob-havoni hozir olib bo‘lmadi.'));
  return facts.join('\n\n');
}
