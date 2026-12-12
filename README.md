# Ask A Stranger

An anonymous, text-only question-and-answer space. People can ask, answer, or simply browse. Asking is never required before answering.

## Product rules

- Questions and answers are text only.
- No public profiles, names, locations, follows, likes, direct messages or contact paths.
- A participant may publish questions and answer other people's questions independently.
- Participants cannot answer their own questions.
- One answer per participant per question.
- A skipped question is hidden from that participant for seven days.
- Only the question owner can read its answers. Answer authors are never identified.
- No ads, subscriptions, payments or monetization.

## Stack

Cloudflare Workers + Static Assets and Cloudflare D1. No Supabase, Firebase, external database, media storage or analytics dependency.

## Local development

1. Install Node.js and Wrangler: `npm install --save-dev wrangler`.
2. Create the D1 database: `npx wrangler d1 create ask-a-stranger`.
3. Put the returned database ID into `wrangler.toml`.
4. Apply the schema: `npx wrangler d1 migrations apply ask-a-stranger --local`.
5. Set a local session secret: `npx wrangler secret put SESSION_SECRET` (use a long random value).
6. Run: `npx wrangler dev`.

For production, apply migrations with `npx wrangler d1 migrations apply ask-a-stranger --remote`, set a unique production `SESSION_SECRET`, then deploy with `npx wrangler deploy`.

## Production database migrations

Apply migrations in order to the production D1 database using Cloudflare Dashboard → D1 → ask-a-stranger → Console, or Wrangler. Migration `0002_age_verification.sql` adds server-enforced adult confirmation.

## Environment secrets

- `SESSION_SECRET` (required): random secret used to sign anonymous browser-session cookies. Never commit it.
- `TURNSTILE_SECRET` (optional until Turnstile is configured): server-side Cloudflare Turnstile secret.

If Turnstile is enabled, add a visible widget and submit its token with protected write requests before setting `TURNSTILE_SECRET`. Do not set the secret until the client-side challenge is implemented.

## Privacy and session model

The initial version uses a random, signed, HttpOnly, Secure, SameSite=Lax browser cookie. It is device/browser-specific and has no recovery mechanism yet. Clearing site data or changing devices can make previously created questions inaccessible. The app does not display participant IDs, IP addresses or locations. Cloudflare necessarily processes connection metadata to deliver the service; configure retention and account access conservatively.

## Before public launch

- Configure D1 and the production secret.
- Add Turnstile client-side challenge and enforce server-side verification on publishing/answering.
- Add moderation review tooling for reports, content removal and participant suspension.
- Add account/session recovery or clearly retain the device-only limitation.
- Complete operator identity/contact details in the privacy policy and terms, and obtain jurisdiction-specific legal review before public launch.
- Add automated API and accessibility tests.
- Review privacy notice, retention policy and age/safety requirements for intended launch markets.

## Project layout

- `public/`: responsive text-only interface.
- `src/worker.js`: Worker API, anonymous session handling and scheduled cleanup.
- `migrations/`: D1 schema.
- `wrangler.toml`: Cloudflare deployment configuration.