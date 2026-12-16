# Backup, restore and disaster recovery

## Targets

| | Target | How |
|---|---|---|
| RPO (data you can lose) | 5 minutes | continuous WAL archiving / point-in-time recovery (PITR) on the database, versioned object storage |
| RTO (time to be back) | 2 hours | restore to a new server from PITR, redeploy the same images, repoint |
| Retention | 35 days PITR, 12 monthly logical dumps | managed-service settings below; dumps for audits and for moving hosts |

Agree the numbers per customer contract; these are the defaults this guide is
built around.

## What to back up

| Data | Where | Notes |
|---|---|---|
| Everything business-related | PostgreSQL | All companies, ledgers, documents, the audit trail (`audit_events`), queues that must survive (`ledger_posting_outbox`, `stock_movement_outbox`, `job_outbox`) and number counters (`document_sequences`). One database, so one consistent backup covers every company. |
| Uploaded files | S3 bucket, or the `uploads/` volume | Rows hold the storage key; the bytes live here. |
| `MFA_ENCRYPTION_KEY` | secret store | Without the same key, restored two-factor secrets can't be read and every user must enrol again. Keep a copy outside the platform (password manager or sealed vault entry). |
| Other secrets | secret store | `JWT_*` can be regenerated (everyone signs in again); database, Redis, S3 and SMTP credentials can be reissued. |
| Redis | nothing | Only queued background jobs. Jobs parked while Redis was down are in `job_outbox` (in the database). Jobs already handed to a Redis that is lost are gone. They are notifications, reminders and workflow steps, so after losing Redis ask users to check their pending approvals and reminders. |

## Setting it up

### Azure Database for PostgreSQL (Flexible Server)

- Backup retention: 35 days (in the server's backup settings). Backups and WAL
  are automatic; PITR restores to any second in that window.
- Production: zone-redundant high availability, and geo-redundant backup
  storage (chosen when the server is created) for a region loss.
- Files: S3-compatible store with versioning, or Azure Files snapshots for
  an `uploads/` share.

### AWS RDS for PostgreSQL

- Automated backups: retention 35 days, PITR on (default with retention > 0).
- Multi-AZ for production; cross-region automated backup replication (or
  AWS Backup copy rules) for a region loss.
- S3: versioning on, lifecycle rule keeping non-current versions 35 days,
  cross-region replication for a region loss.

### On-prem / docker-compose

- Physical + WAL: [pgBackRest](https://pgbackrest.org) (or WAL-G) with a full
  backup weekly, differentials daily and `archive_command` shipping WAL to
  off-site object storage. This is what gives the 5-minute RPO.
- Logical: nightly `pg_dump`, kept 30 days, copied off the host:

  ```bash
  pg_dump --format=custom --no-owner --file "erp-$(date +%F).dump" "$DATABASE_URL"
  ```

- Files: back up the `uploads-data` volume (or MinIO bucket) **after** the
  database dump, so every file a row points to is included (newer files are
  harmless orphans).

### Logical dumps on managed services

Take one monthly (and before every release that has a data migration) with
the command above from a machine with `pg_dump` 16, and keep it for 12
months in versioned storage in another region or account.

## Restoring

### A. Point-in-time (wrong update, deleted data, lost server)

1. Stop writes: scale the backend to 0 (the frontend can stay up).
2. Restore the database to a **new** server at the chosen time
   (Azure: *Restore*; RDS: *Restore to point in time*; pgBackRest:
   `pgbackrest restore --type=time --target="2026-12-16 09:41:00+00"`).
3. Point `DB_HOST` / `DATABASE_URL` at it.
4. Check migrations against the image you will run:
   `npm run migration:status:dist`. Everything should show `[X]`. If the
   image is newer than the backup, run `npm run migration:run:dist`.
5. Files: if objects were deleted or overwritten, restore those versions
   (S3 versioning) or the `uploads` backup from the same time.
6. Start the backend. Wait for `GET /api/v1/health/ready`.
7. Check: sign in, open the latest documents of two companies, look at
   `GET /api/v1/finance/ledger-outbox?status=FAILED` and
   `GET /api/v1/admin/jobs`. Pending outbox rows from before the restore
   point are processed on their own.
8. Write down what was lost (from the restore point to the incident) and
   tell the affected companies.

### B. From a logical dump (moving hosts, audits, a lost region without PITR)

```bash
createdb erp_restored                      # on the target server
pg_restore --no-owner --exit-on-error --jobs 4 --dbname "$TARGET_URL" erp-2026-12-16.dump
```

Then steps 3–8 above. `--exit-on-error` makes any statement PostgreSQL can't
replay stop the restore instead of leaving a half-restored database.

### Restoring one company

Not supported by tooling. Restore the whole database to a scratch server
and copy that company's rows (`companyId` = its id) across by hand, with the
application stopped for that company. Plan for it as a manual, reviewed
operation.

## Drills

A backup nobody has restored is a hope. Twice a year, and after any change
to the database layer:

1. Restore last night's backup (or a PITR to one hour ago) to a scratch server.
2. Run steps 3, 4 and 6 of A against it with a scratch backend.
3. Record the time taken against the RTO, and any step that didn't work.

The automated test `test/integration/backup-restore.pg.spec.ts` migrates an
empty database, dumps it with `pg_dump --format=custom` and restores it with
`--exit-on-error`. It caught a real problem: PostgreSQL 16 can't restore a
column declared `format json` (pg_dump leaves the name unquoted), which made
every dump of this schema unrestorable until migration
`1797406000000-RestorableReportFormat` changed it to `jsonb`. Keep that test
passing.

Last drill: 2026-12-16, local PostgreSQL 16.15, logical dump of a freshly
migrated database with sample data. Dump 0.5 s, restore 2.7 s, row counts
identical, no pending migrations.
