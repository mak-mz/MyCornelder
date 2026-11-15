# CdM Play — Participar. Aprender. Conquistar.

The gamification module of MyCornelder. Employees take part in challenges,
earn CdM XP, unlock achievements and follow the leaderboards. CdM Play
administrators publish challenges, validate participation and follow the
results. See ADR-023 in `DECISIONS.md` for the main design decision.

## Where things are

| Area                     | Path                                                                                                                                                       |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Employee pages           | `src/app/(app)/play/` — overview, `challenges`, `leaderboard`, `achievements`, `progress`, `rules`                                                         |
| Administration           | `src/app/(app)/play/admin/` — dashboard, `challenges`, `submissions`, `employees`, `points`, `badges`, `rules`, `reports` (+ `reports/export`), `settings` |
| Business rules (server)  | `src/modules/play/service.ts`, `admin-service.ts`, `ledger.ts`, `sweep.ts`, `notify.ts`                                                                    |
| Read models              | `src/modules/play/queries.ts`, `admin-queries.ts`, `reports.ts`                                                                                            |
| Pure rules (unit-tested) | `levels.ts`, `quiz.ts`, `badges.ts`, `ranking.ts`, `challenge-state.ts`, `schemas.ts`                                                                      |
| Server actions           | `src/modules/play/actions.ts` (employees), `admin-actions.ts`                                                                                              |
| Components               | `src/components/play/`                                                                                                                                     |
| Migration                | `prisma/migrations/20261115200000_cdm_play/migration.sql`                                                                                                  |
| Tests                    | `src/modules/play/*.test.ts`, `e2e/play.spec.ts` (+ `e2e/play-db.ts`)                                                                                      |

## Data model

All tables use the `gamification_` names from the brief (Prisma models `Play*`).

| Table                                              | Purpose                                                                                                                                                         |
| -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `gamification_profiles`                            | One row per employee: cached `totalXp`, current level, leaderboard privacy choice                                                                               |
| `gamification_levels`                              | Configurable levels (seeded: Iniciante 0, Explorador 250, Participante 600, Contribuidor 1000, Embaixador 1800, Campeão CdM 3000)                               |
| `gamification_categories`                          | The 7 seeded challenge categories                                                                                                                               |
| `gamification_scoring_rules`                       | Configurable XP per activity (the 7 activities of the brief)                                                                                                    |
| `gamification_challenges`                          | Challenges: type (quiz, participation, knowledge), scope (individual or department), validation (quiz or approval), dates, XP, limits, cover image, publication |
| `gamification_quiz_questions`                      | Multiple-choice and true/false questions; the correct option stays on the server                                                                                |
| `gamification_quiz_attempts`                       | Every attempt with its score                                                                                                                                    |
| `gamification_participations`                      | One row per employee per challenge (unique), with status, evidence, validator and dates                                                                         |
| `gamification_points`                              | The append-only XP ledger                                                                                                                                       |
| `gamification_badges` / `gamification_user_badges` | Achievements (8 seeded) and who earned them                                                                                                                     |
| `gamification_ranking_publications`                | Months whose ranking was published                                                                                                                              |

The brief's `gamification_quizzes` table is folded into the challenge
(`passingScore`, `maxAttempts`): there is one quiz per challenge. Its
`gamification_audit_logs` table is the existing `AuditLog`, so all audit entries
stay in one place (actions `play.*`, with `targetUserId` in the metadata).
Notifications use the existing system with a new `PLAY` type.

## Security and permissions

There is no supabase-js and there are no RLS policies. The browser never reaches
the database: every read and write runs on the server through Prisma, after the
application's own permission checks. No Supabase key reaches the browser.

| Permission         | Who has it (by default)                                 | Allows                                                                              |
| ------------------ | ------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `play:view`        | Every role with the employee baseline                   | See CdM Play, published challenges, permitted leaderboards, own progress            |
| `play:participate` | Same                                                    | Answer quizzes, register participation                                              |
| `play:validate`    | Recursos Humanos, Administrador de Sistema              | Approve or reject participations                                                    |
| `play:manage`      | Recursos Humanos, Comunicação, Administrador de Sistema | Challenges, badges, levels, scoring rules, bonus XP, corrections, reports, settings |

Administrators change these in **Administração → Funções e permissões**.

Rules enforced on the server (and, where possible, in the database):

- Every page calls `requirePermission`. Every action and service function checks
  the permission again, so a hidden button is never the only protection.
- Employees never send XP amounts. Quizzes are scored on the server against an
  answer key that is never sent to the browser.
- One participation per employee per challenge: a unique constraint
  (`challengeId`, `userId`). Capacity checks and awards run under a row lock on
  the challenge.
- XP is awarded at most once per participation: a unique `participationId` on
  the ledger.
- The ledger is append-only. A trigger (`gamification_points_immutable`) refuses
  any change to amount, employee, source, reason or date. Corrections are new
  `ADJUSTMENT` entries that record the administrator, the reason and the
  corrected entry.
- Nobody validates their own participation or changes their own XP or badges,
  administrators included.
- Evidence photos can only be attached by the person who uploaded them.
- Leaderboards count ledger entries only, so only verified points. Employees can
  hide their name from the individual leaderboard (they still count for their
  department). Administrators can turn either leaderboard off. Reports and
  exports contain aggregates only; quiz scores are visible only to the employee
  and to CdM Play administrators.
- XP never rewards operational speed, fewer incident reports or working outside
  safety procedures. The rules page states this.

If RLS is ever wanted as defence in depth, it can be enabled on the
`gamification_*` tables with policies for the application's database role only;
no code changes are needed.

## Required configuration

None beyond what the intranet already uses.

- The migration needs no extension or Supabase setting.
- English versions of challenges, categories, badges and levels are produced
  automatically when `ANTHROPIC_API_KEY` is set (ADR-022). Without it, content
  stays in Portuguese.
- There is no cron job. "New challenge" and "deadline in 48 hours" notices are
  sent the first time someone opens CdM Play after they become due (ADR-007).

## Deployment

1. `npx prisma migrate deploy` (Vercel's `vercel-build` already runs it), then
   `npx prisma generate`.
2. The migration creates the tables, the constraints and the trigger; inserts the
   four permissions and grants them to the existing roles; and seeds the levels,
   categories, scoring rules and badges.
3. After migrating, restart any running `next dev` server: in development the
   cached Prisma client does not know the new tables until restart.

## Administrator guide

Everything is under **CdM Play → Gestão** (also reachable from the
Administração hub).

- **Desafios → Novo desafio.** Fill in the title, summary, instructions (Markdown;
  for knowledge challenges, the content to learn), category, type and dates.
  Choose a scoring rule, or "Campanha especial" to set the XP by hand. A new
  challenge is a draft. For quizzes, add questions on the challenge page (the
  correct option is chosen there), then **Publicar**. A challenge with a future
  start date is scheduled and announced when it starts. **Encerrar** stops new
  participations. A challenge can only be deleted while nobody has taken part.
- **Validações.** Approve (XP is awarded at once) or reject (a reason is
  required and shown to the employee, who may submit again).
- **Colaboradores.** See one employee's progress, award bonus XP (1–1000, with a
  reason), award a badge by hand, and correct any entry with **Corrigir**.
- **Pontos.** Every ledger entry, filtered by source, with corrections.
- **Conquistas.** Create and edit badges. The criteria are automatic (challenges
  completed, in a category, team challenges, active months, total XP) or manual.
- **Regras e níveis.** XP per activity (changes apply to future awards only) and
  the level ladder (must start at 0 XP).
- **Relatórios.** Participation by department, completion rate per challenge,
  categories and monthly engagement, by period, with an Excel export.
- **Definições.** Leaderboard visibility, and **Publicar classificação** for a
  finished month (notifies every employee once).

## Integration points for later

- Training platforms, HR systems or Porto Saudável can award XP through
  `recordXp` in `src/modules/play/ledger.ts`. Add a new `PlayXpSource` value for
  the source, and give each external activity a stable id so it is only rewarded
  once. Nothing calls an external system today.
- Team challenges count validated participation per department; departments come
  from the existing directory.

## Known limitations

- Quiz questions and their options are not translated to English (they are stored
  as entered).
- The 7 categories are seeded; there is no category editor yet.
- Correcting XP downwards or changing a badge's criteria does not take badges
  away that were already earned.
- Notices that depend on time (new challenge, deadline) wait for the next visit
  to CdM Play, since there is no scheduled job.
