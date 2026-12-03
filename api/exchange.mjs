import { proxyExchange } from '../lib/supabase-proxy.mjs';

export default { fetch: request => proxyExchange(request) };
