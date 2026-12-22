-- Demo seed — IT Admin (part B) for B3 MACBIS.
-- Tables: it_password_history, it_security_alerts, it_webhook_endpoints
-- companyId anchors to core_companies row b3000000-0000-4000-8000-000000000001.
-- Idempotent: clears this company's demo rows first, then re-inserts.
--   * companyId-scoped tables delete by "companyId" = :company
--   * it_password_history deletes by metadata->>'seed' = 'demo'
\set company '''b3000000-0000-4000-8000-000000000001'''

-- Resolve the seeded IT admin user (the first system admin, whatever its username).
SELECT id AS admin_id FROM it_users WHERE "isSystemAdmin" = true ORDER BY "createdAt" LIMIT 1 \gset


-- ---------------------------------------------------------------------------
-- it_password_history — change trail for the admin user (FK → it_users)
-- ---------------------------------------------------------------------------
DELETE FROM it_password_history WHERE metadata->>'seed' = 'demo';
INSERT INTO it_password_history
  ("userId", "passwordHash", "changeReason", "changedByIp", "changedBy", "isTemporary", metadata, "createdAt")
VALUES
  (:'admin_id','$2b$10$DEMOxxhash0000000000000000000000000000000000000001','First Login','10.20.1.15','admin',false,'{"seed":"demo","device":"Chrome / macOS"}','2025-10-01 09:12:00'),
  (:'admin_id','$2b$10$DEMOxxhash0000000000000000000000000000000000000002','User Initiated','10.20.1.15','admin',false,'{"seed":"demo","device":"Chrome / macOS"}','2026-01-04 10:05:00'),
  (:'admin_id','$2b$10$DEMOxxhash0000000000000000000000000000000000000003','Password Expired','10.20.1.22','admin',false,'{"seed":"demo","device":"Edge / Windows"}','2026-04-06 08:47:00'),
  (:'admin_id','$2b$10$DEMOxxhash0000000000000000000000000000000000000004','Security Policy','10.20.1.15','admin',false,'{"seed":"demo","device":"Chrome / macOS","policy":"Password Complexity"}','2026-07-07 09:30:00');


-- ---------------------------------------------------------------------------
-- it_security_alerts
-- ---------------------------------------------------------------------------
DELETE FROM it_security_alerts WHERE "companyId" = :company;
INSERT INTO it_security_alerts
  ("companyId", type, severity, title, description, timestamp, source, "ipAddress", "userId", "userName", status, "actionTaken", "assignedTo", "createdAt", "updatedAt")
VALUES
  (:company,'failed_login','high','Repeated failed logins for vikram.singh','4 failed login attempts within 8 minutes from an external IP.','2026-09-09 22:40','auth-service','203.0.113.44','EMP0004','Vikram Singh','investigating',NULL,'Deepak Joshi','2026-09-09 22:41:00','2026-09-10 08:10:00'),
  (:company,'data_export','medium','Unusual after-hours bulk export','12,400 customer rows exported at 21:08 IST, outside business hours.','2026-09-05 21:08','audit-service','10.20.3.61','EMP0008','Kiran Reddy','investigating','User contacted; export justification requested','Rajesh Kumar','2026-09-05 21:12:00','2026-09-08 11:30:00'),
  (:company,'account_lockout','medium','Account locked: suresh.patel','Account locked after 5 consecutive failed attempts.','2026-08-21 10:22','auth-service','10.20.2.34','EMP0005','Suresh Patel','resolved','Password reset issued after identity verification','Deepak Joshi','2026-08-21 10:23:00','2026-08-21 11:05:00'),
  (:company,'new_device','low','New device sign-in for priya.sharma','First sign-in from a new Windows device in Pune.','2026-08-11 09:14','auth-service','10.30.1.88','EMP0002','Priya Sharma','resolved','Confirmed by user as company laptop','Deepak Joshi','2026-08-11 09:15:00','2026-08-11 12:40:00'),
  (:company,'suspicious_activity','critical','Login attempt from blocked geography','Sign-in attempt for admin account from an IP geolocated outside allowed regions.','2026-07-30 03:47','firewall','198.51.100.23','26c8cce0-f215-4ebc-b887-db7d48547802','admin','resolved','IP blocked at perimeter; credentials rotated','Rajesh Kumar','2026-07-30 03:48:00','2026-07-30 10:20:00'),
  (:company,'privilege_change','medium','Role elevation for deepak.joshi','User granted IT Support role with user-management permissions.','2026-01-05 09:05','iam-service','10.20.1.15','EMP0009','Deepak Joshi','resolved','Approved change request CHG-2026-0009','Rajesh Kumar','2026-01-05 09:06:00','2026-01-05 15:00:00'),
  (:company,'failed_login','low','Single failed login for meera.nair','One failed attempt followed by successful login.','2026-06-17 08:59','auth-service','10.20.2.71','EMP0006','Meera Nair','dismissed','Typo confirmed; no action needed','Deepak Joshi','2026-06-17 09:00:00','2026-06-17 09:30:00'),
  (:company,'policy_violation','high','Password shared via support ticket','Plaintext password detected in support ticket body; scrubbed automatically.','2026-05-22 14:37','dlp-scanner','10.20.3.12','EMP0011','Sunita Rao','resolved','Password force-reset; user re-briefed on policy','Rajesh Kumar','2026-05-22 14:38:00','2026-05-23 09:10:00');


-- ---------------------------------------------------------------------------
-- it_webhook_endpoints
-- ---------------------------------------------------------------------------
DELETE FROM it_webhook_endpoints WHERE "companyId" = :company;
INSERT INTO it_webhook_endpoints
  ("companyId", name, url, events, status, secret, "lastTriggered", "successCount", "failureCount", "createdAt", "updatedAt")
VALUES
  (:company,'Slack Ops Channel','https://hooks.slack.com/services/T00B3/DEMO/ops','system.server.critical,job.backup.failed','failing','whsec_DEMO_slack_ops_001','2026-08-28 14:33',412,15,'2025-10-03 10:00:00','2026-08-28 14:35:00'),
  (:company,'Security SIEM Feed','https://hooks.b3macbis.internal/security','security.login.failed,security.alert.created,data.export.bulk','active','whsec_DEMO_siem_002','2026-09-09 22:41',1874,6,'2025-10-02 09:50:00','2026-09-09 22:41:30'),
  (:company,'Finance ERP Bridge','https://finance-bridge.b3macbis.internal/webhooks/erp','finance.invoice.created,finance.payment.received','active','whsec_DEMO_finbridge_003','2026-09-10 09:02',3260,22,'2025-11-05 11:30:00','2026-09-10 09:02:15'),
  (:company,'Customer Portal Sync','https://portal.b3macbis.com/api/webhooks/orders','sales.order.confirmed,logistics.dispatch.created','active','whsec_DEMO_portal_004','2026-09-09 16:44',982,4,'2026-01-20 10:00:00','2026-09-09 16:44:20'),
  (:company,'MS Teams IT Alerts','https://outlook.office.com/webhook/DEMO-teams-it','system.disk.threshold,license.expiry.approaching','paused','whsec_DEMO_teams_005','2026-07-14 05:41',156,2,'2026-02-12 09:20:00','2026-08-14 15:05:00'),
  (:company,'Uptime Status Page','https://status.b3macbis.com/api/ingest','system.server.critical,system.server.recovered','active','whsec_DEMO_status_006','2026-09-10 07:57',5241,11,'2026-03-01 08:00:00','2026-09-10 07:57:40');

