import { initialExchange, publicState, transition } from '../lib/exchange.mjs';
import { html, script, style, favicon, music } from '../work/browser-assets.mjs';

const ID = 'christmas-exchange';
const common = { 'Cache-Control': 'no-store, private', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin' };
const json = (data, status = 200) => Response.json(data, { status, headers: common });
let musicBytes;
function serveMusic(request) {
  musicBytes ??= Uint8Array.from(atob(music), char => char.charCodeAt(0));
  const size = musicBytes.length;
  const headers = {...common, 'Content-Type':'audio/mpeg', 'Accept-Ranges':'bytes', 'Content-Length':String(size)};
  if (request.method === 'HEAD') return new Response(null, {headers});
  const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('range') || '');
  if (range && (range[1] || range[2])) {
    const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
    const end = range[1] && range[2] ? Math.min(size - 1, Number(range[2])) : size - 1;
    if (!Number.isSafeInteger(start) || start >= size || start > end) {
      return new Response(null, {status:416, headers:{...headers, 'Content-Range':`bytes */${size}`, 'Content-Length':'0'}});
    }
    return new Response(musicBytes.slice(start, end + 1), {status:206, headers:{...headers, 'Content-Range':`bytes ${start}-${end}/${size}`, 'Content-Length':String(end - start + 1)}});
  }
  return new Response(musicBytes, {headers});
}
async function readState(db) {
  await db.prepare('INSERT OR IGNORE INTO exchanges (id, revision, data) VALUES (?, 0, ?)').bind(ID, JSON.stringify(initialExchange())).run();
  const row = await db.prepare('SELECT revision, data FROM exchanges WHERE id = ?').bind(ID).first();
  if (!row) throw new Error('Exchange unavailable.');
  return { state: JSON.parse(row.data), revision: row.revision };
}
async function api(request, env) {
  if (!env.DB) return json({error: 'The exchange is not ready yet. Please contact the host.'}, 503);
  if (request.method === 'GET') {
    try { const {state, revision} = await readState(env.DB); return json(publicState(state, revision)); }
    catch { return json({error: "We couldn't load the exchange. Please try again in a moment."}, 503); }
  }
  if (request.method !== 'POST') return json({error: 'Method not allowed.'}, 405);
  const origin = request.headers.get('origin');
  if (!origin || origin !== new URL(request.url).origin || request.headers.get('sec-fetch-site') === 'cross-site') return json({error: 'Please open the exchange page to continue.'}, 403);
  if (!request.headers.get('content-type')?.startsWith('application/json')) return json({error: 'Invalid request.'}, 415);
  let body;
  try {
    if (Number(request.headers.get('content-length')) > 16384) return json({error: 'Request too large.'}, 413);
    const raw = await request.text();
    if (raw.length > 16384) return json({error: 'Request too large.'}, 413);
    body = JSON.parse(raw);
    if (!body || typeof body.action !== 'string' || !Number.isInteger(body.revision)) throw new Error();
  } catch { return json({error: 'Invalid request.'}, 400); }
  try {
    const {state, revision} = await readState(env.DB);
    if (body.revision !== revision) return json({error: 'The exchange changed in another window. Your page has been updated; please try again.', state: publicState(state, revision)}, 409);
    let change;
    try { change = transition(state, body.action, body); }
    catch (e) { return json({error: e instanceof Error ? e.message : 'Unable to continue.'}, 400); }
    const result = await env.DB.prepare('UPDATE exchanges SET data = ?, revision = revision + 1 WHERE id = ? AND revision = ?').bind(JSON.stringify(change.state), ID, revision).run();
    if (!result.meta.changes) {
      const fresh = await readState(env.DB);
      return json({error: 'Another turn just updated the exchange. Please try again.', state: publicState(fresh.state, fresh.revision)}, 409);
    }
    return json({state: publicState(change.state, revision + 1), ...(change.recipient ? {recipient: change.recipient, recipientWishlist: change.recipientWishlist, recipientWishlistHtml: change.recipientWishlistHtml} : {})});
  } catch { return json({error: "We couldn't save your turn. Your existing draw is safe. Please try again."}, 503); }
}
export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
    if (path === '/api/exchange') return api(request, env);
    if (!['GET', 'HEAD'].includes(request.method)) return json({error:'Method not allowed.'},405);
    if (path === '/music/LinkBridge.mp3') return serveMusic(request);
    const assets = {'/': [html, 'text/html; charset=utf-8'], '/app.js': [script, 'text/javascript; charset=utf-8'], '/style.css': [style, 'text/css; charset=utf-8'], '/favicon.svg': [favicon, 'image/svg+xml']};
    if (!assets[path]) return new Response('Not found', {status:404, headers:common});
    const [body, type] = assets[path];
    const headers = {...common, 'Content-Type': type};
    if (path === '/') headers['Content-Security-Policy'] = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'; media-src 'self'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'self' https://chatgpt.com https://*.chatgpt.com";
    return new Response(request.method === 'HEAD' ? null : body, {headers});
  }
};
