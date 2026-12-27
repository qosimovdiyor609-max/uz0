// Called every few minutes (GitHub Actions schedule + Vercel daily cron) to send scheduled posts.
import { getJ } from '../lib/db.js';
import { runDue } from '../lib/extras.js';

export default async function handler(req, res) {
  try {
    const done = await runDue(Date.now(), id => getJ('bot:' + id));
    return res.status(200).json({ ok: true, sent: done.length });
  } catch (e) {
    console.error('tick', e);
    return res.status(200).json({ ok: false });
  }
}
