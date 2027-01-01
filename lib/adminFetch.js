// v63 — Client-side fetch wrapper for every admin API call.
// Returns a Response-like object ({ ok, status, json(), text() }) whose json() ALWAYS resolves
// to an object. A browser abort, Vercel 504 HTML page, or dropped connection becomes a clear
// `{ ok: false, error: '...' }` instead of an uncaught TypeError or an eternal spinner.
// Drop-in replacement for `fetch` in admin client components.
export const ADMIN_TIMEOUT_MS = 22000;

const friendly = (status, body) => {
  if (body && typeof body.error === 'string' && body.error) return body.error;
  if (status === 504 || status === 408) return 'The server took too long to respond (504 Gateway Timeout). Check Admin > Connections and try again.';
  if (status === 503) return 'The server is temporarily overloaded or a Firebase service is unreachable. Try again in a moment.';
  if (status === 502) return 'Bad gateway: the server could not reach Firebase. Check Admin > Connections.';
  if (status >= 500) return `Server error (${status}). Try again, or check Admin > Connections.`;
  if (status === 0) return 'Could not reach the server. Check your internet connection and try again.';
  return `Request failed (${status}).`;
};

export async function adminFetch(url, opts = {}) {
  const options = opts || {};
  const timeoutMs = Math.max(1000, Number(options.timeoutMs) || ADMIN_TIMEOUT_MS);
  const outer = options.signal || null;
  const controller = new AbortController();
  let timedOut = false;
  let aborted = false;
  const onOuterAbort = () => { aborted = true; controller.abort(outer?.reason); };
  if (outer) {
    if (outer.aborted) onOuterAbort();
    else outer.addEventListener('abort', onOuterAbort, { once: true });
  }
  const timer = setTimeout(() => { timedOut = true; controller.abort(new Error('adminFetch timeout')); }, timeoutMs);

  const make = (status, text, parsed) => ({
    ok: Boolean(status >= 200 && status < 300),
    status,
    json: async () => parsed,
    text: async () => text,
  });

  try {
    const r = await fetch(url, { ...options, signal: controller.signal, cache: options.cache || 'no-store' });
    const text = await r.text().catch(() => '');
    let body = null;
    try { body = JSON.parse(text); } catch { /* Vercel 504 returns HTML */ }
    if (!body || typeof body !== 'object') body = {};
    // A plain "504 Gateway Timeout" HTML page from the proxy must always turn into a readable error.
    if (!r.ok && !body.error) body = { ...body, ok: false, error: friendly(r.status, body) };
    return make(r.status, text, body);
  } catch (e) {
    const status = timedOut ? 504 : 0;
    const error = timedOut
      ? `This request timed out after ${Math.round(timeoutMs / 1000)}s. Check Admin > Connections and try again.`
      : aborted && outer
      ? 'Request cancelled.'
      : 'Could not reach the server. Check your internet connection and try again.';
    return make(status, '', { ok: false, error, timedOut });
  } finally {
    clearTimeout(timer);
    if (outer) outer.removeEventListener('abort', onOuterAbort);
  }
}
