import { fail, ok, type Result } from '../result/Result';

const TIMEOUT_MS = 45_000;

/** POST JSON with a timeout; maps transport and HTTP errors to short Uzbek messages. */
export async function postJson<T>(url: string, body: unknown, headers: Record<string, string> = {}): Promise<Result<T>> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!response.ok) return fail(describeStatus(response.status));
    return ok((await response.json()) as T);
  } catch (error) {
    const aborted = error instanceof Error && error.name === 'AbortError';
    return fail(aborted ? 'Javob kelmadi (vaqt tugadi). Qayta urinib ko‘ring.' : 'Internetga ulanib bo‘lmadi.');
  } finally {
    clearTimeout(timer);
  }
}

function describeStatus(status: number): string {
  if (status === 400) return 'So‘rov noto‘g‘ri. Model nomini tekshiring.';
  if (status === 401 || status === 403) return 'API kaliti noto‘g‘ri yoki ruxsat yo‘q.';
  if (status === 404) return 'Model topilmadi. Sozlamalardan boshqa model tanlang.';
  if (status === 429) return 'Bepul limit tugadi. Birozdan keyin urinib ko‘ring.';
  if (status >= 500) return 'AI xizmatida nosozlik. Keyinroq urinib ko‘ring.';
  return `AI xizmati xato qaytardi (${status}).`;
}
