const KEY = 'santa-personal-access';
const valid = token => typeof token === 'string' && /^[a-f0-9]{64}$/.test(token);

export function resolveAccess(hash, storage) {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  if (params.has('p')) return valid(params.get('p')) ? params.get('p') : '';
  try { const token = storage.getItem(KEY); return valid(token) ? token : ''; }
  catch { return ''; }
}
export function rememberAccess(token, storage) {
  try { if (valid(token)) storage.setItem(KEY, token); else storage.removeItem(KEY); return true; }
  catch { return false; }
}
export function newAccessToken() {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), byte => byte.toString(16).padStart(2, '0')).join('');
}
