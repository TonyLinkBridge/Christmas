import { SUPABASE_URL, SUPABASE_ANON_KEY } from './supabase-config.mjs';

const headers = { 'Cache-Control': 'no-store, private', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin' };
const json = (data, status) => Response.json(data, { status, headers });
export async function proxyExchange(request, fetcher = fetch) {
  if (!['GET', 'POST'].includes(request.method)) return json({error: 'Method not allowed.'}, 405);
  let body;
  if (request.method === 'POST') {
    if (request.headers.get('origin') !== new URL(request.url).origin || request.headers.get('sec-fetch-site') === 'cross-site') return json({error: 'Please open the exchange page to continue.'}, 403);
    if (!request.headers.get('content-type')?.startsWith('application/json')) return json({error: 'Invalid request.'}, 415);
    if (Number(request.headers.get('content-length')) > 16384) return json({error: 'Request too large.'}, 413);
    body = await request.text();
    if (body.length > 16384) return json({error: 'Request too large.'}, 413);
  }
  try {
    const response = await fetcher(`${SUPABASE_URL}/functions/v1/secret-santa-exchange`, {
      method: request.method,
      headers: { Authorization: `Bearer ${SUPABASE_ANON_KEY}`, apikey: SUPABASE_ANON_KEY, 'Content-Type': 'application/json', 'x-participant-token': request.headers.get('x-participant-token') || '', ...(body !== undefined ? { Origin: SUPABASE_URL } : {}) },
      ...(body !== undefined ? { body } : {}),
      signal: AbortSignal.timeout(20000),
      redirect: 'error',
    });
    if (![200, 400, 403, 405, 409, 413, 415, 503].includes(response.status)) throw new Error('Exchange unavailable.');
    return new Response(await response.text(), { status: response.status, headers: { ...headers, 'Content-Type': 'application/json' } });
  } catch {
    return json({error: request.method === 'GET' ? "We couldn't load the exchange. Please try again in a moment." : "We couldn't save your turn. Your existing draw is safe. Please try again."}, 503);
  }
}
