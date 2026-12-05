# CdM Cards — implementation plan

Digital business cards for Cornelder staff, built as a module of MyCornelder:
same sign-in, roles, database, audit log and design system. Each employee gets
one card. It is shared as an Apple Wallet pass, a Google Wallet pass, a QR code
and an optional NFC card, all of which open one public card page.

Status: **Phases 1–9 done, Phase 10 code done** (branch `feat/cdm-cards-phase1`); the pilot and roll-out remain. Target: about 8 weeks with 2 developers and a
part-time designer. Proposal and options: see the "Cornelder Digital Cards" page.

## Principles

1. **The profile is the source of truth.** A card is a view of
   `EmployeeProfile` + a `CardTemplate` + a few overrides the template allows.
   Nobody types contact details twice.
2. **QR codes and NFC chips hold a permanent URL**, never the vCard itself, so
   printed media never goes stale and revoking a card works everywhere.
3. **The UI hides, the server denies** (as in the rest of the intranet). Every
   action calls `requirePermission`/`can`; the public page applies its own,
   stricter privacy rules because its viewer is anonymous.
4. **Public data is minimal and opt-in.** A card is published only after the
   employee consents; private fields follow the existing privacy flags.
5. **Pure logic, tested first.** Field resolution, privacy, vCard, slugs, pass
   JSON and the Google object are pure functions with unit tests (TDD, ≥ 80%).

## Where things will be

| Area                | Routes                                                                            | Code                                                               |
| ------------------- | --------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Card logic          | —                                                                                 | `src/modules/cards/{resolve,privacy,vcard,slug,schemas}.ts`        |
| Queries and actions | —                                                                                 | `src/modules/cards/{queries,actions,service}.ts`                   |
| Sync after changes  | —                                                                                 | `src/modules/cards/sync.ts`                                        |
| QR codes            | `/api/cards/[slug]/qr.{svg,png}`                                                  | `src/modules/cards/qr.ts`                                          |
| Public card         | `/c/[slug]`, `/c/[slug]/vcard`, `/c/[slug]/photo`                                 | `src/app/c/[slug]/…`                                               |
| Employee            | `/profile/card`                                                                   | `src/app/(app)/profile/card/`                                      |
| Administration      | `/admin/cards`, `/admin/cards/templates/[id]`, `/admin/cards/people`              | `src/app/(app)/admin/cards/…`                                      |
| Google Wallet       | `/api/wallet/google/[slug]` (save link)                                           | `src/modules/cards/wallet/google.ts`                               |
| Apple Wallet        | `/api/wallet/apple/[slug].pkpass`, `/api/wallet/apple/v1/…` (PassKit web service) | `src/modules/cards/wallet/apple*.ts`                               |
| UI components       | —                                                                                 | `src/components/cards/` (card preview, pass preview)               |
| Text                | —                                                                                 | `messages/pt.json`, `messages/en.json` under `cards`, `cardsAdmin` |

`/c/*` sits outside the `(app)` group so it gets no intranet shell.

## Data model

One migration, `prisma/migrations/<timestamp>_cdm_cards`. Nothing existing is
renamed or removed.

```prisma
enum CardStatus { DRAFT ACTIVE SUSPENDED REVOKED }
enum CardScanSource { QR NFC LINK WALLET }

model CardTemplate {
  id           String   @id @default(cuid())
  name         String
  isDefault    Boolean  @default(false)
  departmentId String?            // optional automatic assignment
  locationId   String?
  /// Brand: colours, logo media id, fonts, background/strip media ids, corner style.
  brand        Json
  /// Ordered field definitions (see FieldDef below).
  fields       Json
  /// Apple and Google pass layout: which fields go on front/back, colours, images.
  wallet       Json
  /// QR style: colours, centre logo, error correction, frame text (PT/EN).
  qr           Json
  version      Int      @default(1)
  archivedAt   DateTime?
  createdAt    DateTime @default(now())
  updatedAt    DateTime @updatedAt
  cards        BusinessCard[]
}

model BusinessCard {
  id                 String     @id @default(cuid())
  userId             String?    @unique  // SetNull on account deletion: card kept REVOKED, slug never reused
  templateId         String
  slug               String     @unique
  status             CardStatus @default(DRAFT)
  publishConsentAt   DateTime?          // employee's opt-in; required for ACTIVE
  overrides          Json       @default("{}")  // values for editable custom fields only
  version            Int        @default(1)     // bumped on every visible change
  appleSerial        String     @unique @default(cuid())
  googleObjectId     String?    @unique
  issuedById         String?
  createdAt          DateTime   @default(now())
  updatedAt          DateTime   @updatedAt
  registrations      WalletRegistration[]
  scans              CardScan[]
}

model WalletRegistration {         // Apple devices that hold the pass
  id               String   @id @default(cuid())
  cardId           String
  deviceLibraryId  String
  pushToken        String
  createdAt        DateTime @default(now())
  @@unique([deviceLibraryId, cardId])
}

model CardScan {                   // optional analytics; no IP or user agent stored
  id        String         @id @default(cuid())
  cardId    String
  source    CardScanSource
  createdAt DateTime       @default(now())
  @@index([cardId, createdAt])
}
```

JSON columns are validated by Zod schemas in `src/modules/cards/schemas.ts` on
every read and write. A field definition:

```ts
type FieldDef = {
  key: string; // "jobTitle", "mobilePhone", "linkedin", …
  source:
    `profile.${string}` | "user.email" | "department.name" | "location.name" | "custom";
  label: { pt: string; en: string };
  edit: "locked" | "admin" | "employee";
  required: boolean;
  privacy?: "showMobilePhone"; // ties the field to an existing privacy flag
  show: {
    web: boolean;
    vcard: boolean;
    appleFront: boolean;
    appleBack: boolean;
    google: boolean;
  };
};
```

Seeded in the migration: one default template in Cornelder colours (Azul
`#2E2E6F`, Laranja `#FF9012`), the permissions below, and the `cards.enabled` and
`cards.scanAnalytics` settings (ADR-015).

## Permissions

Added to `src/modules/authorization/permissions.ts`:

| Permission               | Granted to                        | Allows                                                         |
| ------------------------ | --------------------------------- | -------------------------------------------------------------- |
| `cards:view_own`         | everyone (`EMPLOYEE_PERMISSIONS`) | see own card, download passes and QR, give consent             |
| `cards:edit_own`         | everyone                          | edit fields the template marks `employee`                      |
| `cards:issue`            | HR, admins                        | issue, suspend, revoke, bulk-issue, change a person's template |
| `cards:manage_templates` | communications, admins            | create and edit templates, brand, wallet and QR style          |
| `cards:view_analytics`   | admins (optional)                 | scan counts per card and template                              |

## Phases

Each phase ends green on `npm run check` and with its tests written first.

### Phase 0: Prerequisites and spikes (week 1, runs in parallel with Cornelder approvals)

- [ ] Cornelder enrols in the **Apple Developer Program** as an organisation
      (needs a D-U-N-S number, 1–3 weeks). Create a **Pass Type ID**
      (`pass.mz.co.cornelder.card`) and its certificate.
- [ ] Cornelder requests a **Google Wallet issuer account** in the Google Pay &
      Wallet Console, and creates a service account with the Wallet API enabled.
- [ ] Choose the public domain (`cards.cornelder.co.mz` pointed at the Vercel
      deployment, or `/c/…` on the main domain). **Decide before printing any QR.**
- [ ] Brand sign-off from Cornelder communications: public card design, logo use.
- [ ] Data protection: which fields may be public, consent text in PT and EN.
- [ ] Spike libraries (pin exact versions, check licence and maintenance):
      `passkit-generator` (sign `.pkpass`), `google-auth-library` or `jose`
      (sign the Google save JWT and call the REST API), `qrcode` (QR SVG/PNG).
      `sharp` is already installed for images.
- [ ] Read `node_modules/next/dist/docs/01-app/03-api-reference/04-functions/after.md`
      (per `AGENTS.md`) to confirm `after()` for pushing updates after a response.
- [ ] Write ADR-026 to ADR-029 (see the end of this file).

New environment variables, declared and validated in `src/lib/env.ts` (all
optional so the app runs without them; the wallet buttons hide when unset):

```
CARDS_PUBLIC_BASE_URL                e.g. https://cards.cornelder.co.mz
APPLE_PASS_TYPE_ID                   pass.mz.co.cornelder.card
APPLE_TEAM_ID
APPLE_PASS_CERT_PEM                  base64
APPLE_PASS_KEY_PEM                   base64
APPLE_PASS_KEY_PASSPHRASE
APPLE_WWDR_CERT_PEM                  base64
CARDS_PASS_TOKEN_SECRET              at least 32 characters; derives Apple pass auth tokens
GOOGLE_WALLET_ISSUER_ID
GOOGLE_WALLET_SERVICE_ACCOUNT_JSON   base64
```

### Phase 1: Data model, permissions, settings (week 2)

- [x] Prisma models and migration above, seed of the default template.
- [ ] Only one template has `isDefault`: enforce in the Phase 5 service inside a transaction (a partial unique index would show as Prisma drift).
- [x] Permissions and role grants; `cards.enabled` setting (off until roll-out).
- [x] Zod schemas for `brand`, `fields`, `wallet`, `qr`, `overrides`.
- [x] `slug.ts`: `ana-machava`, with a numeric suffix on collision; reissued slugs get a
      crypto-random 50-bit suffix.
- [x] `pass-token.ts`: Apple pass auth token derived from the serial (HMAC).
- [x] Tests: schema validation, slug collisions, permission catalogue includes the new keys.

### Phase 2: Card logic (weeks 2–3)

- [x] `resolve.ts`: `resolveCard({ source, fields, overrides, locale })` → ordered
      `{ key, label, value, type, source, privacy, show }` plus `missingRequired`
      and `invalid`. Only editable custom fields take overrides; every value is
      cleaned (control, bidi and zero-width characters stripped, capped at 200
      code points) and re-checked against its field type, so a field retyped
      after a save never turns old text into a link.
- [x] `privacy.ts`: `publicFields` drops fields whose privacy flag is off;
      `fieldsFor` picks a surface; `isPubliclyVisible` requires ACTIVE, consent,
      and an existing, active holder. `directory:view_private_fields` never applies.
- [x] `vcard.ts`: vCard 3.0 by default (Outlook), 4.0 on request; applies the
      privacy flags itself; escaped, folded at 75 octets; FN required; https-only
      SOURCE; photo capped at about 150 KB; REV from the card's last change.
- [x] Tests first for every function (accents, empty fields, no department,
      suspended card, injection, emoji at the length cap).

### Phase 3: Public card, vCard, photo, QR (weeks 3–4)

- [x] `src/proxy.ts`: add `/c` and `/api/wallet/apple/v1` to `PUBLIC_PATHS`.
      Keep the CSP nonce on public pages.
- [x] `/c/[slug]`: server-rendered, PT/EN switch, Cornelder look (tokens from
      `globals.css`), "Save contact" button, and an owner-only bar (QR downloads
      now; the "Add to Wallet" buttons arrive with Phases 5–6). Returns 404 (not 403) for DRAFT, SUSPENDED and REVOKED
      cards and for unknown slugs, so it reveals nothing.
- [x] `/c/[slug]/vcard`: `text/vcard; charset=utf-8` download (test a name like
      "João Nhaúca" in Outlook), `filename` from `vcardFileName` (ASCII), photo
      converted from the stored WebP to a JPEG of at most about 150 KB.
- [x] Unknown and hidden cards get the same 404 body and headers; the page,
      vCard and photo send `Cache-Control: no-store` (or a short TTL) so a
      withdrawn card stops serving at once.
- [x] Render `url` fields as links only after the https check (already done by
      `resolveCard`; keep it if values ever come from elsewhere).
- [x] `/c/[slug]/photo`: serves the `ProfilePhoto` WebP (ADR-016) only while the
      card is ACTIVE; `Cache-Control: public, max-age=3600`; versioned by `photoKey`.
- [x] Rate-limit all three with `src/lib/rate-limit.ts` (per IP, no storage of the IP).
- [x] `qr.ts` and `/api/cards/[slug]/qr.svg|png`: encodes
      `${CARDS_PUBLIC_BASE_URL}/c/${slug}?s=qr`, brand colours, centre logo, error
      correction H when a logo is used. Owner or `cards:issue` only.
- [x] `noindex` on public pages; no listing or search of cards.
- [x] Tests: route handlers (status codes per card status). Playwright: the scan
      URL opens the card and downloads a valid vCard.

Notes from the build:

- The handlers live in `src/modules/cards/public-routes.ts` with their I/O
  passed in (`route-deps.ts` wires them), so status codes per card status are
  unit-tested without a database. `view.ts` re-parses the stored template JSON
  before anything reaches a public surface.
- The photo is served as `private, no-cache` rather than public for an hour, so
  a withdrawn card's photo stops showing at once and no CDN keeps it.
- Rate limit: 60 requests a minute per client across the page, vCard and photo,
  keyed by a hash of the IP (`x-vercel-forwarded-for`, else `x-real-ip`, else
  the last `x-forwarded-for` hop; the first hops can be forged). With no IP the
  limit is skipped, since one shared budget would lock every visitor out. It
  is in memory, so best-effort across serverless instances. A throttled page
  answers 200 with a message (a page cannot set its status); the vCard and
  photo answer 429.
- QR codes and vCards print `CARDS_PUBLIC_BASE_URL`, else `AUTH_URL`, and only
  then the request's own origin. Render failures are logged and answer 500.
- The QR frame text (`qr.frameText`) is not drawn yet; it belongs to the print
  export in Phase 8. Wallet buttons come with Phases 5–6; the owner sees QR
  downloads and a note for now.
- `src/i18n/request.ts` now honours a locale passed explicitly to
  `getTranslations({ locale })`. This also makes the Pulse and Play
  notifications, which ask for Portuguese, come out in Portuguese whatever the
  sender's own language.

### Phase 4: Employee "My card" (week 4)

- [x] `/profile/card` tab next to the existing profile form.
- [x] Live preview of the web card and wallet pass (`src/components/cards/`).
- [x] Consent step before first publish (stores `publishConsentAt`); withdrawing
      consent hides the card (see notes).
- [x] Edit form generated from the template's `employee` fields; the server
      action checks `cards:edit_own` and saves `mergeOverrides(...)`, which keeps
      other saved values, drops keys the editor may not change and keeps required
      fields non-empty.
- [x] Buttons: Add to Apple Wallet, Add to Google Wallet, Download QR (PNG/SVG),
      Copy link, Copy email signature snippet.
- [x] Audit every change with `writeAudit`.

Notes from the build:

- Withdrawing consent clears `publishConsentAt` and leaves the status alone,
  rather than setting SUSPENDED: the missing consent already hides the card,
  and a suspension set by an administrator must not be undone when the holder
  publishes again. Publishing makes a DRAFT card ACTIVE; SUSPENDED and REVOKED
  cards are for administrators (`consentChange` in `my-card.ts`).
- Publishing is refused while a required field is empty. Publishing an
  already published card changes nothing, so the consent date stays the
  original one.
- The consent write is conditional on the card's status and consent being as
  read, so an administrator's suspension made meanwhile is never overruled;
  the holder is asked to reload instead. Suspended and revoked cards show an
  explanation instead of the publish button.
- Employees cannot create their own card: cards are issued (Phase 5). Without
  one, "My card" says so.
- The preview runs `resolveRecord` in the browser, so it follows the form as
  the holder types. The wallet preview approximates the passes; the real ones
  come with Phases 5–6, and the wallet buttons are shown disabled until then.
- The mobile number's privacy switch stays in the profile form; "My card" links
  to it.

### Phase 5: Administration (weeks 4–6)

Built in two parts: 5a (issuing and managing cards) and 5b (template designer).

**5a: issuing and managing cards**

- [x] `/admin/cards`: overview (active, draft, suspended, revoked, waiting to be
      published, employees without a card), with links to the filtered list.
- [x] `/admin/cards/people`: filter by search, department, location and status;
      issue to ticked people or to everyone without a card in the filter.
- [x] `/admin/cards/[cardId]`: suspend, restore, revoke, reissue (new slug),
      change template, QR preview and download.
- [x] `/admin/cards/qr-sheet`: printable QR codes of published cards.
- [x] Automatic template choice by department and location, with a default
      (`pickTemplate` in `issuing.ts`).
- [x] Tests: bulk issue is idempotent (unit and e2e), status rules, filter
      parsing, permission checks on every page.

**5b: template designer**

- [x] `/admin/cards/templates` list (assignment, card count, default, live or
      archived; create from the Cornelder design or as a copy) and
      `/admin/cards/templates/[id]` designer:
  - [x] Brand: colours with a live contrast check, font from the approved list,
        corner style. Logo and images: deferred, see below.
  - [x] Fields: add, remove, reorder, rename (PT/EN), set `edit`, `required`,
        privacy tie and where each field shows.
  - [x] Wallet: Apple foreground/background/label colours (with contrast
        checks); Google background colour and card title. Strip and hero
        images: deferred. Which fields go on the pass is set per field
        ("shows on").
  - [x] QR: colours, error correction, frame text (now printed under each code
        on the QR sheet).
  - [x] Assignment: department and/or location, default template.
  - [x] Side-by-side live preview: web card, wallet pass and QR.
  - [x] Saving bumps `template.version`; the re-sync of cards in wallets comes
        with Phase 8.
- [x] Tests: draft validation and round-trips, field operations, assignment
      and default rules, frame text (unit); create, contrast block, save,
      version conflict, archive and restore, audit, employee 403 (e2e); a
      message-file test (no dotted keys, same keys in PT and EN).

Notes from the 5b build:

- The designer validates the whole draft in the browser with the same Zod
  schemas the server uses; Save stays disabled while any section has a problem,
  and each section tab shows its count. The server validates again (64 KiB cap).
- Version lock: Save sends the version it was based on and writes only where
  `{id, version}` still match; otherwise "someone else saved meanwhile".
- Every template write (save, archive, restore) runs in one transaction that
  first takes a Postgres advisory lock (`pg_advisory_xact_lock`) and then
  re-reads what it checks, so two administrators saving at once cannot leave
  two defaults, an archived default or two live templates for the same people.
  Chosen over partial unique indexes, which Prisma cannot describe in the
  schema. Demoting the old default and archiving bump `version` as well.
- Template text (name, labels, wallet title, QR frame text) refuses control and
  format characters, like card values.
- Default rules: there is always exactly one default. Ticking another template
  as default unsets the old one in the same transaction; the default cannot be
  unticked or archived, and an archived template cannot become the default.
- Restoring an archived template is refused when another live template already
  has the same department and location.
- Saved JSON that no longer parses (older shapes) opens with those sections
  reset to the Cornelder design and a warning, instead of failing the page.
- Template images (logo, background, wallet strip, Google hero) wait for the
  phases that display them (6–8), so uploads and their storage land with a
  real consumer.
- The QR preview draws with `qrcode` in the browser, as `qr.ts` needs `sharp`.

Notes from the 5a build:

- Issuing creates DRAFT cards; the holder publishes them from "My card".
  `createManyAndReturn` with `skipDuplicates` (unique `userId` and `slug`)
  keeps a double click or two administrators at once from issuing twice.
- Reissue keeps the old row, revoked and detached from the holder (`userId`
  null), so its slug stays taken and old printed QR codes answer 404. The new
  card copies the template and overrides, starts as DRAFT, and needs the
  holder's consent again.
- A suspended card is not reissued (restore or revoke it first): otherwise the
  fresh draft would let the holder publish again and lift the suspension.
- Bulk issue counts only the cards it would create against its limit (1000),
  and reports apart who already had a card, who had no matching template and
  who was issued meanwhile by someone else.
- Wallet (Phases 6–7): the revoked, detached row keeps its `appleSerial`,
  `googleObjectId` and device registrations. The pass updates must treat such
  cards as voided (Apple push, Google object state EXPIRED), so passes already
  in wallets stop pointing at a dead address.
- Restoring a suspended card brings it back as ACTIVE if the holder had
  consented, otherwise DRAFT. Revoked is final; reissue instead.
- Status changes are conditional on the status read, like the holder's
  consent change, so two people acting at once cannot overwrite each other.
- The admin pages work while `cards.enabled` is off (with a notice), so cards
  can be prepared before launch.
- All of 5a needs `cards:issue`; the designer (5b) needs
  `cards:manage_templates`, and its tile on the overview shows only with it.

### Phase 6: Google Wallet (weeks 5–6)

- [x] `wallet/google.ts`: pure builders for the generic **class** and each card's
      **object**, the save-link claims and the service account key (tested).
- [x] `/api/wallet/google/[slug]` ("Add to Google Wallet" on "My card"): for the
      holder's own published card, creates or replaces the object through the
      REST API (`wallet/google-client.ts`), notes `googleObjectId`, then
      redirects to `https://pay.google.com/gp/v/save/<signed JWT>`.
- [x] Updates: after a card change (holder edits or consent, admin status or
      template change, reissue of the old card) and after a change to the
      holder (admin edit, deactivation, deletion, own profile and privacy
      edits), the pass is replaced with the card's current content, or with an
      `EXPIRED` stub when the card is no longer public, after the response.
- [x] The Capacitor app already opens other hosts in the system browser, so the
      save link works from the app with no native code (to confirm in the pilot).

Notes from the build:

- One class serves every card: generic classes carry no styling, so colours,
  title and fields live on each object, taken from the card's template. The
  object id is derived from the card id (`{issuer}.card_{cardId}`), so it is
  never looked up; `googleObjectId` marks the cards that have a pass to update.
- The pass shows only what the public page shows: it is built from
  `toPublicCard` (consent, status, holder active, privacy flags), with the
  holder's name as header, job title as subheader, the template's Google fields
  as text modules, and the public card URL as QR code and link.
- Hidden cards (suspended, revoked, reissued, consent withdrawn, holder
  deactivated or deleted) move to Google's "Expired passes", replaced by a stub
  with only the template's title and colour, so no name or contact stays on
  the phone. Publishing again replaces it with the full ACTIVE pass.
- The save route refuses `Sec-Fetch-Site: cross-site`, so another site cannot
  set off Google writes for a signed-in holder. If noting `googleObjectId`
  fails, the holder still reaches Google; the next save notes it.
- No new dependency: the RS256 JWTs (save link and OAuth assertion) are signed
  with `node:crypto` (`src/lib/jwt.ts`).
- The button only appears when `GOOGLE_WALLET_ISSUER_ID` and
  `GOOGLE_WALLET_SERVICE_ACCOUNT_JSON` are set and the key parses; the route
  answers 404 otherwise.
- Sync runs in `after()`, only once the change is saved, and never fails the
  change: errors are logged (`cards.google_wallet_sync_failed`). Still to hook
  in Phase 8: Excel import, photos, department and location renames, and
  template saves (all cards on the template).
- The logo Google shows is `/brand/icon.png` (214 px; Google recommends at
  least 660 px): replace it with a larger square logo before launch.
- Not testable here without an issuer account: the first real save should be
  tried on Android with the Cornelder issuer (Phase 0).

### Phase 7: Apple Wallet (weeks 5–7)

- [x] `wallet/apple.ts`: builds `pass.json` (generic style) from the resolved
      card and template (pure, tested): name as primary field, up to four
      front fields, the back fields and the card link on the back, the public
      card URL as QR code, the template's three colours.
- [x] `wallet/apple-images.ts`: icon, logo and (when the card shows it) the
      holder's photo as thumbnail, at @1x/@2x/@3x with `sharp`. The white logo
      is used on dark backgrounds, the full-colour one on light ones.
- [x] `wallet/apple-sign.ts`: `manifest.json` (SHA-1 of every file), a detached
      PKCS#7 signature with the pass certificate, Apple's WWDR intermediate and
      the signing time (`node-forge`), zipped with `jszip`. Tested with a
      throw-away CA, including `openssl smime -verify`.
- [x] `/api/wallet/apple/download/[slug]` ("Add to Apple Wallet" on "My card"):
      session, owner only, published cards only, `application/vnd.apple.pkpass`;
      refuses `Sec-Fetch-Site: cross-site`.
- [x] PassKit web service under `/api/wallet/apple/v1/` (no session; exempt in
      `src/proxy.ts`): register device (201/200), unregister, list updated
      serials (204 when none; the `lastUpdated` tag is the card's `updatedAt` in
      ms), latest pass (304 on `If-Modified-Since`), log. Authenticated by
      `Authorization: ApplePass <token>`, an HMAC of the pass serial with
      `CARDS_PASS_TOKEN_SECRET` (`wallet/apple-pass.ts`), compared in constant
      time, so a rebuilt pass keeps the installed token. Device ids, serials and
      push tokens are checked against Apple's shapes before use.
- [x] Push (`wallet/apple-push.ts`): an empty APNs notification over `node:http2`
      with the pass certificate to each registered device; registrations whose
      token Apple reports gone (410, `BadDeviceToken`, `Unregistered`) are
      dropped. Tested against a local HTTP/2 server.
- [x] Updates: the Phase 6 hooks now call `scheduleWalletSync` /
      `scheduleWalletSyncForUser` (`wallet/wallet-sync.ts`), which, after the
      response, rewrites the Google pass and, for cards on an iPhone, moves the
      card's `updatedAt` and pushes its devices. A hidden card's pass is served
      voided, with only the template's title and colours.
- [ ] Capacitor iOS: a same-host `.pkpass` link inside the WebView does not open
      Wallet. Options: a small native plugin that shows
      `PKAddPassesViewController`, or a short-lived signed link the app opens in
      Safari (which has no intranet session). Decide in the pilot; the web
      button works today in Safari on iPhone.

Notes from the build:

- No `passkit-generator`: it pins `joi` 17.13.4, which has open high-severity
  advisories. Signing is ~80 lines on `node-forge` 1.4.4 and `jszip` 3.10.2
  (already in the tree through `exceljs`), pinned exactly.
- Generic passes have no strip image (Apple allows strips only on coupons,
  event tickets and store cards), so the plan's "strip" image is dropped.
- The icon is `/brand/icon.png` (214 px), enough for 87 px at @3x; the Google
  logo note in Phase 6 still applies.
- The button only appears when `APPLE_PASS_TYPE_ID`, `APPLE_TEAM_ID`,
  `APPLE_PASS_CERT_PEM`, `APPLE_PASS_KEY_PEM`, `APPLE_WWDR_CERT_PEM` and
  `CARDS_PASS_TOKEN_SECRET` are set and the PEMs decode; the routes answer 404
  otherwise. Wallet only calls the web service over HTTPS, so the pass carries
  `webServiceURL` only when `AUTH_URL` is HTTPS (no updates in local dev).
- Abuse limits on the session-less service: pass fetches and Wallet's log share
  the public card budget per client (429 past it); the log body is read only up
  to 64 KB, lines are capped and stripped of control characters; a card keeps
  at most 20 registered devices (the oldest go); pushes go 10 at a time, and a
  request APNs drops fails instead of holding the background task.
- `CARDS_PASS_TOKEN_SECRET` must never change once passes are out: the tokens
  on phones are derived from it.
- `e2e/apple-wallet.spec.ts` runs the whole flow (download, register, list,
  fetch, 304, voided after suspension, unregister) against a server with test
  certificates, and skips on servers without Apple Wallet.
- Not testable here without the Apple Developer account: the first real pass
  must be added on an iPhone with Cornelder's pass type certificate, and APNs
  pushes only work against Apple's production gateway (Phase 0).

### Phase 8: Keep cards in sync (weeks 6–7)

- [x] `wallet/sync-runner.ts`: a change names the cards it reached as a scope
      (people, e-mails, a department, a template); only cards in a wallet
      (saved to Google, or registered by an iPhone) are looked up.
      `runWalletSync` runs each through Google and Apple in turn and never
      throws. `wallet/wallet-sync.ts` schedules it with `after()`
      (`scheduleWalletSync`, `scheduleWalletSyncFor`, `scheduleWalletSyncForUser`).
- [x] Hooks, on top of the Phase 6 ones (holder edits and consent, admin
      status and template changes, reissue, admin user edit, deactivation and
      deletion, own profile and privacy edits): - photo upload and removal (`src/modules/photos/actions.ts`): the photo is
      the Apple pass's thumbnail; - Excel import (`src/modules/admin/import/service.ts`): the people the
      import updated, once it has applied; - department rename or edit (`saveDepartmentAction`) and deletion, whose
      cards are looked up before the delete takes the department off them; - template saves (`saveTemplateAction`): every card on the template.
- [x] Failures are logged (`cards.wallet_sync_failed`,
      `cards.google_wallet_sync_failed`, `cards.apple_wallet_push_failed`) and
      never block the save. They are retried on the next change, or from the
      new "Wallet passes" panel on an admin card page, which shows whether the
      card is in Google Wallet and on how many iPhones, with a "Re-sync wallet
      passes" button (`resyncCardWalletsAction`, `cards:issue`, audited).
- [x] Tests: the scope and runner are unit-tested; `e2e/apple-wallet.spec.ts`
      registers an iPhone, renames the holder's department in the admin UI and
      presses "Re-sync", and checks that Wallet's next "what changed" call
      names the pass each time. A deactivated or deleted holder's card is
      hidden (`view.test.ts`), so its public page answers 404.

Notes from the build:

- No `syncCard` that bumps `version` in the save: Google objects are rewritten
  from the card itself, and the Apple sync moves the card's `updatedAt` (and
  `version`) only for cards on an iPhone, just before the push.
- Deactivation does not change the card's status: a card is hidden while its
  holder is not active (`toPublicCard`), so reactivation brings it back as it
  was. Deletion detaches the card (Phase 5a).
- One APNs connection per batch (`sharedApnsConnection`), opened on the first
  push and reopened if Apple or the idle timeout closed it.
- Locations have no admin screen yet, so there is nothing to hook; add
  `{ locationId }` to the scope when one is built.
- A batch runs four cards at a time inside one `after()` and logs
  `cards.wallet_sync_done` with the count. The pages whose actions start big
  batches (template designer, department edit, Excel import) allow 60 s
  (`maxDuration`). That is enough for Cornelder's size; a job queue would be
  the next step if a batch outgrew it.
- A template save syncs its cards only when something they show changed
  (brand, fields, wallet, QR), not for its name, default or assignment.
- "Re-sync" says so when no wallet is set up on the server, instead of
  reporting success; the department delete never fails because of the wallet
  lookup that precedes it.

### Phase 9: Scan analytics (optional, week 7)

- [x] `?s=qr|nfc|link` on the public URL writes a `CardScan` row when
      `cards.scanAnalytics` is on. No IP, no user agent, no cookies. Purge rows
      older than 24 months (add a `createdAt` index for the purge).
- [x] Counts per card for the owner; per template and department for
      `cards:view_analytics`.

Done (notes):

- `?s=qr|nfc|link|wallet` (`scans.ts`) is counted from the card page in
  `after()`, so the visitor never waits on it. A row holds the card and the
  source only. Not counted: a plain visit, an unknown source, the holder's own
  visits, and crawlers or link previews (WhatsApp, Slack, LinkedIn...), told
  apart by the user agent at request time, never stored.
- A visitor is counted once per card and source every 30 minutes, keyed by the
  hash the rate limiter already uses, held in memory only (at most 10,000
  entries) and never written. Without a proxy in front there is no IP, so
  every opening counts. The counts are approximate by design.
- There is no scheduler: each server instance purges scans older than 24
  months at most once a day, on the next scan opening, whether counting is on
  or off (`CardScan_createdAt_idx`, migration `cdm_card_scans`). An instance
  that sees no opening purges nothing until it does; the pages only ever read
  the last 12 months.
- The holder's link and e-mail signature on My card carry `?s=link`; QR codes
  `?s=qr`; wallet passes `?s=wallet`. The vCard keeps the plain address (it is
  the contact's source). The admin card page shows the plain address: encode
  `?s=nfc` by hand on NFC tags (Phase 10).
- My card shows the holder's counts per source, last 30 days and 12 months,
  while counting is on. `/admin/cards/analytics` (`cards:view_analytics`, now
  also Communications) shows them for all cards, per template and department.

### Phase 10: Pilot and roll-out (weeks 7–8)

- [ ] Pilot with about 20 staff across Operations, Commercial and Executive, on
      iPhone and Android, inside and outside the Capacitor app.
- [ ] Check: Wallet add, update push within minutes, QR scan from both
      platforms' cameras, vCard import on iOS, Android and Outlook, PT/EN.
- [ ] Fix, then turn on `cards.enabled`, bulk-issue by department, and send the
      consent request through in-app notifications.
- [ ] Optional NFC cards: encode `…/c/<slug>?s=nfc`, print in Cornelder colours.
- [x] Write `docs/CDM_CARDS.md` (module guide, like `CDM_PULSE.md`). The
      README update waits for the README's own pending changes.

Code done for the roll-out (notes):

- Issuing a card while the module is on sends the holder an in-app
  notification (system type, always delivered, text in Portuguese) that opens
  My card. "Pedir consentimento" on `/admin/cards` sends it to every holder
  whose card waits for consent, except those asked in the last 7 days; at the
  roll-out it is the request, afterwards a reminder. It refuses while the
  module is off, and is audited (`cards.consent.request`).
- The admin card page shows the NFC tag address (`…/c/<slug>?s=nfc`).
- Still to do with Cornelder: connect the real Apple and Google accounts, the
  Capacitor iOS `.pkpass` hand-off (`mobile/`), the pilot, then the switch-on.

## Timeline

| Phase                   | W1  | W2  | W3  | W4  | W5  | W6  | W7  | W8  |
| ----------------------- | --- | --- | --- | --- | --- | --- | --- | --- |
| 0 Prerequisites, spikes | ■   |     |     |     |     |     |     |     |
| 1 Data, permissions     |     | ■   |     |     |     |     |     |     |
| 2 Card logic            |     | ■   | ■   |     |     |     |     |     |
| 3 Public card, QR       |     |     | ■   | ■   |     |     |     |     |
| 4 My card               |     |     |     | ■   |     |     |     |     |
| 5 Administration        |     |     |     | ■   | ■   | ■   |     |     |
| 6 Google Wallet         |     |     |     |     | ■   | ■   |     |     |
| 7 Apple Wallet          |     |     |     |     | ■   | ■   | ■   |     |
| 8 Sync                  |     |     |     |     |     | ■   | ■   |     |
| 9 Analytics             |     |     |     |     |     |     | ■   |     |
| 10 Pilot, roll-out      |     |     |     |     |     |     | ■   | ■   |

Apple and Google account approvals are the main risk to this timeline: start them in week 1.

## Security checklist

- Public routes reveal only `publicFields`; unknown and inactive cards return 404.
- Slugs are not guessable sequences; reissuing a card gives a new slug.
- Apple pass auth tokens are HMAC-SHA256 of the serial with a server secret, never stored, compared in constant time.
- Template media ids are cuid-shaped; where resolved (Phases 3, 5, 7) the asset must exist, be an image and be allowed on public pages. Public routes never take a media id from the request.
- Text values reject control characters (no vCard or pass property injection); the vCard and pass builders escape as well.
- Only `custom` fields can be edited on the card; profile, account and organisation data is locked and comes from the profile.
- `profile.mobilePhone` always follows the `showMobilePhone` privacy flag; the schema refuses a template that drops it.
- Certificates and keys only in environment variables; never in the repo or logs.
- Rate limits on `/c/*`, `/api/cards/*/qr.*` and the PassKit web service.
- All template JSON validated by Zod; colours and URLs checked before they reach a pass.
- Logo uploads go through `sharp` (decode, strip metadata, re-encode).
- Every admin and employee change written to the audit log.

## ADRs to add to `docs/DECISIONS.md`

- **ADR-026 — Cards are views of the employee profile.** One card per employee,
  overrides only where the template allows.
- **ADR-027 — QR codes and NFC chips hold a permanent URL**, not contact data.
- **ADR-028 — Public card pages outside the session**, with stricter privacy
  than the directory, explicit consent and 404 for inactive cards.
- **ADR-029 — Wallet passes updated by push after the response** (`after()`),
  with failures logged and never blocking the save.

## Open questions for Cornelder

1. Public domain: `cards.cornelder.co.mz` or a path on the intranet domain?
2. Which fields may be public by default? Mobile numbers only with consent?
3. Do contractors, agents or partners without intranet accounts need cards?
   (If yes, add an "external holder" type later; it does not change this plan.)
4. Should cards include a "Send me yours" lead form, as HeyDrop does? It would
   need a CRM destination and a data-protection review.
5. NFC cards: how many, which material, printed locally or ordered abroad?
