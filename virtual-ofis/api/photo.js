import { json, guarded } from '../lib/http.js';
import { getPhoto } from '../lib/store.js';

export default guarded(async (req, res) => {
  const id = new URL(req.url, 'http://x').searchParams.get('id');
  const p = await getPhoto(String(id || ''));
  if (!p) return json(res, 404, { error: 'rasm yo‘q' });
  res.statusCode = 200;
  res.setHeader('content-type', p.type);
  res.setHeader('cache-control', 'private, max-age=86400');
  res.end(p.bytes);
});
