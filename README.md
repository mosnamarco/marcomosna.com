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
fields. The browser sends a Turnstile proof; the server chooses the configured
admin address. Configure the existing `TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY`
for the admin hostname before using login. The server requires a fresh, single-use
proof with the `admin-login` action before consuming the account-wide email allowance;
inquiry proofs, invalid proofs, and verification failures do not consume it.
The login button remains disabled until verification succeeds and resets after each
request. Missing configuration fails closed. Turnstile raises the cost of quota
exhaustion; an attacker able to obtain valid proofs can still consume the shared quota.
New links are single-use, stored hashed, and expire in 15 minutes.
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

## Project inquiry confirmations

The “What can I help you build?” form sends a thank-you email to the submitted
address through Resend, quoting the selected project type, email, and project
details. A separate notification goes to the owner inbox as described
below. The form does not create accounts, store inquiry text in the application
database, or use AI. Inputs are trimmed, control characters removed, line endings
normalized, and HTML escaped. Custom and disposable email
domains are accepted; no domain allowlist or disposable-email blocklist is used.

### Owner notification

Set the server-only `NOTIFICATION_RECIPIENT` variable to the owner inbox address.
There is no hard-coded fallback. If it is missing, empty, or whitespace-only,
the inquiry endpoint returns HTTP 503 and neither the visitor confirmation nor
the owner notification is sent. Existing deployments must configure this variable
before accepting inquiries. Admin login email delivery is unchanged.

Each accepted inquiry sends a separate email to that owner inbox. Reply-To
is the visitor's submitted email address, so replying addresses the visitor.
The visitor confirmation does not CC or BCC the owner.

The subject is `Inquiry - <selected project type> - <YYYY-MM-DD>`. The date is
calculated when the notification is generated, using `Asia/Manila`, not the
visitor's browser timezone. The project type is the selected form option:

- A website from scratch
- An internal tool for my business
- A prototype ready for real users

The body contains only **Project type:** with the selected option and
**Project details:** with the visitor's full validated message. It does not
include the form question, a greeting, the visitor's email address, or the
visitor confirmation's ignore-if-unsolicited notice. Both plain-text and HTML
versions are sent; HTML escapes submitted content and preserves line breaks.
The owner notification does not use the editable visitor template or its
attachments. Admin email-template edits affect only the visitor confirmation.

Example with fictional visitor details:

```text
To: <owner email address>
Reply-To: <visitor email address>
Subject: Inquiry - A website from scratch - 2026-12-08

Project type: A website from scratch

Project details:
I need a website for my consulting business with services, an about page,
and a contact form. Ideally, I'd like it ready by the end of January.
```

The subject and body are generated by `ownerInquiryEmail` in
[src/lib/inquiry.ts](src/lib/inquiry.ts). Recipient and Reply-To headers are set
in [src/lib/inquiry-delivery.ts](src/lib/inquiry-delivery.ts).

### Editing the confirmation email

In `/admin`, open **Inquiry confirmation email → Edit inquiry email**. Edit the
subject, then click the rendered message in **Visual editor** to type directly.
Select text and use bold, italic, underline, headings, lists, links, undo, or redo.
**Custom HTML** exposes the same message as editable HTML; switching modes keeps
the content synchronized. Pasted and saved content is sanitized: headings, links,
lists, tables, images, and supported inline styles are retained. Scripts, forms,
embeds, stylesheet blocks, and unsupported styles are removed. Uploaded images
and the automatic inquiry details remain read-only within the message canvas;
manage images using the controls below it.
The submitted inquiry and ignore-if-unsolicited notice are always appended;
plain-text emails retain link destinations and image descriptions. Admin login
emails are not affected.

Add inline images below the message or downloadable image attachments: up to five
uploaded images, 5 MB each and 10 MB combined. Images in custom HTML may use HTTPS
URLs; remotely hosted images are not counted as uploaded attachments. Images stay
local until **Save email changes**. Saved images are publicly accessible and, like
other site media, abandoned or replaced uploads are retained for manual cleanup.
Save failures retain the current draft; stale revisions require reloading, so copy
any unsaved message before doing so. Successful saves apply to future inquiries.

The dedicated Prisma `EmailTemplate` model maps to `emailtemplate`, keyed by
`inquiry-confirmation`. It stores the subject, HTML, attachment and inline-image
metadata, UUID revision, and creation/update timestamps. Atomic revision checks
prevent one editor overwriting a newer save. Image bytes stay in `MEDIA_BUCKET`;
no new binding is needed. Apply the additive `20261205000000_email_template`
migration before saving templates (`npm run db:migrate` for a configured
development database), and regenerate the Prisma client when updating a checkout.
Existing deployments must apply this migration to their database before enabling
template saves; the migration creates a table and does not modify other data.

For compatibility, existing R2 templates at `settings/inquiry-email.json` remain
readable when no database template exists, including while the table migration
is pending. The first successful save imports the current template into the
database; no new template JSON is written to R2. Without a saved template, the
original confirmation is used. Database outages, storage errors, or missing
attachments fail delivery rather than silently sending an incomplete custom email.
Inline images require a publicly reachable site origin to display in a recipient’s
inbox; local development image URLs cannot be viewed remotely.

During cutover, stop editing through the old deployment and close its admin tabs
before the first database-backed save. Concurrent editing across old R2-writing
and new database-writing versions is not supported; revision protection applies
to editors using the same database store.

### Setup (configure these yourself; never share secret values)

- Reuse `RESEND_API_KEY` and `RESEND_FROM_EMAIL` from login-email configuration.
  Set server-only `NOTIFICATION_RECIPIENT` to the owner notification address.
  The sender must be verified in Resend; use a production-capable sending domain.
- Add `TURNSTILE_SITE_KEY` (public site key) and `TURNSTILE_SECRET_KEY` (server-only
  secret). Only the site key is returned by `GET /api/inquiry`.
- In Cloudflare Turnstile, select **Non-interactive** widget mode and restrict its
  hostnames to the deployed site. Non-interactive mode is a dashboard setting,
  not the invisible widget mode or a client-side option.
- Keep `BETTER_AUTH_URL` set to the exact site origin, including the port locally.
  The inquiry endpoint checks that origin plus Turnstile hostname, action
  `contact-inquiry`, success and token age. For local testing use a separate widget
  allowing localhost with matching keys; generic dummy verification responses do
  not bypass hostname/action checks. Never enable `AUTH_ENV=development` in production.
- Apply `20261204010000_inquiry_rate_limit` to the same database used by Hyperdrive
  and regenerate Prisma Client. No migration is applied automatically. Keep
  Hyperdrive query caching disabled, as required by authentication.

Set local values in your ignored runtime environment file and production values
in Worker variables/secrets. No new packages are required. If configuration,
verification, database limits, or email delivery fails, the endpoint fails closed
and does not claim success. The user can still use the direct email link.

### Abuse limits and delivery behavior

Counters live in a separate `inquiryratelimit` table, with atomic PostgreSQL
upserts inside transactions. They are shared across Worker instances and are not
affected by authentication counter cleanup. Fixed windows begin with the first
accepted attempt in each window.

| Scope                             | Limit                               |
| --------------------------------- | ----------------------------------- |
| Attempts per IP, before Turnstile | 10 / 10 minutes; 50 / day           |
| Attempts across the site          | 100 / minute; 2,000 / day           |
| Sends per IP                      | 3 / 10 minutes; 10 / day            |
| Sends per recipient               | 1 / 10 minutes; 3 / day             |
| Sends across the site             | 50 / hour; 200 / day                |
| Turnstile token reuse             | At most one send claim / 10 minutes |

Production trusts only Cloudflare's injected client IP, not forwarded-IP headers;
local development shares a single loopback bucket. Recipient/IP/token keys are
HMAC-hashed with the Turnstile secret. Rotating that secret resets those identities.
Records older than 24 hours are removed on subsequent rate-limit checks; there is
no scheduled cleanup. No raw inquiry content is written to the rate-limit table.

Send quota is consumed before contacting Resend, including failed/ambiguous sends,
and each email receives a distinct token-derived idempotency key. Success requires
Resend to accept both emails. Partial failures report an error and retain form
details, although one email may already have been accepted. A new submission uses
a new token and can send another pair; no automatic delivery retry is performed.
A `429` response includes
`Retry-After`. The client renews Turnstile after each submission and retains fields
on failure. Provider acceptance does not guarantee inbox delivery. No live test
emails are sent by the automated tests; Turnstile and Resend are mocked there.

## Admin content manager

Settings use Hero, Projects, and Email tabs. Drafts remain intact when switching
tabs; each tab saves only its own settings. Arrow keys, Home, and End move between
tabs; Enter or Space opens the focused tab. A dot marks unsaved changes.

The admin page edits the homepage portrait (image upload, description, and caption)
and selected projects, including their previews, links, technology icons, and order.
Images are uploaded to R2; external image URLs are not supported. Project website
links still accept HTTPS URLs. Removing a project requires confirmation, and content
changes take effect together when **Save changes** succeeds. Image selections stay
in the browser with local previews; nothing uploads until **Save changes** is clicked.
Each image and icon picker also accepts clipboard images: click or tab to the dashed
paste area and press **⌘V / Ctrl+V**. Only **Choose image** opens the file picker.
Pasted images follow the same format and size limits.
Leaving with unsaved edits prompts for confirmation, including internal navigation.
Internal navigation is blocked while a save is in progress.
Save validates the form, uploads selected files, then saves the content. Failed saves
retain edits for retry and reuse files already uploaded during that attempt. Uploaded
files are publicly accessible even if the subsequent content save fails.
On desktop, forms sit beside a sticky preview that follows the field being edited.
On smaller screens, the preview follows the forms. Frosted groups use an 8px spacing
scale and the homepage's typography.

Apply the additive `20261203010000_site_content` migration before using the manager,
then regenerate the Prisma client. It adds `sitesettings` and `project` without
changing authentication tables. Before the first save, the editor and homepage use
the existing portfolio content from [src/data/default-content.ts](src/data/default-content.ts).
The first save persists that content; saving an empty project list intentionally
removes all project cards. The homepage retains its original content if the content
tables have not been migrated yet; the admin page reports the missing setup.

Each save checks the current verified admin session and request origin, validates
the content, and writes it in one transaction. A revision check rejects stale edits
from another tab. Reloading after a conflict discards the local unsaved edits, so
copy anything you need before reloading. Technology lists are validated JSON arrays
on each project; there is no separate shared technology catalog.

### R2 image storage setup

1. In the Cloudflare account used for deployment, create a **private** R2 bucket
   named `marcomosna`.
2. [wrangler.jsonc](wrangler.jsonc) already binds that bucket as `MEDIA_BUCKET`.
   If using an existing bucket, change only its `bucket_name` to match. This is
   non-secret configuration, not an environment variable.
3. Deploy the Worker with the binding. Keep the bucket's public access disabled.
   The application serves images at `/media/<generated-filename>`.

No new environment variables, S3 access keys, API secrets, custom image domain, or
R2 CORS policy are required. Keep existing authentication and database configuration
unchanged. Local development uses Cloudflare's local R2 simulation; local uploads
are separate from production uploads. Do not enable a remote binding unless you
intend development uploads to write to a real bucket.

The upload endpoint requires a freshly checked, verified admin session and a
same-origin request. It accepts PNG, JPEG, WebP and GIF files up to 5 MB, checks file
signatures and container completeness, and rejects SVG and HTML. The editor also
decodes each new image before uploading it; undecodable files keep the save from
publishing. Server checks are structural, not a full pixel decoder. Failed project
previews show a placeholder, and failed technology icons show their names.
Generated filenames are immutable; responses
use a one-year cache lifetime. The existing database columns store site-relative
image paths, so this integration needs no additional database migration.

Existing external image references are omitted when content is loaded; upload
replacement images before saving. Technology names remain visible without icons.
Older, replaced, or abandoned uploads are retained to avoid deleting images still
used elsewhere. Removing an image from a form does not delete the R2 object; storage
cleanup is manual. Do not apply a blanket bucket expiration rule to published images.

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
