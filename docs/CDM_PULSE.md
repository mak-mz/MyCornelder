# CdM Pulse — A nossa empresa. A nossa comunidade.

CdM Pulse is the intranet's social space: a company feed, communities, ideas,
and the people, recognition and events that already existed in MyCornelder.
It is a module of the intranet, not a separate app: same sign-in, same roles,
same database, same notifications. _Comunicar. Partilhar. Participar._

## Where things are

| Area                     | Routes                                                       | Code                                                             |
| ------------------------ | ------------------------------------------------------------ | ---------------------------------------------------------------- |
| Feed, posts, comments    | `/pulse`, `/pulse/posts/[id]`                                | `src/modules/pulse/{feed,posts-service,interactions-service}.ts` |
| Communities              | `/pulse/communities`, `/pulse/communities/[slug]/…`          | `src/modules/pulse/groups-*.ts`                                  |
| Ideas                    | `/pulse/ideas`, `/pulse/ideas/new`, `/pulse/ideas/[id]`      | `src/modules/ideas/`                                             |
| Recognition (existing)   | `/recognition`, `/recognition/categories`                    | `src/modules/recognition/`, `pulse/recognition-feed.ts`          |
| Events (existing)        | `/events`, `/events/manage/[id]` (gallery, attendance)       | `src/modules/events/`                                            |
| People (existing)        | `/directory/[userId]` (interests, recent posts, recognition) | `src/modules/directory/`                                         |
| Notifications (existing) | `/notifications`, `/notifications/settings`                  | `src/modules/notifications/`                                     |
| Administration           | `/admin/pulse` (moderation, communities, statistics, points) | `src/modules/pulse/{moderation,analytics}-*.ts`                  |
| UI components            | —                                                            | `src/components/pulse/`                                          |

Text is in `messages/pt.json` (primary) and `messages/en.json` under `pulse`,
`pulseAdmin`, `recognition`, `events` and `notifications`.

## Data model

One migration, `prisma/migrations/20261116150000_cdm_pulse`, adds:

- `PulsePost`, `PulsePostMedia`, `PulseComment` (one level of replies), `PulseReaction`,
  `PulseMention`, `PulseReport`;
- `PulseGroup`, `PulseGroupMember` (roles ADMIN/MEMBER, status ACTIVE/INVITED/REQUESTED);
- `PulseIdea`, `PulseIdeaAttachment`; `RecognitionCategory`;
- columns on existing tables: `EmployeeProfile.interests`, `RecognitionPost.categoryId/isHighlighted`,
  `Event.groupId`, `EventAttachment.isGallery`, `EventRsvp.attendedAt`, `gamification_points.activityKey`;
- permissions, recognition categories, ten public communities and four scoring rules (seeded in the migration).

Nothing existing was removed or renamed. Posts and comments are soft-deleted;
moderators hide content (kept for review) rather than delete it.

## Security and permissions

The rule of the whole intranet applies: **the UI hides, the server denies.**
Every page, server action and route checks the signed-in employee's
permissions on the server (`requirePermission`, `can`), and every query for
posts and communities starts from the visibility rules in
`src/modules/pulse/access.ts` (the equivalent of row-level policies).

| Permission            | Granted to                             | Allows                                 |
| --------------------- | -------------------------------------- | -------------------------------------- |
| `pulse:view`          | everyone                               | read the feed and public communities   |
| `pulse:post`          | everyone                               | post, comment, react                   |
| `ideas:submit`        | everyone                               | submit ideas                           |
| `pulse:groups_create` | department managers, HR, Communication | create communities                     |
| `pulse:announce`      | Communication                          | announcements, pinning                 |
| `pulse:moderate`      | Communication                          | moderation queue, hide content         |
| `pulse:groups_manage` | Communication                          | every community and its administrators |
| `pulse:analytics`     | HR, Communication                      | statistics and CSV export              |
| `ideas:review`        | HR                                     | review ideas and change their status   |

System administrators hold everything. Roles are edited at `/admin/roles`.

- **Private communities** are invite-only; non-members see neither posts nor
  photos, and a mention never notifies someone who cannot see the post.
- **Anonymous ideas** store no author anywhere (not in the idea, the audit log
  or an upload), earn no points and cannot carry attachments.
- **Media follows content**: `/api/media/[id]` serves a post photo or idea
  attachment only to someone who may see that post or idea.
- **Database**: Supabase row-level security is enabled on every table with no
  policies, so Supabase's public data API reads nothing; the app connects with
  Prisma as the table owner from the server only. No Supabase key reaches the browser.
- **Content**: text is rendered as text (no HTML from users); uploads are
  checked by type and size and stored as WebP (images) or WebM (video).
- **Rate limits**: posts 10/hour, comments 30/10 min, reports 20/day, ideas 5/hour, reactions 60/min.
- **Audit log**: posts, moderation, communities, ideas, categories, attendance,
  points caps and statistics exports.

## Points (CdM Play)

Pulse writes to the CdM Play ledger; there is no second points system.

| Activity                                                 | Rule key                     | Default points | Default daily cap |
| -------------------------------------------------------- | ---------------------------- | -------------: | ----------------: |
| Publishing relevant content (≥ 20 characters or a photo) | `pulse.post`                 |             10 |                 2 |
| Sharing an idea (named)                                  | `pulse.idea`                 |             15 |                 2 |
| Receiving recognition                                    | `pulse.recognition_received` |             10 |                 3 |
| Confirmed event attendance                               | `pulse.event_attended`       |             25 |                 2 |

Point values are CdM Play scoring rules (`/play/admin/rules`); daily caps are
set at `/admin/pulse/points`. Each activity pays once (unique ledger key);
deleting or hiding a post, or withdrawing attendance, writes a reversal.
Likes and comments earn nothing, by design.

## Deployment

No new environment variables. Vercel's `vercel-build` applies pending
migrations (`prisma migrate deploy`); the Pulse migration is already applied
to the current database. Notifications refresh by polling every 60 s while
the tab is visible (no Supabase Realtime).

## Administrator guide

- **Moderation** (`/admin/pulse`): reported posts and comments, most reported
  first. _Ocultar_ hides the content, closes the reports, tells the author
  and takes back a post's points; _Manter_ closes the reports as unfounded.
  Hidden content can be restored from the list below the queue.
- **Communities** (`/admin/pulse/communities`): every community, including
  archived ones, with its administrators; restore archived ones here.
- **Statistics** (`/admin/pulse/analytics`): participation for a date range,
  with CSV export. Departments are compared by participation rate and only
  when they have at least five people. These figures show adoption; they are
  not a measure of anyone's performance.
- **Points** (`/admin/pulse/points`): daily caps per activity.
- **Recognition categories** (`/recognition/categories`) and highlights (on the wall) are for HR.
- **Ideas** are reviewed from _Ideias → Para rever_.

## Tests

- Unit (Vitest): visibility rules, mentions, schemas, community roles, idea
  rules, notification preferences, moderation grouping, statistics range and
  CSV, administration access, points caps.
- End-to-end (Playwright): `e2e/pulse*.spec.ts`. They use throw-away employees
  and delete everything they create, including the notices sent to moderators.
  Run them with the environment loaded (`set -a && source .env && set +a`).

## Known limitations

- The dev database is ~250 ms away from a development machine, so pages and
  tests are slow locally; in production the functions run next to the database.
- The rate limit for ideas and reactions is per server instance (in memory).
- Re-confirming attendance after it was withdrawn pays no points again (the
  ledger key is unique); that is deliberate.
