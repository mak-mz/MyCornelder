# CdM Cards — Cartões de visita digitais

CdM Cards gives every employee a digital business card: a public page opened
from a QR code, an NFC tag or a link, a contact to save (vCard), and passes for
Apple Wallet and Google Wallet that stay up to date. It is a module of the
intranet, not a separate app: same sign-in, roles, database and notifications.
The history of how it was built, phase by phase, is in
[`CDM_CARDS_PLAN.md`](./CDM_CARDS_PLAN.md).

## Where things are

| Area                   | Routes                                                        | Code                                                |
| ---------------------- | ------------------------------------------------------------- | --------------------------------------------------- |
| Public card            | `/c/[slug]`, `/c/[slug]/vcard`, `/c/[slug]/photo`             | `src/modules/cards/{queries,view,privacy,vcard}.ts` |
| QR codes               | `/api/cards/[slug]/qr.svg`, `/api/cards/[slug]/qr.png`        | `src/modules/cards/{qr,public-routes}.ts`           |
| My card (holder)       | `/profile/card`                                               | `src/modules/cards/{my-card,actions}.ts`            |
| Administration         | `/admin/cards`, `/admin/cards/people`, `/admin/cards/[id]`    | `src/modules/cards/admin-*.ts`, `issuing.ts`        |
| QR sheet for printing  | `/admin/cards/qr-sheet`                                       | `admin-queries.ts`                                  |
| Templates (design)     | `/admin/cards/templates`, `/admin/cards/templates/[id]`       | `template-*.ts`, `schemas.ts`, `defaults.ts`        |
| Google Wallet          | `/api/wallet/google/[slug]`                                   | `src/modules/cards/wallet/google-*.ts`              |
| Apple Wallet           | `/api/wallet/apple/download/[slug]`, `/api/wallet/apple/v1/…` | `src/modules/cards/wallet/apple-*.ts`               |
| Keeping passes in sync | —                                                             | `wallet/{wallet-sync,sync-runner}.ts`               |
| Scan analytics         | `/admin/cards/analytics` (and on My card)                     | `scans.ts`, `scan-{store,stats,queries}.ts`         |
| Consent requests       | the "Pedir consentimento" button on `/admin/cards`            | `consent-{requests,notify}.ts`                      |
| UI components          | —                                                             | `src/components/cards/`                             |

Text is in `messages/pt.json` (primary) and `messages/en.json` under
`cardPublic`, `myCard`, `adminCards`, `cardScans` and `cardNotify`. A public
card follows `?lang=pt|en`.

## Data model

- `BusinessCard`: one per employee (`userId` unique), a random-suffixed `slug`
  for the public address, a `status` (`DRAFT`, `ACTIVE`, `SUSPENDED`,
  `REVOKED`), the holder's consent (`publishConsentAt`), their own field values
  (`overrides`) and the wallet ids (`googleObjectId`, `appleSerial`). A card
  outlives its holder's account: deleting the account detaches it.
- `CardTemplate`: brand colours, fields, wallet and QR design; optionally
  assigned to a department or location. `cardtpl_default` is the Cornelder one.
- `WalletRegistration`: the iPhones holding a card's Apple pass.
- `CardScan`: one row per counted opening, with the card and the source only.

## Privacy

- A card is public only when it is `ACTIVE`, its holder is active and has given
  consent. Otherwise every public route answers 404, the same as an unknown
  address. The holder can withdraw consent at any time.
- The holder's privacy choice for their mobile phone (from their profile)
  applies to the card, the vCard and the wallet passes.
- Public pages are not indexed (`noindex`, `no-referrer`) and are rate limited
  per client (60 a minute, keyed by a hash of the IP).
- Scan counting stores no IP, user agent or cookie, is off until switched on,
  and keeps 24 months (see below).

## Security and permissions

| Permission               | Who                                      | What                                   |
| ------------------------ | ---------------------------------------- | -------------------------------------- |
| `cards:view_own`         | everyone                                 | My card, its QR code and wallet passes |
| `cards:edit_own`         | everyone                                 | fields the template leaves editable    |
| `cards:issue`            | HR, Communications, system administrator | issue, suspend, revoke, reissue        |
| `cards:manage_templates` | Communications, system administrator     | design templates                       |
| `cards:view_analytics`   | Communications, system administrator     | scan statistics                        |

Every administrative change is written to the audit log (`cards.*`).

## Wallet passes

- **Google Wallet**: the "Add to Google Wallet" link carries a signed JWT;
  changes rewrite the pass object through the Wallet API.
- **Apple Wallet**: a signed `.pkpass` is built on demand. iPhones register
  through the web service (`/api/wallet/apple/v1/…`, authenticated with an
  HMAC of the serial) and are told by APNs to fetch the pass again after a
  change. At most 20 devices per card are remembered.
- After a change to a card, a person, a department or a template, the passes
  of the cards it reached are brought up to date in `after()`, four cards at a
  time; failures are logged and can be retried with "Re-sync" on the card.

## Scan analytics

The QR code opens `…/c/<slug>?s=qr`, wallet passes `?s=wallet`, the holder's
link and e-mail signature `?s=link`, and NFC tags should carry `?s=nfc` (the
admin card page shows that address). With "Count card scans" on in Settings,
each opening adds a `CardScan` row, except the holder's own visits, crawlers
and link previews, and repeats from the same visitor within 30 minutes. Rows
older than 24 months are purged once a day per server instance. The counts are
approximate by design.

## Deployment

Environment variables (all optional: a wallet without its variables is simply
not offered):

| Variable                                                                 | Purpose                                         |
| ------------------------------------------------------------------------ | ----------------------------------------------- |
| `CARDS_PUBLIC_BASE_URL`                                                  | origin printed in QR codes and vCards           |
| `GOOGLE_WALLET_ISSUER_ID`, `GOOGLE_WALLET_SERVICE_ACCOUNT_JSON`          | Google Wallet issuer and service account        |
| `APPLE_PASS_TYPE_ID`, `APPLE_TEAM_ID`                                    | Apple pass type and developer team              |
| `APPLE_PASS_CERT_PEM`, `APPLE_PASS_KEY_PEM`, `APPLE_PASS_KEY_PASSPHRASE` | pass signing certificate and key                |
| `APPLE_WWDR_CERT_PEM`                                                    | Apple WWDR intermediate certificate             |
| `CARDS_PASS_TOKEN_SECRET`                                                | at least 32 characters; Apple web service token |

The certificate and key variables hold the PEM files base64-encoded.
Migrations `cdm_cards` and `cdm_card_scans` create the tables, permissions and
default template. The Apple web service and pushes need HTTPS and a public
address.

## Administrator guide

1. **Before the roll-out**: design the templates (`/admin/cards/templates`),
   set up the wallets (variables above) and issue cards: they start as drafts,
   invisible to the public.
2. **Roll-out**: turn on "Turn on digital business cards" in Settings, then
   press "Pedir consentimento" on `/admin/cards`. Every active employee whose
   card waits for consent gets an in-app notification that opens My card,
   including the administrator pressing it. Pressing it again later reminds
   only those not asked in the last 7 days. Cards issued while the module is
   on send the request at once.
3. **Day to day**: issue cards to new staff (`/admin/cards/people`, filtered by
   department or location), suspend or revoke cards, reissue one at a new
   address if a QR code must stop working, print QR sheets, and turn on scan
   counting if wanted.
4. **NFC cards**: write the address shown on the card's admin page
   (`…?s=nfc`) on the tag.

## Tests

- Unit tests next to the code (`src/modules/cards/**/*.test.ts`,
  `src/components/cards/**/*.test.tsx`).
- End-to-end: `e2e/cards.spec.ts` (public card, vCard), `my-card.spec.ts`,
  `admin-cards.spec.ts`, `card-templates.spec.ts`, `apple-wallet.spec.ts`
  (needs the Apple variables; test certificates are generated) and
  `card-scans.spec.ts`.

## Known limitations

- Real Apple and Google accounts are still to be connected; the wallets were
  tested against stand-ins.
- The Capacitor iOS app does not yet hand `.pkpass` files to Wallet.
- Locations have no admin screen, so a location rename does not re-sync passes.
- Large re-syncs run inside one request's `after()` (60 s limit on the pages
  that start them); a job queue would be the next step if that grows short.
- Expired scans are purged only on an instance that sees a card opening.
