import api from './exchange-api.mjs';
import { proxyExchange } from '../lib/supabase-proxy.mjs';
import { html, script, style, favicon, music } from '../work/browser-assets.mjs';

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
export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
    if (path === '/api/exchange') return env?.LOCAL_SQLITE ? api(request, env) : proxyExchange(request);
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
