# MyCornelder

Corporate intranet for **Cornelder de Moçambique, S.A.**

> _Tudo o que precisa, num só lugar._ — _A nossa equipa. O nosso espaço._

## Stack

| Layer      | Choice                                                                            |
| ---------- | --------------------------------------------------------------------------------- |
| Framework  | Next.js 16 (App Router, Server Actions, Proxy) + TypeScript                       |
| UI         | Tailwind CSS v4, in-house accessible component primitives, lucide icons           |
| Data       | PostgreSQL on Supabase, Prisma 7 (`@prisma/adapter-pg`)                           |
| Auth       | Auth.js v5 — credentials provider, Argon2id hashing, JWT sessions; Entra ID-ready |
| Validation | Zod at every boundary (env, forms, actions)                                       |
| i18n       | next-intl — `pt` default, `en` prepared                                           |
| Tests      | Vitest (+ Testing Library), Playwright                                            |
| Deploy     | Docker multi-stage image (Next standalone), `docker-compose.yml`                  |

Architecture notes live in [`docs/DECISIONS.md`](docs/DECISIONS.md).
Module guides: [`docs/CDM_PLAY.md`](docs/CDM_PLAY.md) (gamification),
[`docs/CDM_PULSE.md`](docs/CDM_PULSE.md) (the CdM Pulse social space) and
[`docs/CDM_CARDS.md`](docs/CDM_CARDS.md) (CdM Cards, digital business cards; build
history in [`docs/CDM_CARDS_PLAN.md`](docs/CDM_CARDS_PLAN.md)).

## Project layout

```
prisma/               schema, migrations, seed
messages/             UI strings (pt.json, en.json)
src/app/              routes — (auth) login, (app) authenticated shell, api/auth
src/components/ui     design-system primitives (button, input, card, badge, …)
src/components/layout sidebar, topbar, mobile nav, user menu, nav config
src/lib/              env, db, auth (config, provider, principal/DAL), audit, logger
src/modules/          domain logic — authorization (permissions, pure policy)
src/generated/prisma  Prisma client (generated, git-ignored)
e2e/                  Playwright journeys
```

Authorisation rule of thumb: **the UI hides, the server denies.** Every page and
action goes through `requireUser()` / `requirePermission()` in
`src/lib/auth/principal.ts`, which re-reads roles from the database per request.

## Local setup

Prerequisites: Node.js 22+, npm 10+, a Supabase project (PostgreSQL 15+).

```bash
cp .env.example .env
```

Fill in `.env`:

| Variable                                     | Purpose                                                                                                      |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `DATABASE_URL`                               | Pooled connection (Supavisor, port 6543, `?pgbouncer=true`) used by the app                                  |
| `DIRECT_URL`                                 | Direct connection (port 5432) used by migrations and the seed                                                |
| `AUTH_SECRET`                                | `openssl rand -base64 32`                                                                                    |
| `AUTH_URL`                                   | Public origin, e.g. `http://localhost:3000`                                                                  |
| `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD`   | First System Administrator created by the seed                                                               |
| `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` | Private object storage for documents (Project Settings → API). Optional: uploads stay disabled until set     |
| `ANTHROPIC_API_KEY`                          | Optional. Turns on automatic English translation of content; without it content stays Portuguese until typed |

Then:

```bash
npm install
```

```bash
npm run db:migrate -- --name init
```

```bash
npm run db:seed
```

```bash
npm run dev
```

Open <http://localhost:3000> and sign in with the seed administrator.

## Scripts

| Script                                                                       | What it does                                                      |
| ---------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| `npm run dev` / `build` / `start`                                            | Next.js lifecycle (`build` runs `prisma generate` first)          |
| `npm run typecheck`                                                          | `tsc --noEmit`                                                    |
| `npm run lint` / `format` / `format:check`                                   | ESLint / Prettier                                                 |
| `npm test` / `test:watch` / `test:coverage`                                  | Vitest unit tests (80 % line threshold)                           |
| `npm run test:e2e`                                                           | Playwright (needs `npx playwright install` once, and seeded data) |
| `npm run db:generate` / `db:migrate` / `db:deploy` / `db:seed` / `db:studio` | Prisma                                                            |
| `npm run check`                                                              | typecheck + lint + unit tests                                     |

## Seed data

The seed is idempotent. It creates all permissions and the six system roles
(Colaborador, Gestor de Departamento, Recursos Humanos, Comunicação, Gestor
Documental, Administrador de Sistema), two locations, nine departments, the
administrator from `SEED_ADMIN_*`, six sample employees covering every role
(with birthdays and hire dates for the celebrations widget), five document
folders, four published news articles (one with mandatory read confirmation),
eight service links across five categories, three upcoming events, two recognition
posts, and the news / service / feedback categories.

> **The seed resets role permissions.** Each run rewrites every system role's
> permission list from `prisma/seed.ts`. Changes made in **Administração →
> Funções e permissões** are lost when the seed is re-run. Run the seed only on
> a fresh database, or copy permission changes into the seed first.

## Document storage

Files live in the private Supabase Storage buckets `documents` (50 MB limit)
and `media` (10 MB, images). The app is the only principal: every download goes
through `GET /documents/:slug/download`, which checks the access rules
server-side, logs sensitive access, and redirects to a 60-second signed URL.
Storage keys are never rendered. Create the buckets once with:

```sql
insert into storage.buckets (id, name, public, file_size_limit)
values ('documents', 'documents', false, 52428800), ('media', 'media', false, 10485760)
on conflict (id) do nothing;
```

## Brand (Look & Feel)

Tokens in `src/app/globals.css` follow the Cornelder de Moçambique guide:
**Azul Cornelder `#2E2E6F`** dominates (headers, sidebar, headings, links),
**Laranja `#FF9012`** is the accent (action buttons, highlights, active icons —
never small text on white), **Preto `#1F140F`** is body text, **Cinzento
`#A1A1AC`** is for lines and icons. Derived tints (muted text, soft
backgrounds) are documented next to the tokens.

Typography: the corporate typeface **Dax** (Light 300, Regular/Italic 400,
Medium 500, Bold 700, Black 900) is self-hosted from `public/fonts/dax/` via
`next/font/local` in `src/app/layout.tsx`, with **Fira Sans** as the approved
fallback. The font files are licensed to Cornelder de Moçambique — keep the
repository private.

Logos: the official artwork is embedded, never redrawn —
`public/brand/logo.png` (colour, on light surfaces) and
`public/brand/logo-white.png` (exact white copy, on blue surfaces) through
`src/components/layout/brand.tsx`; `src/app/favicon.ico` / `icon.png` carry the
symbol. To replace them, overwrite the files and keep the aspect ratios.

## Security

- Argon2id password hashing; login rate-limiting (10 attempts / 15 min per IP+e-mail); lockout after 5 failed attempts.
- Server-side authorisation on every page and action; JWT carries only the user id.
- Audit log for authentication, user and role administration, settings, documents and content changes, with a filterable viewer at `/admin/audit`.
- Content-Security-Policy with a per-request nonce, set in `src/proxy.ts`: scripts only from this origin with the nonce, no framing, no plugins, forms post only to this origin.
- Static security headers (`X-Frame-Options`, `nosniff`, HSTS, Referrer-Policy, Permissions-Policy); `X-Powered-By` disabled.
- Password lifecycle: administrators issue 14-character temporary passwords; the employee must change it at first sign-in. The policy requires 10+ characters, mixed case and a digit, and rejects the e-mail name. Changing or resetting a password ends every existing session.
- Secrets only via environment variables, validated at startup (`src/lib/env.ts`).

## Deployment on Vercel (recommended)

The app runs on Vercel with Supabase for PostgreSQL. Functions run in Dublin
(`dub1`, see `vercel.json`), next to the Supabase project in `eu-west-1`.

1. In Vercel, choose **Add New → Project** and import the GitHub repository `mak-mz/MyCornelder`.
2. Keep the detected framework (Next.js). Vercel runs the `vercel-build` script,
   which generates the Prisma client, applies pending migrations with
   `prisma migrate deploy`, then builds the app.
3. Under **Settings → Environment Variables**, add these for Production (and Preview if used):

   | Variable                    | Value                                                               |
   | --------------------------- | ------------------------------------------------------------------- |
   | `DATABASE_URL`              | Supabase pooled connection (port 6543, `?pgbouncer=true`)           |
   | `DIRECT_URL`                | Supabase session connection (port 5432), used for migrations        |
   | `AUTH_SECRET`               | a new value from `openssl rand -base64 32`, not the development one |
   | `AUTH_TRUST_HOST`           | `true`                                                              |
   | `AUTH_URL`                  | the public address, for example `https://mycornelder.vercel.app`    |
   | `SUPABASE_URL`              | Supabase project URL, needed for document uploads                   |
   | `SUPABASE_SERVICE_ROLE_KEY` | Supabase service role key, needed for document uploads              |
   | `ANTHROPIC_API_KEY`         | optional: automatic English translation of content                  |

   CdM Cards needs `CARDS_PUBLIC_BASE_URL`, plus the optional Google Wallet and
   Apple Wallet variables listed under "Deployment" in
   [`docs/CDM_CARDS.md`](docs/CDM_CARDS.md). A wallet without its variables is not offered.

4. Deploy. Each push to `main` deploys again. The footer shows the version and commit.

Limits on Vercel:

- A request body is limited to 4.5 MB. Photos and Excel imports are capped at
  4 MB. Documents larger than about 4 MB cannot be uploaded through the app on
  Vercel until uploads go directly to Supabase Storage.
- Profile photos are stored in the database, so they work without Storage keys.
- Uploaded images are converted to WebP on the server. Videos must be WebM: the browser converts other formats before upload (short clips only), because Vercel cannot transcode video.
- If Vercel's Supabase integration is connected, its `POSTGRES_PRISMA_URL` and `POSTGRES_URL_NON_POOLING` are used when `DATABASE_URL` and `DIRECT_URL` are absent. `AUTH_SECRET` must still be added by hand.
- An example workers file is in `docs/exemplo-colaboradores.xlsx`; the import page offers the same file filled with your current departments.

## Mobile apps (Android and iOS)

`mobile/` holds a Capacitor shell that opens the production site in a native app,
with icon, splash screen, camera uploads, back navigation and pull to refresh. Build
and private-distribution steps are in [`mobile/README.md`](mobile/README.md) (Portuguese).

## Deployment with Docker

```bash
docker compose build
```

```bash
docker compose run --rm migrate
```

```bash
docker compose up -d
```

The image runs as a non-root user, exposes port 3000 and includes a health
check on `/login`. Set `AUTH_URL` to the public HTTPS origin and keep
`AUTH_TRUST_HOST=true` behind a reverse proxy.

## Administrator setup

1. Sign in with the `SEED_ADMIN_*` account and change its password from the user menu (**Alterar palavra-passe**).
2. In **Administração → Utilizadores**, use **Importar Excel** to load the whole workforce from the template, or create employees one by one. Edit anyone individually afterwards, including their photo, and assign roles there. Each new account shows a temporary password once; give it to the employee through a secure channel.
3. Review **Funções e permissões**, **Departamentos** and **Definições**: anonymous feedback, recognition moderation, birthdays on the dashboard, and how often the birthday animation plays.
4. Add photos or short videos to **Página de entrada** for the sign-in carousel, and create pop-ups in **Campanhas**.
5. To roll out digital business cards, follow the administrator guide in [`docs/CDM_CARDS.md`](docs/CDM_CARDS.md): design templates, issue cards (they start as drafts), turn on **Activar cartões de visita digitais** in **Definições**, then press **Pedir consentimento** in **Administração → Cartões de visita**.
6. Rotate `AUTH_SECRET` and deactivate or re-password every seed account before going live.
7. If the dev server keeps reloading after a Prisma schema change, stop it and delete `.next`; the dev cache can hold the old client.

## Roadmap

- **Phase 1 — Foundation** ✅ project setup, schema, auth, RBAC, app shell
- **Phase 2 — Core intranet** ✅ data-driven dashboard, news with editorial workflow and audience targeting, directory with privacy controls, department pages, document centre with versions, acknowledgements and signed downloads
- **Phase 3 — Engagement** ✅ events with list/calendar views and RSVP (capacity-aware), configurable services and quick links, feedback with anonymous submissions and a reviewer workflow, moderated recognition wall, in-app notifications with unread badge
- **Phase 4 — Administration & hardening** ✅ administration hub (users, roles and permissions, departments, settings), temporary-password lifecycle with forced change and session revocation, audit log viewer, global search across news, documents, people and events, nonce-based Content-Security-Policy, mobile search entry
- **CdM Pulse** ✅ company feed, communities, ideas, recognition and events in one social space, with moderation, statistics and CdM Play points (see `docs/CDM_PULSE.md`)
- **CdM Cards** ✅ digital business cards with public page, vCard, QR and NFC, Apple and Google Wallet passes kept in sync, template designer, consent-based publishing and scan analytics (see `docs/CDM_CARDS.md`); real wallet accounts and the pilot remain
