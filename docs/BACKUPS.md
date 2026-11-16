# Database backups

The Supabase project is on the free plan, which keeps no backups. A GitHub
Actions workflow ([`db-backup.yml`](../.github/workflows/db-backup.yml)) makes
one every day instead.

## What is backed up

- **Every day at 02:00 (Maputo)**, and whenever someone runs it by hand
  (GitHub → Actions → "Daily database backup" → "Run workflow").
- **The whole `public` schema**: every table of the app, including profile
  photos and the media stored in the database, plus the migration history.
- **Not included**: files in Supabase Storage (the `documents` and `media`
  buckets; empty today) and Supabase's own schemas (`auth`, `storage`), which
  the app does not use for its data.
- Each backup is **encrypted** (AES-256, with a passphrase) and kept for **30
  days** as a workflow artifact of the private repository.

## Setting it up (once)

In GitHub → Settings → Secrets and variables → Actions, add two repository
secrets:

| Secret                | Value                                                                                                                               |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `BACKUP_DATABASE_URL` | Supabase → Project → Connect → **Session pooler** connection string (the direct `db.<ref>.supabase.co` host is IPv6-only and fails) |
| `BACKUP_PASSPHRASE`   | A long random passphrase. Store it in the company password manager: **without it, no backup can be opened**                         |

Then run the workflow once by hand and check it ends green.

## Restoring

You need [PostgreSQL 17](https://www.postgresql.org/download/) tools and `gpg`
(`brew install postgresql@17 gnupg` on a Mac).

1. Download the backup: GitHub → Actions → "Daily database backup" → pick a
   run → Artifacts. Unzip it to get `mycornelder-<date>.dump.gpg`.
2. Decrypt it (asks for the passphrase):

   ```bash
   gpg --decrypt --output mycornelder.dump mycornelder-<date>.dump.gpg
   ```

3. **Try it on a local database first** and look around before touching
   production:

   ```bash
   createdb mycornelder_restore
   pg_restore --dbname=mycornelder_restore --no-owner --no-privileges mycornelder.dump
   ```

   `pg_restore` reports `schema "public" already exists` once: that is
   expected and harmless (a new database already has an empty `public`).

4. To restore production, do it in a maintenance window: it **replaces**
   today's data with the backup's. With the Session pooler connection string:

   ```bash
   pg_restore --dbname="<session pooler URL>" --clean --if-exists \
     --no-owner --no-privileges --schema=public mycornelder.dump
   ```

5. Delete the decrypted `mycornelder.dump` when done: it holds every
   employee's data unencrypted.
