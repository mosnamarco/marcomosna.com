# marcomosna.com

Source code for the [marcomosna.com](https://marcomosna.com) portfolio, built with TanStack Start.

## Versioning

This project uses `MAJOR.MINOR.PATCH` versioning:

- **MAJOR**: breaking changes or major revisions to the portfolio.
- **MINOR**: new features or sections that preserve existing functionality.
- **PATCH**: bug fixes and small content, styling, or documentation updates.

For example, `1.2.3` represents major version 1, minor version 2, and patch version 3. Incrementing a major or minor version resets the following numbers to zero.

# Getting Started

Use Node.js 22.13+ and npm 11.19+ to enforce the project's install-script policy.
To run this application:

```bash
npm install
npm run dev
```

Use `npm ci` for clean installs and CI. Dependency install scripts require explicit
approval in `package.json`; review `npm install-scripts ls` before approving a new
package/version. Keep `strict-allow-scripts` enabled and avoid blanket approvals.

Cloudflare SDK 5.2.0 uses FormData 6.0.3 through a scoped override to remove the
deprecated `node-domexception` polyfill. Recheck this override when Wrangler
updates its Cloudflare SDK dependency.

## Prisma 7

The project uses Prisma ORM 7 with the PostgreSQL driver adapter. Models live in
[`src/prisma/schema.prisma`](src/prisma/schema.prisma); the server client is
created with `createDb(env.HYPERDRIVE.connectionString)` from
[`src/prisma/db.ts`](src/prisma/db.ts) inside a request handler. Query it with
`db.user.findMany()` or `db.post.findMany()`, and always call `await db.$disconnect()`
in a `finally` block. Do not share clients or pools between Worker requests.

`npm install` generates the client. After schema changes, run `npm run db:generate`
and `npm run db:validate`. The generated client is ignored by version control.
The CLI reads `DATABASE_URL` through [`prisma.config.ts`](prisma.config.ts).
Client generation does not require a database connection.

A scoped override updates Prisma 7.10.1's Effect dependency to 3.22.1 to address
GHSA-7589-6fvf-x4pw. Recheck the override when updating Prisma.

The downgrade replaces local Prisma 8 tooling only; it does not migrate or reset
an existing database. Before applying Prisma 7 migrations to an existing database,
compare its schema and baseline its migration history. Prisma 8 migration history
is not a Prisma 7 migration history.

Better Auth uses the Prisma adapter and the same `User` model as posts. Prisma
also manages `Account`, `Session`, and `Verification`. All models use serial
integer IDs, and posts reference the shared user table.

Prisma model names remain PascalCase, with explicit `@@map` declarations for
the lowercase `user`, `post`, `account`, `session`, and `verification` tables.
The initial migration creates these tables, indexes, and foreign keys directly
with their final names. Subsequent migrations add `ratelimit` for persistent
per-IP authentication limits and `loginratelimit` for account-wide email limits.
Apply all migrations before using authentication.

Before running migrations or Prisma Studio, create a local `.dev.vars` file in
the project root and set `DATABASE_URL` to your development database connection
string. Both commands explicitly load this file; a shell variable alone does not
replace the file requirement. Keep it uncommitted and never use production
credentials for local migration development.

Use `npm run db:migrate` for all schema changes; `npm run auth:migrate` is an alias
for the same Prisma workflow. Do not run `npx auth migrate`. The CLI's direct
`DATABASE_URL` must target the same database and schema as the application's
Hyperdrive connection (including its local development override).

The initial migration creates no user accounts or login credentials. Once applied
to a database, keep it unchanged and add subsequent migrations for schema changes.

## Authentication configuration

Auth and Prisma use the `HYPERDRIVE` binding configured in
[`wrangler.jsonc`](wrangler.jsonc). `DATABASE_URL` is only used by the Prisma CLI.
For local development, set `CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE`
in your shell to your development PostgreSQL connection string before running
`npm run dev`; do not commit connection credentials.

Disable query caching on this Hyperdrive configuration before using auth:
cached session, user-count, or permission reads can be stale even after writes.
This is a Hyperdrive service setting, not a Worker response-cache setting.
Use `wrangler hyperdrive update <configuration-id> --caching-disabled` or the
Cloudflare dashboard. The local binding alone does not prove caching is disabled.

Set the Worker secret `BETTER_AUTH_SECRET` to a strong random value of at least
32 characters. Set server-only `BETTER_AUTH_URL` to the public
HTTPS URL in production; localhost URLs and URLs with embedded credentials are
rejected. Auth uses the runtime Worker binding `AUTH_ENV`, not `NODE_ENV`, which
can be baked into a production bundle even when Wrangler runs it locally.
Only `AUTH_ENV=development` permits HTTP localhost. Missing or other values keep
production validation enabled. Never set `AUTH_ENV=development` on a deployment.

For a local Wrangler session on port 8787, run:

```bash
npx wrangler dev --var AUTH_ENV:development --var BETTER_AUTH_URL:http://localhost:8787
```

For `npm run dev`, set the same local Worker variables with
`BETTER_AUTH_URL=http://localhost:5173`. With `AUTH_ENV=development`, an unset URL
defaults to that port. These settings do not supply the database connection or
auth secret; configure those locally as described above. Rebuild after changing
the auth code if Wrangler is serving an existing Vite build.

The configured compatibility date and `nodejs_compat` expose Worker secrets and
text variables through `process.env`; production does not read local environment
files. Configure secrets through Wrangler or the Cloudflare dashboard.

The admin request creates its own Prisma client and disconnects it in `finally`, including
failed and denied requests. Database connection acquisition times out after five seconds. Idle pool errors
are logged without connection details; query failures still propagate to callers.
The auth API handler exposes only login-link requests and verification.
Opening an emailed link displays a confirmation button; only a same-origin POST
consumes the token, so email scanners fetching the link do not use it up.
The admin page uses `Referrer-Policy: strict-origin` so native confirmation forms
preserve their origin while keeping the URL path and login token out of referrers.
Password signup, password login, and the old verification endpoints are disabled.

Set server-only `ALLOWED_EMAIL_LOGIN` to the admin's email. Missing or malformed
values deny access. Emails are trimmed and compared case-insensitively; aliases
are not treated as the same address. Better Auth hooks allow only this email to
create a user or session, reject registration if any Better Auth user exists,
and prevent email changes outside the allowlist. Keep the auth schema's unique
email constraint: concurrent registrations rely on it to prevent duplicates.
This restriction applies to the shared Prisma `User` model.

Signed-out visitors to `/admin` see “Send login link”, with no email or password
fields. The browser sends an empty JSON object; the server chooses the configured
admin address. New links are single-use, stored hashed, and expire in 15 minutes.
Confirming a valid link creates the first admin account if no users exist, or signs
in the existing allowed account. Account creation happens only after email ownership
is proven. Existing password hashes are not used for login; no schema migration is
required. Open each link in the browser you want to sign in to and confirm login.
Requesting a new link does not invalidate earlier unexpired links. Each browser
gets its own seven-day session; visiting admin does not extend that session.

Email requests share these account-wide limits across browsers and IP addresses:

- One request per minute.
- Five requests per hour.
- Ten requests per day.

Hourly and daily counters use fixed windows starting with their first accepted
request, rather than rolling lookbacks or calendar boundaries. The minute cooldown
still applies across window boundaries. A transaction updates all three counters
in the dedicated `loginratelimit` table; rejected requests roll back every counter and
do not extend the wait. Failed email delivery consumes the accepted allowance to
prevent repeated provider calls. HTTP 429 responses include `Retry-After` seconds,
and the page shows the local time when another request is allowed. The button
remains available for later requests without reloading.

Apply the `20261203000000_login_rate_limit` migration before deploying this version.
It copies existing account-wide counters into `loginratelimit`, isolating them from
Better Auth's short-window cleanup of `ratelimit`. Keep older app instances from
serving login requests during migration and deployment so their writes cannot be
lost after the copy. No configuration change is needed. Already-issued links
retain their original expiry; the 15-minute expiry applies to newly issued links.
For an unverified account, Better Auth removes previously unproven credentials.
Admin access requires the allowed email and verified status. Responses are private
and not cacheable.

Configure server-only `RESEND_API_KEY` and `RESEND_FROM_EMAIL` (an address on a
Resend-verified sending domain). Keep these in local Worker configuration or
Cloudflare secrets; never commit the API key. Email contains a plain-text
login link, and provider errors are not exposed to the client. Delivery is awaited;
a failure does not create an account. Successful provider acceptance does not
guarantee inbox delivery.

Only follow a login email you personally requested.
Resend's test sender can have recipient restrictions; use a verified domain for
deployment. No live email is sent by the automated tests.

Database-backed per-IP limits allow five login-link attempts per 60 seconds,
supplementing the account limits, with Cloudflare's
`cf-connecting-ip` header supplying the production client identity. Local tests
supply a synthetic IP. Login requests require the configured site's origin, and
the auth handler retains Better Auth's origin/CSRF checks. Per-IP throttling returns
`X-Retry-After`, which the page also supports. Production must remain behind
Cloudflare so this client-IP header is trusted.

Because sending a link is public, an attacker can still exhaust the account's
allowance. These limits bound email volume; they cannot prove who requested an
email. If this becomes a problem, add a bot challenge before sending links.

# Building For Production

To build this application for production:

```bash
npm run build
```

## Styling

This project uses [Tailwind CSS](https://tailwindcss.com/) for styling.

## Tests

Run the full test suite with `npm test`. Tests are grouped by feature under `tests/`, with
`tests/index.ts` as the entrypoint. Import new test files there to include them
in the suite. Auth tests use isolated SQLite databases and mocked email delivery.

## Linting & Formatting

This project uses [eslint](https://eslint.org/) and [prettier](https://prettier.io/) for linting and formatting. Eslint is configured using [tanstack/eslint-config](https://tanstack.com/config/latest/docs/eslint). The following scripts are available:

```bash
npm run lint
npm run format
npm run check
```

## Production hosting and deployment

Production targets **Cloudflare Workers**, using the Cloudflare Vite plugin and
Wrangler. The Worker serves the TanStack Start application, including server
rendering and API routes, alongside the built static assets. This repository is
configured for Workers deployment, not Cloudflare Pages.

The deployment configuration is [wrangler.jsonc](wrangler.jsonc). Its configured
service binding is `HYPERDRIVE`, which connects the Worker to PostgreSQL.

1. Authenticate with `npx wrangler login` using the project's installed Wrangler.
2. Configure the production authentication variables and secrets described above.
   Use `npx wrangler secret put <NAME>` for secrets and Worker text variables for
   non-secret settings. Keep the production auth URL HTTPS and never enable the
   development auth mode on a deployment.
3. Run `npm run deploy`. This builds the application before Wrangler deploys it.

Apply the required database migrations and disable Hyperdrive query caching before
using authentication. Deployment does not run migrations or configure secrets.

## Code map

- [src/routes/](src/routes/) contains file-based pages and the authentication API.
  [__root.tsx](src/routes/__root.tsx) owns the shared page shell and fallback metadata.
- [src/components/](src/components/) contains shared presentation components,
  including project cards, section dividers, and policy-page layout.
- [src/lib/](src/lib/) contains authentication rules and other testable application logic.
- [src/prisma/](src/prisma/) contains the database schema, migrations, and client factory.
- [src/styles.css](src/styles.css) contains shared styles and responsive layouts.
- [tests/](tests/) mirrors feature areas; register new tests in [tests/index.ts](tests/index.ts).

For framework details, see the [TanStack Start documentation](https://tanstack.com/start)
and [TanStack Router documentation](https://tanstack.com/router/latest/docs/framework/react/overview).
