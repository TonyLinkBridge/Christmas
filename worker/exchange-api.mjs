import { initialExchange, transition } from '../lib/exchange.mjs';
import { participant, tokenHash, clientState } from '../lib/participant-access.mjs';

const ID = 'christmas-exchange';
const common = { 'Cache-Control': 'no-store, private', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin' };
const json = (data, status = 200) => Response.json(data, { status, headers: common });
async function readState(db) {
  if (db.read) return db.read();
  await db.prepare('INSERT OR IGNORE INTO exchanges (id, revision, data) VALUES (?, 0, ?)').bind(ID, JSON.stringify(initialExchange())).run();
  const row = await db.prepare('SELECT revision, data FROM exchanges WHERE id = ?').bind(ID).first();
  if (!row) throw new Error('Exchange unavailable.');
  return { state: JSON.parse(row.data), revision: row.revision };
}
export default async function api(request, env) {
  const db = env.EXCHANGE_STORE || env.DB;
  const token = request.headers.get('x-participant-token') || '';
  if (!db) return json({error: 'The exchange is not ready yet. Please contact the host.'}, 503);
  if (request.method === 'GET') {
    try { const {state, revision} = await readState(db); return json(clientState(state, revision, await participant(state, token))); }
    catch { return json({error: "We couldn't load the exchange. Please try again in a moment."}, 503); }
  }
  if (request.method !== 'POST') return json({error: 'Method not allowed.'}, 405);
  const origin = request.headers.get('origin');
  if (!origin || origin !== (env.PUBLIC_ORIGIN || new URL(request.url).origin) || request.headers.get('sec-fetch-site') === 'cross-site') return json({error: 'Please open the exchange page to continue.'}, 403);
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
    const independent = ['add', 'draw', 'finish', 'result', 'host'].includes(body.action);
    const accessHash = body.action === 'add' ? await tokenHash(token) : null;
    let eventKey;
    for (let attempt = 0; attempt < (independent ? 16 : 1); attempt++) {
      const {state, revision} = await readState(db);
      const currentEventKey = state.resetMarker || 'initial';
      if (attempt === 0) eventKey = currentEventKey;
      if (currentEventKey !== eventKey) return json({error: 'The exchange changed in another window. Your page has been updated; please try again.', state: clientState(state, revision, await participant(state, token))}, 409);
      let viewer = await participant(state, token);
      if (['edit', 'remove', 'draw', 'finish', 'result', 'host'].includes(body.action) && (!viewer || viewer.id !== body.id)) return json({error: 'Open your personal link to view or change your entry.'}, 403);
      if (['start', 'shuffle', 'next', 'reset'].includes(body.action) && !viewer?.isHost) return json({error: 'Only a host can control this exchange.'}, 403);
      // Registration retries recover the same identity, never a second participant.
      if (body.action === 'add' && viewer) return json({state: clientState(state, revision, viewer)});
      if (body.action === 'add' && (body.eventKey !== undefined ? body.eventKey !== currentEventKey : attempt === 0 && body.revision !== revision)) return json({error: 'The exchange changed in another window. Your page has been updated; please try again.', state: clientState(state, revision, viewer)}, 409);
      if (body.action === 'add' && !accessHash) return json({error: 'Open your personal link to view or change your entry.'}, 403);
      if (!independent && body.revision !== revision) return json({error: 'The exchange changed in another window. Your page has been updated; please try again.', state: clientState(state, revision, viewer)}, 409);
      let change;
      try { change = transition(state, body.action, body); }
      catch (e) { return json({error: e instanceof Error ? e.message : 'Unable to continue.'}, 400); }
      if (body.action === 'add') {
        viewer = change.state.members.at(-1);
        viewer.accessHash = accessHash;
      }
      if (['reset', 'next'].includes(body.action)) change.state.resetMarker = crypto.randomUUID();
      const response = () => ({state: clientState(change.state, revision + 1, viewer), ...(change.recipient ? {recipient: change.recipient, recipientWishlist: change.recipientWishlist, recipientWishlistHtml: change.recipientWishlistHtml} : {})});
      const changes = db.save ? await db.save(change.state, revision) : (await db.prepare('UPDATE exchanges SET data = ?, revision = revision + 1 WHERE id = ? AND revision = ?').bind(JSON.stringify(change.state), ID, revision).run()).meta.changes;
      if (changes) return json(response());
    }
    const fresh = await readState(db);
    return json({error: 'Another turn just updated the exchange. Please try again.', state: clientState(fresh.state, fresh.revision, await participant(fresh.state, token))}, 409);
  } catch { return json({error: "We couldn't save your turn. Your existing draw is safe. Please try again."}, 503); }
}
