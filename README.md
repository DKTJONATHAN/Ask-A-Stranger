# Ask A Stranger

An anonymous, text-only question-and-answer space. People can ask, answer, or simply browse. Asking is never required before answering.

## Product rules

- Questions and answers are text only.
- No public profiles, names, locations, follows, likes, direct messages or contact paths.
- A participant may publish questions and answer other people's questions independently.
- Participants cannot answer their own questions.
- One answer per participant per question.
- A skipped question is excluded permanently from that participant's discovery feed. Previous can reopen it in the current browsing session.
- Only the question owner can read its answers. Answer authors are never identified.
- No ads, subscriptions, payments or monetization.

## Stack

Cloudflare Workers + Static Assets and Cloudflare D1. No Supabase, Firebase, external database, media storage or analytics dependency.

## Cloudflare Pages deployment (Advanced Mode)

The repository includes `public/_worker.js`, a Pages Advanced Mode entry point that reuses the same API/session logic as `src/worker.js` and falls back to Pages static assets. The existing Workers deployment remains available until the Pages deployment is verified.

Create a new Pages project from this GitHub repository with:
- Production branch: `main`
- Build command: leave empty
- Build output directory: `public`

After the first Pages deployment, open the Pages project settings and configure **production** bindings:
- D1 database binding: variable name `DB`, database `ask-a-stranger` (the existing database; do not create a replacement).
- Secret: `SESSION_SECRET` (use the same existing production secret value as the Worker; never put it in GitHub).
- Add the same D1 binding and secret to preview deployments only if preview environments are intended to access production data. Prefer a separate preview database.

Before testing, ensure production D1 has both migrations applied in order, including `0002_age_verification.sql`. Do not run the age-verification ALTER statement twice.

Test the Pages `pages.dev` URL: load the homepage, confirm the age gate/session endpoint works, verify question discovery and publishing, and check that existing data remains visible through the same D1 database. Keep the original `workers.dev` deployment until all checks pass.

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
- Configure Cloudflare Turnstile with a public site key and server secret, then enforce verification on publishing/answering. Turnstile is not currently active.
- Add account/session recovery or clearly retain the device-only limitation.
- Complete operator identity/contact details in the privacy policy and terms, and obtain jurisdiction-specific legal review before public launch.
- Run repository quality checks (npm test) on every change. Add full API integration and accessibility tests before major expansion.
- Review privacy notice, retention policy and age/safety requirements for intended launch markets.

## Project layout

- `public/`: responsive text-only interface.
- `src/worker.js`: Worker API, anonymous session handling and scheduled cleanup.
- `migrations/`: D1 schema.
- `wrangler.toml`: Cloudflare deployment configuration.