// Optional Telegram delivery for the daily report.
export const hasTelegram = () => Boolean(process.env.TG_BOT_TOKEN && process.env.TG_CHAT_ID);

export async function sendTelegram(text) {
  if (!hasTelegram()) return false;
  const res = await fetch(`https://api.telegram.org/bot${process.env.TG_BOT_TOKEN}/sendMessage`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ chat_id: process.env.TG_CHAT_ID, text: text.slice(0, 4000), disable_web_page_preview: true }),
  });
  return res.ok;
}
