import api from '../../../worker/exchange-api.mjs';
import { createSupabaseStore } from '../../../lib/supabase-store.mjs';

// Keys stay inside the Supabase runtime; the website only calls this API.
const secret = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}').default || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
const store = createSupabaseStore(Deno.env.get('SUPABASE_URL'), secret);
// The gateway's internal request URL differs from the public project origin.
Deno.serve(request => api(request, { EXCHANGE_STORE: store, PUBLIC_ORIGIN: Deno.env.get('SUPABASE_URL') }));
