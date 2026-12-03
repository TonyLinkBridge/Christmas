# Secret Santa

A private Christmas gift exchange for Tony’s event with an expandable guest list. Each participant uses a personal secret link; no email login is required. English and Chinese interface, manually entered names, festive gift wheel, private reveal, automatic concealment, and persistent results.

## Random matching and shared-page wishlists

Anyone can join using a name of 1–40 characters. At least two guests are required. There are no predefined guests, named groups, person-specific exclusions or first-event rules. All rounds use the same shared pool. Every participant sends and receives exactly one gift and cannot draw themselves.

The server uses cryptographic Fisher–Yates shuffling and retries permutations containing self matches. The mapping is generated atomically when the host starts the exchange; spin and stop control reveal timing. Shuffling the displayed guest list does not predetermine gift matches. General name normalization and duplicate checks remain; specific-person aliases and forced spelling have been removed.

When adding or editing a name, guests may enter an optional wishlist of up to 500 characters: gift ideas, product links, preferences and things to avoid. Click **Join the list** below the wishlist to save the name and wishlist together. Names and wishlists can be edited until the exchange starts. The recipient’s wishlist appears with their revealed name and hides with it, including after 30 seconds or switching away from the page. The wishlist uses the Arc rich text editor, installed with `pnpm dlx shadcn@latest add @uiarc/rich-text-editor`. Select text for bold, italics or links; type `/` for lists and headings. Formatting is saved and shown in the result. Links open in a separate tab. Empty wishlists show a friendly fallback.

Each participant receives a personal link when joining. Its random 256-bit key stays in the URL fragment and is sent only in the `x-participant-token` API header; the database stores its SHA-256 hash. Save the link and send it only to that participant. Anyone holding it has that participant’s access. The public API returns only names, completion status and whether a wishlist exists. A verified link can read and edit its own wishlist, and its assigned recipient’s wishlist after drawing. Other participants cannot read, edit, remove or draw under that identity, including by calling the API directly. Existing entries require a privately issued link from the host; there is no public name-claim endpoint. Previously downloaded wishlists cannot be recalled from old browsers.

Reloads, simultaneous requests and interrupted turns preserve saved results. After completing a turn, its personal link can reopen the saved result using **View my match**; it never recalculates a match. A fresh event can be started once everyone finishes. Upgrading preserves existing records and never recalculates an already-locked exchange; legacy records without a wishlist work as empty wishlists.

**Reset** is available below the exchange panel and inside the match dialog. One click immediately clears all saved names, wishlists, pairings and progress and returns to round 1, without a confirmation dialog. It also clears unsaved form fields and the current reveal in that browser. The change is saved to Supabase and survives reloads. Reset, start, shuffle and next-event controls remain public as previously requested. Reset clears all personal-link grants as well; anyone who can access the site can reset the event. Other open pages need a refresh; stale actions cannot restore the cleared event.

## Local use

Requires Node.js 24 or newer for the built-in SQLite preview adapter.

```sh
npm install
npm run build
npm test
npm run dev
```

Open the printed loopback URL. The local website and Vercel API use the dedicated **Secret Santa** Supabase project (`galesfuiyiynbxsxzcse`, Singapore) in KopiCopy. Names, wishlists and locked pairings live in `public.secret_santa_exchanges`. Internet access is required. The existing `.local/exchange.sqlite` is preserved; use `SANTA_LOCAL_SQLITE=1 npm run dev` only for a separate offline event. Offline data does not sync automatically. Tests use temporary databases and never consume the actual event.

The same-origin `/api/exchange` endpoint proxies to the `secret-santa-exchange` Edge Function, which runs the existing pairing logic. The database has RLS enabled and no client grants or public policies: only the function's backend key can read or write it. The checked-in project URL and legacy anon JWT identify the project and authorize function invocation; they are not administrator credentials. Function JWT verification stays enabled. No service-role or secret key is stored in the repository or sent to the browser. Participant access is checked by the backend using personal-link hashes, independently of the Supabase anon key.

Vercel detects `api/exchange.mjs` as its server endpoint; deploy the project root with the existing `vercel.json`. `supabase/config.toml`, `supabase/secret-santa.sql` and `supabase/functions/secret-santa-exchange/index.js` describe the linked backend. No Supabase SDK or extra dependency is required. Local source changes do not publish the Vercel website automatically.

## Source

- `app/page.tsx` and `app/globals.css`: participant interface.
- `lib/exchange.mjs`: server-only pairing and state transitions.
- `worker/index.js`: API routing and asset serving; `worker/exchange-api.mjs`: shared request validation and revision checks.
- `api/exchange.mjs` and `lib/supabase-proxy.mjs`: Vercel endpoint and same-origin proxy.
- `supabase/`: linked project configuration, backend function and Postgres schema.
- `drizzle/`: retained SQLite schema for isolated tests and offline use.
- `scripts/build.mjs`: builds a self-contained Worker and migration metadata.
- `tests/`: pairing invariants, lifecycle, persistence, concurrent requests and privacy boundary.

Build output follows the Sites Worker ES-module contract at `dist/server/index.js`. The manifest declares the `DB` binding. Google Fonts is optional; local font fallbacks are available. The player displays the song title as **Christmas 2026** and serves the original user-provided LinkBridge recording from `/music/LinkBridge.mp3`, bundled inside the Worker. It attempts autoplay at 35% volume, falls back to the first page interaction, and supports play/pause, volume, seeking and looping. Closing stops and unloads audio; reopening starts from the beginning. Manual pause disables interaction-triggered playback. Playback makes no external media requests, so the local app works without internet. Browsers may still require a click before sound starts. Pairing stays independent of music playback. See `public/music/CREDITS.txt` for recording notes.

## Names and party effects

Names retain their entered spelling after general whitespace and full-width normalization. Different names are not merged through person-specific aliases.

Party mode adds warm string lights, falling snow, animated spin prompts and a countdown, a random next-participant button, three gift wrapping colours, a tappable gift reveal, and confetti. These interactions never modify the persisted pairings. Reduced-motion preferences disable decorative animation.

The editor’s CSS Modules are bundled with the existing esbuild pipeline; no Tailwind setup is required. Legacy plain text wishlists remain supported. Formatted HTML is loaded through the editor’s allowlist sanitizer before display; names and wishlist text are still validated server-side. The editor is outside the registration form so confirming a link does not submit a guest.
