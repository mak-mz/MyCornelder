# Architecture decisions

Short records of the non-obvious choices made while building MyCornelder.
Add a new entry rather than rewriting an old one when a decision changes.

## ADR-001 — Managed PostgreSQL on Supabase

**Context.** The development machine has no Docker or local PostgreSQL. The
organisation already runs its other CdM projects on Supabase.

**Decision.** Use a dedicated Supabase project as the PostgreSQL instance for all
environments. Prisma talks to it through the Supavisor pooler (`DATABASE_URL`,
transaction mode) at runtime and the direct connection (`DIRECT_URL`) for
migrations. Supabase Auth and RLS are **not** used: authorisation lives in the
application (see ADR-003) so the data model stays portable to any PostgreSQL.

**Consequences.** No local database to run; a per-developer Supabase branch or
schema is recommended for isolated development. Supabase Storage is the natural
candidate for the private document bucket in Phase 2.

## ADR-002 — Next.js 16 with Cache Components disabled

**Context.** `create-next-app` enables Cache Components (static shell +
Suspense streaming) by default.

**Decision.** `cacheComponents: false`. Every intranet page depends on the
session and the user's permissions, so a static shell adds Suspense boundaries
and `use cache: private` plumbing everywhere for little benefit. Pages render
dynamically on demand.

**Consequences.** Simpler mental model; revisit for genuinely public pages.
Note Next.js 16 renames Middleware to **Proxy** (`src/proxy.ts`).

## ADR-003 — Authorisation in a pure policy layer, loaded from the DB per request

**Decision.** `src/modules/authorization/policy.ts` is framework-free and fully
unit-tested. Roles and permissions are stored in the database (seeded from
`permissions.ts`, which stays the single source of truth for keys). The session
JWT carries **only** the user id; `getCurrentUser()` re-reads roles and
permissions on every request (memoised per request with React `cache`).

**Consequences.** Permission changes apply immediately without re-login; one
extra indexed query per request; admins can later edit role→permission mappings
in the UI without a deploy.

## ADR-004 — Auth.js v5 credentials provider with Argon2id, SSO-ready

**Decision.** Credentials provider now; Microsoft Entra ID can be added as a
second provider in `src/lib/auth/index.ts` without touching the DAL. Passwords
are hashed with Argon2id (OWASP parameters). Login is rate-limited per IP+e-mail
and accounts lock for 15 minutes after 5 failures. Every outcome is audited.

**Consequences.** The in-memory rate limiter is single-instance; swap the store
for Redis behind the same interface before horizontal scaling.

## ADR-005 — Portuguese first, cookie-based locale, no URL prefix

**Decision.** `next-intl` without routing; locale comes from a cookie and
defaults to `pt`. All UI strings live in `messages/*.json`.

**Consequences.** Clean URLs; English can be enabled per user later via a
profile setting that writes the cookie. (Implemented in Phase 2 on the profile page.)

## ADR-006 — Markdown article bodies, sanitised on output

**Context.** The brief asks for rich content with embedded media and
attachments; a WYSIWYG editor is a large dependency with its own XSS surface.

**Decision.** Articles are authored in Markdown (GFM) in a plain textarea and
rendered with `marked` → `sanitize-html` using an allow-list of tags and
attributes (`src/lib/markdown.ts`). Images only via `https:` URLs; links get
`rel="noopener noreferrer"`. `h1` is not allowed so page structure stays intact.

**Consequences.** Stored content can never execute script. A richer editor can
be layered on later as long as it emits Markdown.

## ADR-007 — Shared audience rules, lazy scheduled publishing

**Decision.** News, events, documents and service links share one audience
model (`ALL` / `DEPARTMENT` / `LOCATION` / `ROLE`, no rows = everyone) and one
Prisma `where` builder (`audienceWhere`). Relations without a location column
opt out with `withLocation: false`. Scheduled articles are promoted to
`PUBLISHED` lazily by `publishDueArticles()` whenever the news list or dashboard
is read, so Phase 2 needs no scheduler.

**Consequences.** One tested function governs every visibility decision;
search results can never leak targeted content. Phase 4 may add a cron for
exact-minute publishing and notifications.

## ADR-008 — Document files behind an authorising route

**Decision.** Uploads go through a Server Action (body limit raised to 52 MB)
into the private `documents` bucket with the key
`<documentId>/v<n>/<safe file name>` and a SHA-256 checksum. Downloads are
only reachable via `GET /documents/:slug/download?v=N`, which applies the
access rules, writes `DocumentAccessLog` for sensitive documents, then 302s to
a 60-second signed URL. MIME types are allow-listed; file names are sanitised.

**Consequences.** No public URLs exist for protected files; access is auditable
per user and version. Virus scanning and preview rendering are left for later.

## ADR-009 — Playwright signs in once per run

**Decision.** A `setup` project authenticates the seed administrator and stores
the session; feature specs reuse it via `storageState`. The wrong-password test
uses a non-existent account so it never trips the real lockout counter.

**Consequences.** Fewer logins per run (no interference with the login
rate-limiter/lockout) and faster suites.

## ADR-011 — Anonymous feedback is anonymous by construction

**Decision.** When a submission is anonymous (and the `feedback.allowAnonymous`
setting permits it), `authorId` is never written, the audit entry has
`actorId = null`, and no notification is ever addressed to the submitter. The
submitter receives a reference (`FB-YYYY-NNNNN`) as their only handle.
Reviewer queries map the author to `null` for anonymous rows before returning,
and the reply option is replaced by internal notes only.

**Consequences.** Nothing in the database can de-anonymise a submission, so no
UI bug can leak it. The trade-off: anonymous submitters cannot see replies;
the confirmation message tells them so. References are allocated with a
retry-on-unique-violation loop because concurrent submissions can compute the
same number.

## ADR-012 — In-app notifications: targeted, not noisy

**Decision.** Notifications are rows created by domain services through one
helper (`notifyUsers` / `notifyAudience`), which de-duplicates recipients,
skips the actor, and honours per-type opt-outs in `NotificationPreference`.
Triggers: urgent/important or mandatory-read news on publish; mandatory
documents on upload/new version; events on publish (audience) and RSVP
(organiser); feedback submission (reviewers) and status/reply changes
(named submitter); recognition (moderators, recipient, author). Routine news is
not pushed. The unread badge is a server component rendered per request.

**Consequences.** Email delivery can be added later as a second channel inside
the same helper using the existing `email` preference flag.

## ADR-010 — Brand tokens from the CdM Look & Feel guide

**Context.** The official guide defines five colours (blue `#2E2E6F`, black
`#1F140F`, grey `#A1A1AC`, orange `#FF9012`, white) and the Dax typeface with
Fira Sans as web fallback.

**Decision.** The semantic tokens keep their names (`--primary`, `--accent`,
`--gold`, `--sidebar`, …) and are remapped: blue is primary and the sidebar
surface, orange is the single accent/highlight colour, text is the brand black.
Because orange on white is ~2.2:1, **links are blue** and orange is reserved for
buttons, badges and icons, with dark text on orange surfaces. Muted text uses a
darker derivative of the brand grey (`#62626E`) so it passes AA; the official
grey is used only for borders and icons. Headings render in brand blue.

**Consequences.** The whole UI re-themes from one file; the component code did
not change apart from link classes. Dax is self-hosted through
`next/font/local` from `public/fonts/dax/` (CdM-licensed TTF/OTF; convert to
WOFF2 when tooling is available), with Fira Sans as fallback. The official
logo PNGs (`public/brand/logo.png`, `logo-white.png`) are embedded with
`next/image`; the traced white SVG was deliberately not used, as the guide
warns it does not match the original.

## ADR-013 — Nonce-based Content-Security-Policy set in the proxy

**Context.** A static policy cannot allow Next.js's inline bootstrap scripts
without `'unsafe-inline'`, which defeats the point of a script policy.

**Decision.** `src/proxy.ts` generates a nonce per request and sets the policy
from `src/lib/security/csp.ts` on both the request (so Next.js stamps the nonce
on its own scripts) and the response. Scripts need the nonce, with
`'strict-dynamic'` so they can load their chunks. Styles keep `'unsafe-inline'`
because React `style` attributes are inline styles and cannot execute code.
Development adds only `'unsafe-eval'` and WebSocket connections for Fast
Refresh. The static headers stay in `next.config.ts`.

**Consequences.** Every page is rendered per request, which the app already
does (ADR-002). Third-party scripts or embeds need an explicit policy change.

## ADR-014 — Temporary passwords, forced change and session revocation

**Context.** Administrators create accounts, and there is no e-mail delivery
yet for invitation links.

**Decision.** Creating a user or resetting a password generates a 14-character
temporary password from a secure random source, shown once to the
administrator, and sets `mustChangePassword`. The app layout sends such users
to `/change-password` until they choose a password that passes the policy.
Changing or resetting a password sets `passwordChangedAt`. The Data Access
Layer rejects any session whose JWT was issued before that moment, with a two-
second allowance for clock rounding, so old sessions end on their next request.

**Consequences.** No session store is needed for revocation. The proxy only
checks that a cookie exists, so the login page, not the proxy, decides whether a
visitor is really signed in. Invitation e-mails can replace the on-screen
password later without changing the lifecycle.

## ADR-015 — Module behaviour switches in a typed settings table

**Context.** Some behaviour is a business choice that administrators should be
able to change without a deployment: anonymous feedback, recognition
moderation, birthdays on the dashboard.

**Decision.** `src/modules/settings/defaults.ts` declares each switch with its
default, usually on (the CdM Cards switches start off until the roll-out);
`src/modules/settings/service.ts` reads and saves them. Values live in the `Setting` table and are read per request.
Saving writes an audit entry. Modules read their switch through the service,
never the table directly.

**Consequences.** A new switch needs a code change to declare it, which keeps
the list reviewed and typed. Turning a switch off never deletes existing data;
for example, earlier anonymous feedback stays anonymous.

## ADR-016 — Profile photos stored in PostgreSQL

**Context.** Employees and administrators upload profile photos, shown on
directory cards, profiles and the dashboard's birthday list. The Supabase
Storage keys are optional and were not configured.

**Decision.** Uploads are checked (JPEG, PNG or WebP, up to 4 MB), decoded with
`sharp`, stripped of metadata and stored as a 400 × 400 WebP of roughly 20 KB in
the `ProfilePhoto` table. `EmployeeProfile.photoKey` holds the photo version, and
`/api/photos/{userId}?v={version}` serves it to signed-in users with a long
private cache. Employees change their own photo; holders of `employees:manage`
change anyone's.

**Consequences.** Photos work wherever the database works, including Vercel,
with no extra configuration. A few thousand photos add tens of megabytes to the
database, which is acceptable. They can move to Storage later behind the same URL.

## ADR-017 — Excel import of employees with preview

**Context.** HR needs to load and maintain the whole workforce from a
spreadsheet, while still editing individuals in the app.

**Decision.** `/admin/users/import` accepts an `.xlsx` file built from a
downloadable template that lists valid departments, locations and roles. The
e-mail identifies each person: unknown e-mails create accounts with temporary
passwords, known e-mails update the profile, and blank cells keep current
values. A preview shows every row's outcome without writing. Rows with errors
are skipped; the rest apply. Roles from the file apply only to new accounts and
need `admin:roles`. Parsing and matching are pure functions with unit tests.

**Consequences.** Temporary passwords are returned once and offered as a CSV
built in the browser; the server never stores them in plain text. Roles of
existing people change only in the individual edit screen, which keeps the
self-lockout and privilege rules in one place.

## ADR-018 — Vercel hosting next to Supabase

**Context.** The app must run on Vercel and use Supabase.

**Decision.** `vercel.json` pins functions to `dub1`, next to the Supabase
project in `eu-west-1`. The `vercel-build` script applies migrations before
building. Each serverless instance keeps a small connection pool (3) behind the
Supabase transaction pooler. The Docker `standalone` output is only produced
outside Vercel.

**Consequences.** Request bodies are limited to 4.5 MB on Vercel, so large
document uploads need a direct-to-Storage upload in a later change. Migrations
run on every deploy, so a failing migration stops the deploy instead of
breaking the live site.

## ADR-019 — WebP images and WebM videos, stored in the database

**Context.** All images and videos should be WebP or WebM. Uploads also feed
the sign-in carousel, which anonymous visitors see.

**Decision.** `MediaAsset` keeps the bytes (`data`), a `kind` and an
`isPublic` flag. The server converts every image to WebP with `sharp`, sized to
the purpose (news, recognition, login slide, campaign). Video must arrive as
WebM; the browser converts other formats by replaying the clip into
`MediaRecorder`, at a bitrate that keeps it under 4 MB. `/api/media/{id}` serves
public assets without a session and the rest only to signed-in people, with
byte ranges for Safari.

**Consequences.** No transcoding service or Storage keys are needed. Long
videos are refused; they belong on a video platform, linked from the content.
Safari users without WebM recording must upload WebM directly.

## ADR-020 — Campaign pop-ups and birthday celebration frequency

**Context.** Communication wants pop-up campaigns like the public CdM website,
and an animated birthday greeting whose frequency administrators control.

**Decision.** Campaigns have a start, optional end and a frequency (once per
person, once a day, once per session). Seen campaigns are remembered in the
browser, keyed by the campaign's version, so an edited campaign shows again.
The birthday card shows all day; its confetti plays up to N times per visit,
session, day or week, also counted in the browser.

**Consequences.** No per-person tracking table is needed. A person on a new
browser may see a campaign again, which is acceptable for announcements.

## ADR-021 — Dates typed in forms are Maputo time

**Context.** Vercel servers run in UTC. Parsing a `datetime-local` value with
the server's zone put event and news times two hours off.

**Decision.** `src/lib/maputo-time.ts` reads and writes form date-times as
Africa/Maputo wall time (UTC+2 all year). Events, news scheduling and campaigns
use it; "today" for birthdays is also the Maputo date.

**Consequences.** Times are correct wherever the server runs. If the company
ever needs other time zones, these helpers are the single place to change.

## ADR-022 — Automatic, editable English translation of content

**Context.** Switching the interface to English must also switch the content
people write (news, events, services, documents, campaigns, posts) and the
lists administrators maintain (categories, folders).

**Decision.** `ContentTranslation` keeps one English version per record as
JSON, with a fingerprint of the Portuguese it came from and an `isEdited` flag.
After each save, `translateAfterSave` asks Claude Opus 5.5 (low effort,
structured JSON output, server-side refusal fallback) to translate all of the
record's fields at once, after the response is sent. Read queries overlay the
English when the reader's language is English and fall back to Portuguese.
Editors correct the English in a "Versão em inglês" panel; an edited version is
never overwritten, and is flagged when the Portuguese later changes. Search
also matches the English text. Department and place names stay as written.

**Consequences.** Needs `ANTHROPIC_API_KEY`; without it everything works and
content stays Portuguese until typed. Each save costs one small API call.
Existing content is translated in batches from Definições. Private user text
(feedback) and notifications are not translated.

## ADR-023 — CdM Play: an append-only XP ledger behind app permissions

**Context.** The CdM Play brief assumes Supabase Row Level Security and
supabase-js. This intranet never talks to Supabase from the browser: every query
runs on the server through Prisma, under the authorisation layer of ADR-003.

**Decision.** CdM Play lives in `src/modules/play` and `/play`. Security comes
from four new permission keys (`play:view`, `play:participate`, `play:validate`,
`play:manage`), checked with `requirePermission` in every page and action and
again inside every service function. XP is written only by `recordXp`
(`ledger.ts`) into `gamification_points`, an append-only ledger: a database
trigger refuses updates to amounts, recipients, sources, reasons and dates, and a
unique `participationId` makes a second award for the same participation
impossible. Corrections are new `ADJUSTMENT` rows with the author and the
reason. `gamification_profiles.totalXp` is a cache recomputed from the ledger in
the same transaction, under a row lock. Quizzes are scored on the server; the
answer key never leaves it. Nobody can validate their own participation or
change their own XP. Time-based notices (new challenge, deadline in 48 hours)
are sent lazily when CdM Play is opened, claimed with a conditional update so
each goes out once. Audit entries go to the shared `AuditLog`.

**Consequences.** No RLS policies are added: the application role is the only
database client. RLS could be added later as defence in depth without changing
the code. There is no cron job; if nobody opens CdM Play, a reminder is sent on
the next visit.

## ADR-024 — Google Translate as the translation engine

**Context.** ADR-022's translation pipeline never ran in production: it needs
an Anthropic key, and none is configured. The company asked for Google
Translate, and for every piece of content published in Portuguese to be
covered, including CdM Pulse.

**Decision.** `translator.ts` picks the engine: Google Cloud Translation
(Basic, v2) when `GOOGLE_TRANSLATE_API_KEY` is set, otherwise Claude when
`ANTHROPIC_API_KEY` is set. Everything else in ADR-022 (stored versions,
fingerprints, the editing panel, the backlog batch) is unchanged. Google gets
HTML (`markup.ts`): links, e-mails, code, Pulse mention tokens, hashtags,
Markdown line markers and the company's proper nouns are wrapped in
`<span translate="no">`, bold becomes `<b>`, line breaks `<br>`, and the
answer is turned back into Markdown. Long text is sent in pieces under
5,000 characters. The key travels in the `X-Goog-Api-Key` header, never in
the URL.

Newly covered: Pulse posts, comments and communities, ideas (title,
description and the reviewers' answer), congratulations, recognition
categories, on-call notes and the canteen menu (one field per dish). People
see their own posts, comments and ideas in their own words, and the screens
where content is edited (community settings, idea review, HR category list,
menu dishes editor) keep the Portuguese.

**Consequences.** Published text is sent to Google for translation. Google
bills per character (the Basic edition has a monthly free allowance). Feedback
stays untranslated, as before.

## ADR-025 — Free Google Translate as the default engine

**Context.** The company has no Google Cloud or Anthropic key and wants
translation at no cost.

**Decision.** When neither `GOOGLE_TRANSLATE_API_KEY` nor `ANTHROPIC_API_KEY`
is set, `google-free-translator.ts` uses the free endpoint behind the Google
Translate web page (`translate.googleapis.com/translate_a/single?client=gtx`).
It takes plain text only, so `splitProtected` (in `markup.ts`) cuts each field
at links, e-mails, code, mention tokens, hashtags, Markdown markers, bold
markers and line breaks. Only the text in between is sent (several lines per
request, by POST, with a short pause between requests), and the protected
parts are put back as they were. `TRANSLATION_ENGINE=off` turns it off; unit
tests and the e2e server always run with it off.

**Consequences.** No account, key or cost. The endpoint is unofficial: Google
gives no guarantee and may limit or block it at any time; when it fails, the
content stays in Portuguese and can still be translated by hand in the
"Versão em inglês" panel. Each text is translated once and stored, so requests
happen only when content is published or edited (and in the backlog batch).
Setting either key later switches to that engine with no other change.
