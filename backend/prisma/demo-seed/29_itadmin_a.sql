-- Demo seed — IT Admin (part A) for B3 MACBIS.
-- Tables: it_audit_logs, it_backup_records, it_cleanup_tasks, it_compliance_violations,
--         it_ip_whitelist_entries
-- companyId anchors to core_companies row b3000000-0000-4000-8000-000000000001.
-- Idempotent: clears this company's demo rows first, then re-inserts.
-- Exception: it_audit_logs has NO companyId column — its demo rows are marked with
--   sessionId LIKE 'DEMO-%' and deleted by that predicate.
\set company '''b3000000-0000-4000-8000-000000000001'''

-- Rows below are the anchor company's: inserts that leave out companyId get it
-- from a default set for this load only (dropped again at the end of the file).
ALTER TABLE "it_audit_logs" ALTER COLUMN "companyId" SET DEFAULT 'b3000000-0000-4000-8000-000000000001';

-- ---------------------------------------------------------------------------
-- it_audit_logs — no companyId column; demo rows carry sessionId 'DEMO-...'
-- action/severity are native enum types; userId FK -> it_users(id).
-- ---------------------------------------------------------------------------


DELETE FROM it_audit_logs WHERE "sessionId" LIKE 'DEMO-%';
INSERT INTO it_audit_logs
  ("userId", username, module, action, description, "entityType", "entityId", "entityName",
   "oldValues", "newValues", "changedFields", severity, "ipAddress", "userAgent", "sessionId",
   "requestUrl", "httpMethod", "statusCode", "responseTime", success, "errorMessage",
   "additionalData", location, device, browser, os, tags, "createdAt")
VALUES
  ((SELECT id FROM it_users WHERE username='admin' LIMIT 1),'admin','auth','Login','Successful administrator login',NULL,NULL,NULL,NULL,NULL,NULL,'Low','203.0.113.24','Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) Chrome/128.0','DEMO-sess-0001','/api/auth/login','POST','200','142',true,NULL,'{"mfa":"totp"}','Kochi, IN','Desktop','Chrome','macOS','["auth","login"]','2026-08-28 08:02:11'),
  ((SELECT id FROM it_users WHERE username='admin' LIMIT 1),'admin','it-admin','Update','Changed SMTP relay host in email settings','SystemConfig','smtp.host','Email Settings','{"host":"smtp.old-relay.local"}','{"host":"smtp.zeptomail.in"}','["host"]','Medium','203.0.113.24','Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) Chrome/128.0','DEMO-sess-0001','/api/it-admin/system-configs/smtp.host','PUT','200','96',true,NULL,NULL,'Kochi, IN','Desktop','Chrome','macOS','["config","email"]','2026-08-28 08:15:47'),
  (NULL,'jthomas','auth','Login Failed','Failed login attempt — invalid password (3rd attempt)',NULL,NULL,NULL,NULL,NULL,NULL,'High','198.51.100.77','Mozilla/5.0 (Windows NT 10.0; Win64; x64) Edge/127.0','DEMO-sess-0002','/api/auth/login','POST','401','88',false,'Invalid credentials','{"attempt":3,"lockoutIn":2}','Chennai, IN','Desktop','Edge','Windows','["auth","security"]','2026-08-30 22:41:03'),
  ((SELECT id FROM it_users WHERE username='admin' LIMIT 1),'admin','it-admin','Unlock','Unlocked user account after failed-login lockout','User','u-jthomas','Joseph Thomas',NULL,'{"status":"active"}','["status"]','Medium','203.0.113.24','Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) Chrome/128.0','DEMO-sess-0003','/api/it-admin/users/u-jthomas/unlock','POST','200','110',true,NULL,NULL,'Kochi, IN','Desktop','Chrome','macOS','["user","unlock"]','2026-08-31 09:05:29'),
  ((SELECT id FROM it_users WHERE username='admin' LIMIT 1),'admin','hr','Export','Exported employee master to Excel (20 records)','Dataset','hr_employees','Employee Master',NULL,NULL,NULL,'Medium','203.0.113.24','Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) Chrome/128.0','DEMO-sess-0003','/api/it-admin/exports/run','POST','200','1840',true,NULL,'{"format":"excel","rows":20}','Kochi, IN','Desktop','Chrome','macOS','["export","hr"]','2026-09-01 11:32:54'),
  ((SELECT id FROM it_users WHERE username='admin' LIMIT 1),'admin','it-admin','Create','Added IP range 10.20.0.0/24 to whitelist','IpWhitelistEntry','wl-branch-blr','Bengaluru Branch Range',NULL,'{"ipAddress":"10.20.0.0/24","status":"Active"}','["ipAddress","status"]','Medium','203.0.113.24','Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) Chrome/128.0','DEMO-sess-0004','/api/it-admin/security/ip-whitelist','POST','201','75',true,NULL,NULL,'Kochi, IN','Desktop','Chrome','macOS','["security","network"]','2026-09-02 15:18:36'),
  ((SELECT id FROM it_users WHERE username='admin' LIMIT 1),'admin','finance','View','Viewed trial balance report for FY26 Q1','Report','trial-balance','Trial Balance',NULL,NULL,NULL,'Low','203.0.113.24','Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) Chrome/128.0','DEMO-sess-0004','/api/finance/reports/trial-balance','GET','200','620',true,NULL,'{"period":"2026-Q1"}','Kochi, IN','Desktop','Chrome','macOS','["report","finance"]','2026-09-03 10:07:12'),
  ((SELECT id FROM it_users WHERE username='admin' LIMIT 1),'admin','it-admin','Custom','Nightly backup completed and verified','BackupRecord','bkp-2026-09-04','Nightly Full Backup',NULL,NULL,NULL,'Low','127.0.0.1','node-cron/3.0','DEMO-sess-sys','/api/it-admin/backups','POST','200','412',true,NULL,'{"size":"9.2 GB","target":"s3"}','Data Center','Server','N/A','Linux','["backup","automated"]','2026-09-04 02:31:40'),
  ((SELECT id FROM it_users WHERE username='admin' LIMIT 1),'admin','it-admin','Update','Deactivated legacy Tally sync (v1) integration','IntegrationConfig','int-tally-v1','Tally ERP 9 Sync','{"status":"active"}','{"status":"inactive"}','["status"]','Medium','203.0.113.24','Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) Chrome/128.0','DEMO-sess-0005','/api/it-admin/integrations/int-tally-v1','PUT','200','132',true,NULL,NULL,'Kochi, IN','Desktop','Chrome','macOS','["integration","config"]','2026-09-05 16:44:08'),
  (NULL,'system','it-admin','Custom','Nightly backup FAILED — S3 connection timeout',NULL,NULL,NULL,NULL,NULL,NULL,'Critical','127.0.0.1','node-cron/3.0','DEMO-sess-sys','/api/it-admin/backups','POST','500','30012',false,'ETIMEDOUT: connect to s3.ap-south-1.amazonaws.com','{"retryScheduled":true}','Data Center','Server','N/A','Linux','["backup","failure"]','2026-09-06 02:30:55'),
  ((SELECT id FROM it_users WHERE username='admin' LIMIT 1),'admin','it-admin','Password Change','Administrator rotated own password per 90-day policy',NULL,NULL,NULL,NULL,NULL,NULL,'Medium','203.0.113.24','Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) Chrome/128.0','DEMO-sess-0006','/api/auth/change-password','POST','200','204',true,NULL,NULL,'Kochi, IN','Desktop','Chrome','macOS','["auth","password"]','2026-09-08 09:12:26'),
  ((SELECT id FROM it_users WHERE username='admin' LIMIT 1),'admin','auth','Logout','Administrator logged out',NULL,NULL,NULL,NULL,NULL,NULL,'Low','203.0.113.24','Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) Chrome/128.0','DEMO-sess-0006','/api/auth/logout','POST','200','54',true,NULL,NULL,'Kochi, IN','Desktop','Chrome','macOS','["auth","logout"]','2026-09-08 18:30:02');


-- ---------------------------------------------------------------------------
-- it_backup_records — nightly S3 backups for the last two weeks (one failure)
-- ---------------------------------------------------------------------------
DELETE FROM it_backup_records WHERE "companyId" = :company;
INSERT INTO it_backup_records
  ("companyId", name, type, status, size, location, "startedAt", "completedAt", duration, automated, "createdBy", "createdAt", "updatedAt")
VALUES
  (:company,'Nightly Full Backup 2026-08-28','full','completed','9.1 GB','s3://OptiForge-backups/nightly','2026-08-28 02:30','2026-08-28 02:54','24m 12s',true,'system','2026-08-28 02:54:12','2026-08-28 02:54:12'),
  (:company,'Nightly Full Backup 2026-08-29','full','completed','9.1 GB','s3://OptiForge-backups/nightly','2026-08-29 02:30','2026-08-29 02:53','23m 41s',true,'system','2026-08-29 02:53:41','2026-08-29 02:53:41'),
  (:company,'Nightly Full Backup 2026-08-30','full','completed','9.2 GB','s3://OptiForge-backups/nightly','2026-08-30 02:30','2026-08-30 02:55','25m 02s',true,'system','2026-08-30 02:55:02','2026-08-30 02:55:02'),
  (:company,'Nightly Full Backup 2026-08-31','full','completed','9.2 GB','s3://OptiForge-backups/nightly','2026-08-31 02:30','2026-08-31 02:54','24m 30s',true,'system','2026-08-31 02:54:30','2026-08-31 02:54:30'),
  (:company,'Nightly Full Backup 2026-09-01','full','completed','9.2 GB','s3://OptiForge-backups/nightly','2026-09-01 02:30','2026-09-01 02:56','26m 08s',true,'system','2026-09-01 02:56:08','2026-09-01 02:56:08'),
  (:company,'Nightly Full Backup 2026-09-02','full','completed','9.3 GB','s3://OptiForge-backups/nightly','2026-09-02 02:30','2026-09-02 02:55','25m 17s',true,'system','2026-09-02 02:55:17','2026-09-02 02:55:17'),
  (:company,'Nightly Full Backup 2026-09-03','full','completed','9.3 GB','s3://OptiForge-backups/nightly','2026-09-03 02:30','2026-09-03 02:54','24m 55s',true,'system','2026-09-03 02:54:55','2026-09-03 02:54:55'),
  (:company,'Nightly Full Backup 2026-09-04','full','completed','9.2 GB','s3://OptiForge-backups/nightly','2026-09-04 02:30','2026-09-04 02:31','1m 40s',true,'system','2026-09-04 02:31:40','2026-09-04 02:31:40'),
  (:company,'Nightly Full Backup 2026-09-05','full','completed','9.4 GB','s3://OptiForge-backups/nightly','2026-09-05 02:30','2026-09-05 02:57','27m 03s',true,'system','2026-09-05 02:57:03','2026-09-05 02:57:03'),
  (:company,'Nightly Full Backup 2026-09-06','full','failed',NULL,'s3://OptiForge-backups/nightly','2026-09-06 02:30','2026-09-06 02:30','30s (timeout)',true,'system','2026-09-06 02:30:55','2026-09-06 02:30:55'),
  (:company,'Retry Full Backup 2026-09-06','full','completed','9.4 GB','s3://OptiForge-backups/nightly','2026-09-06 06:15','2026-09-06 06:41','26m 22s',false,'admin','2026-09-06 06:41:22','2026-09-06 06:41:22'),
  (:company,'Nightly Full Backup 2026-09-07','full','completed','9.4 GB','s3://OptiForge-backups/nightly','2026-09-07 02:30','2026-09-07 02:56','26m 40s',true,'system','2026-09-07 02:56:40','2026-09-07 02:56:40'),
  (:company,'Nightly Full Backup 2026-09-08','full','completed','9.5 GB','s3://OptiForge-backups/nightly','2026-09-08 02:30','2026-09-08 02:57','27m 11s',true,'system','2026-09-08 02:57:11','2026-09-08 02:57:11'),
  (:company,'Nightly Full Backup 2026-09-09','full','completed','9.5 GB','s3://OptiForge-backups/nightly','2026-09-09 02:30','2026-09-09 02:58','28m 05s',true,'system','2026-09-09 02:58:05','2026-09-09 02:58:05'),
  (:company,'Nightly Full Backup 2026-09-10','full','completed','9.5 GB','s3://OptiForge-backups/nightly','2026-09-10 02:30','2026-09-10 02:57','27m 30s',true,'system','2026-09-10 02:57:30','2026-09-10 02:57:30'),
  (:company,'Pre-Upgrade Snapshot v2.4','full','completed','9.0 GB','s3://OptiForge-backups/adhoc','2026-08-15 21:00','2026-08-15 21:26','26m 18s',false,'admin','2026-08-15 21:26:18','2026-08-15 21:26:18');

-- ---------------------------------------------------------------------------
-- it_cleanup_tasks
-- ---------------------------------------------------------------------------
DELETE FROM it_cleanup_tasks WHERE "companyId" = :company;
INSERT INTO it_cleanup_tasks
  ("companyId", name, description, category, impact, "estimatedSpace", "recordCount", automated, enabled,
   "lastRunAt", "recordsAffected", "createdAt", "updatedAt")
VALUES
  (:company,'Purge Audit Logs > 12 Months','Delete audit log entries older than the 12-month retention window.','logs','low','1.8 GB',245000,true,true,'2026-09-01 03:10:00',18240,'2025-10-06 10:30:00','2026-09-01 03:10:00'),
  (:company,'Clear API Request Logs','Truncate raw API request/response logs older than 90 days.','logs','low','950 MB',612000,true,true,'2026-09-07 03:15:00',88400,'2025-10-06 10:32:00','2026-09-07 03:15:00'),
  (:company,'Remove Temp Export Files','Delete generated export files (CSV/Excel/PDF) older than 30 days.','temp','low','2.4 GB',1830,true,true,'2026-09-08 03:20:00',214,'2025-10-06 10:35:00','2026-09-08 03:20:00'),
  (:company,'Clean Orphaned Attachments','Remove document attachments whose parent records were deleted.','orphaned','medium','620 MB',412,false,true,'2026-08-20 15:00:00',97,'2025-11-14 09:00:00','2026-08-20 15:00:00'),
  (:company,'Deduplicate CRM Leads','Merge duplicate leads matched on email + phone signature.','duplicates','high','12 MB',86,false,true,'2026-07-29 11:45:00',31,'2025-12-03 14:20:00','2026-07-29 11:45:00'),
  (:company,'Archive Closed Work Orders','Move work orders closed > 24 months to the archive partition.','archived','medium','3.1 GB',5240,true,true,'2026-09-01 04:00:00',420,'2026-01-08 10:10:00','2026-09-01 04:00:00'),
  (:company,'Expire Stale Draft Quotations','Delete draft quotations untouched for over 180 days.','archived','medium','45 MB',134,false,false,NULL,0,'2026-02-19 16:30:00','2026-02-19 16:30:00'),
  (:company,'Vacuum Session Store','Reclaim space from the expired-session table after hourly purges.','temp','low','300 MB',0,true,true,'2026-09-10 05:00:00',0,'2025-10-06 10:40:00','2026-09-10 05:00:00');

-- ---------------------------------------------------------------------------
-- it_compliance_violations
-- ---------------------------------------------------------------------------
DELETE FROM it_compliance_violations WHERE "companyId" = :company;
INSERT INTO it_compliance_violations
  ("companyId", "requirementId", category, requirement, description, severity, status,
   "affectedEntity", "detectedBy", "assignedTo", "detectedAt", "dueDate", "resolvedAt", "createdAt", "updatedAt")
VALUES
  (:company,NULL,'ISO 27001','Access Control','3 users hold both maker and checker roles in Finance, violating segregation of duties.','High','In Progress','Finance module role assignments','Quarterly access review','IT Security Team','2026-07-15 10:00:00','2026-09-30 00:00:00',NULL,'2026-07-15 10:05:00','2026-08-12 14:30:00'),
  (:company,NULL,'ISO 27001','Access Control','5 dormant accounts (no login > 90 days) still enabled with active permissions.','Medium','Resolved','it_users dormant accounts','Automated access scan','IT Security Team','2026-05-20 09:30:00','2026-06-30 00:00:00','2026-06-18 16:20:00','2026-05-20 09:35:00','2026-06-18 16:20:00'),
  (:company,NULL,'GDPR','Data Protection','Employee PII exported to Excel without masking by a non-privileged user.','High','Resolved','HR export pipeline','Audit log review','Data Protection Officer','2026-04-10 11:15:00','2026-05-10 00:00:00','2026-04-28 10:00:00','2026-04-10 11:20:00','2026-04-28 10:00:00'),
  (:company,NULL,'GDPR','Right to Access','One data-subject access request exceeded the 30-day SLA (took 34 days).','Medium','Resolved','DSAR ticket #DSAR-2026-004','Compliance monthly review','Data Protection Officer','2026-03-05 14:00:00','2026-04-05 00:00:00','2026-03-22 12:40:00','2026-03-05 14:05:00','2026-03-22 12:40:00'),
  (:company,NULL,'SOC 2','Incident Response','Backup failure on 2026-09-06 was not escalated within the documented 15-minute SLA.','High','Open','Backup escalation runbook','Post-incident review','IT Operations','2026-09-06 09:00:00','2026-10-06 00:00:00',NULL,'2026-09-06 09:10:00','2026-09-06 09:10:00'),
  (:company,NULL,'ISO 27001','Encryption','Legacy Tally v1 sync channel transferred vouchers over plain HTTP.','Critical','Resolved','Tally ERP 9 integration','Network security scan','IT Security Team','2026-08-28 16:30:00','2026-09-15 00:00:00','2026-09-05 16:44:00','2026-08-28 16:35:00','2026-09-05 16:44:00'),
  (:company,NULL,'PCI DSS','Payment Security','Payment-gateway webhook secret unchanged for over 12 months.','Low','In Progress','Payment webhook configuration','Annual PCI self-assessment','Finance Security','2026-08-01 10:45:00','2026-10-31 00:00:00',NULL,'2026-08-01 10:50:00','2026-08-25 09:15:00');


-- ---------------------------------------------------------------------------
-- it_ip_whitelist_entries
-- Inactive: these are invented addresses, and one active entry would keep every
-- user who is not a system admin from signing in from anywhere else.
-- ---------------------------------------------------------------------------
DELETE FROM it_ip_whitelist_entries WHERE "companyId" = :company;
INSERT INTO it_ip_whitelist_entries
  ("companyId", "ipAddress", type, description, category, "addedBy", "addedDate", "lastAccess",
   "accessCount", status, "expiresAt", "createdAt", "updatedAt")
VALUES
  (:company,'203.0.113.24','Single','Head office static IP — admin console access.','Office','admin','2025-10-02','2026-09-10 07:00',18420,'Inactive',NULL,'2025-10-02 09:00:00','2026-09-10 07:00:00'),
  (:company,'203.0.113.0/28','Range','Head office network range (Kochi).','Office','admin','2025-10-02','2026-09-10 08:15',96240,'Inactive',NULL,'2025-10-02 09:05:00','2026-09-10 08:15:00'),
  (:company,'10.20.0.0/24','Range','Bengaluru branch office LAN.','Branch','admin','2026-09-02','2026-09-09 18:40',3120,'Inactive',NULL,'2026-09-02 15:18:00','2026-09-09 18:40:00'),
  (:company,'198.51.100.140','Single','Factory floor kiosk — production terminal.','Factory','admin','2025-10-20','2026-09-10 06:30',45210,'Inactive',NULL,'2025-10-20 10:30:00','2026-09-10 06:30:00'),
  (:company,'192.0.2.55','Single','External auditor VPN endpoint (fiscal-year audit).','Vendor','admin','2026-03-25','2026-04-18 17:00',312,'Expired','2026-04-30','2026-03-25 09:45:00','2026-05-01 00:00:00'),
  (:company,'192.0.2.88','Single','Tally bridge server (on-prem) calling voucher APIs.','Integration','admin','2025-10-25','2026-09-10 06:00',88760,'Inactive',NULL,'2025-10-25 12:10:00','2026-09-10 06:00:00'),
  (:company,'198.51.100.200','Single','IT support vendor remote-maintenance window.','Vendor','admin','2026-08-18','2026-08-30 21:00',145,'Inactive','2026-09-30','2026-08-18 11:00:00','2026-08-30 21:00:00'),
  (:company,'203.0.113.99','Single','MD home office for after-hours approvals.','Remote','admin','2025-12-01','2026-09-07 22:10',1480,'Inactive',NULL,'2025-12-01 16:20:00','2026-09-07 22:10:00');

-- Restore the schema (no default company).
ALTER TABLE "it_audit_logs" ALTER COLUMN "companyId" DROP DEFAULT;

