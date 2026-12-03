import { publicState } from './exchange.mjs';

export async function tokenHash(token) {
  if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) return null;
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('');
}
export async function participant(state, token) {
  const hash = await tokenHash(token);
  return hash ? state.members.find(member => member.accessHash === hash) || null : null;
}
export function clientState(state, revision, viewer) {
  const current = viewer && state.members.find(member => member.id === viewer.id);
  return {...publicState(state, revision), viewer: current ? {id: current.id, name: current.name, done: current.done, drawn: Boolean(current.drawn || state.active === current.id), isHost: Boolean(current.isHost), wishlist: current.wishlist || '', wishlistHtml: current.wishlistHtml || ''} : null};
}
