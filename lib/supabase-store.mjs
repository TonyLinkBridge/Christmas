import { initialExchange } from './exchange.mjs';

const ID = 'christmas-exchange';
export function createSupabaseStore(url, secretKey, fetcher = fetch) {
  const endpoint = `${url}/rest/v1/secret_santa_exchanges`;
  async function query(params, method = 'GET', body, prefer) {
    const response = await fetcher(`${endpoint}?${params}`, {
      method,
      headers: {
        apikey: secretKey,
        ...(secretKey.startsWith('eyJ') ? { Authorization: `Bearer ${secretKey}` } : {}),
        'Content-Type': 'application/json',
        ...(prefer ? { Prefer: prefer } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) throw new Error(`Exchange storage returned ${response.status}.`);
    return response.status === 204 || prefer?.includes('return=minimal') ? null : response.json();
  }
  return {
    async read() {
      await query('on_conflict=id', 'POST', { id: ID, revision: 0, data: initialExchange() }, 'resolution=ignore-duplicates,return=minimal');
      const [row] = await query(`id=eq.${ID}&select=revision,data`);
      if (!row) throw new Error('Exchange unavailable.');
      return { state: row.data, revision: row.revision };
    },
    async save(state, revision) {
      const rows = await query(`id=eq.${ID}&revision=eq.${revision}&select=id`, 'PATCH', { data: state, revision: revision + 1 }, 'return=representation');
      return rows.length;
    },
  };
}
