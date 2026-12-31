# Demo Seed Files

Idempotent SQL seed files for the B3 MACBIS demo dataset. They run on a freshly
migrated database:

```bash
cd backend
export $(grep -E '^DATABASE_URL' .env | sed 's/"//g')

# 1. Schema
npm run migration:run

# 2. Anchor company (B3 MACBIS)
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -1 -f prisma/demo-seed/00_company.sql

# 3. Start the backend once with SEED_DEMO_DATA=true (and INITIAL_ADMIN_PASSWORD
#    set), wait for it to come up, then stop it. Company provisioning creates the
#    admin user and the masters the files below read: items, warehouses,
#    locations, chart of accounts, ...

# 4. Demo data, one transaction per file
for f in prisma/demo-seed/[0-9]*.sql; do
  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -1 -f "$f"
done
```

Run each file with `-1`: files that write tables whose `companyId` (or Prisma
text `id`) the inserts leave out set a column default for the load and drop it
again at the end of the file, so a file must not stop half way. Rows land in the
anchor company. Some header notes still say a table has no `companyId`: those
tables gained the column later, and the delete keys the notes describe still
apply.

Every file except 47, 48 and 51 deletes only its own rows before re-inserting (markers: `DEMO-`-prefixed
document numbers, `@demo-seed.b3macbis.com` emails, `createdBy='demo-seed'`, or
anchor-company scoping) — safe to re-run, never touches non-demo rows.

Anchor company: `b3000000-0000-4000-8000-000000000001` (B3 MACBIS, core_companies).
Timeline: 2025-10-01 → 2026-09-10.

| File | Domain |
|---|---|
| 00 | Anchor company (core_companies) |
| 01 | CRM customers + first leads |
| 02 | CRM 12-month lead history (feeds derived opportunities) |
| 03 | Sales quotations + items |
| 04 | Production work orders + items |
| 05 | Inventory stock entries + lines |
| 06 | Procurement PR → PO → GR chain |
| 07 | Finance AR invoices, payments, allocations (mirrors into sales_invoices) |
| 08 | Balanced journal entries (+ FY2026-27 periods) |
| 09–11 | HR (103 tables: assets, attendance, payroll, leave, performance, safety, training, …) |
| 12 | CRM extended (campaigns, tasks, activities, territories, …) |
| 13–14 | Finance extended (banking, budgets, GL, GST/TDS, fixed assets, …) |
| 15 | Support (agents, categories, KB, SLA config, …) |
| 16 | Sales extended (targets, price lists, promotions, handovers, …) |
| 17–19 | Production (74 tables: BOMs, OEE, MRP, lines, shifts, routings, sustainability, …) |
| 20–22 | Project management (68 tables: installs, dispatch, EV, WBS, site data, …) |
| 23–24 | Procurement extended (inspections, RFQs, supplier portal, AP invoices, …) |
| 25–26 | CPQ (58 tables: products, quotes, pricing, approvals, contracts, …) |
| 27–28 | Estimation (BOQs, cost estimates, rate cards, pricing, …) |
| 29–30 | IT admin (backups, audit, notifications, security, monitoring, …) |
| 31 | Inventory extended (transfers, adjustments, cycle counts, balances reconciled to stock entries) |
| 32 | Prisma-only tables (geo masters, sales orders/items, payroll loans, ITIL, …) |
| 33 | Workflow (instances, builder graphs, quality gates, order tracking, …) |
| 34 | Quality + Logistics (inspections → NCR → CAPA chain; shipments + tracking) |
| 35 | After-sales + Project (complaints, spares, KB; BOQs, surveys, approvals) |
| 36 | Collaboration, accounts, reports, portal, IoT, attachments |
| 37 | FK-deferred stragglers (asset depreciation/maintenance, reconciliation matches) |
| 46 | Named demo users and their roles |
| 47 | Sample records for the 212 tables the other files leave empty (masters, HR, payroll, logistics, after-sales, support, …). Fixed ids, `ON CONFLICT DO NOTHING`, dates relative to the load day: a re-run adds what is missing and keeps edits |
| 48 | 66 approvals of the last quarter with their steps, for the workflow overview, SLA and delay screens. Fixed ids, `ON CONFLICT DO NOTHING`, dates relative to the load day |
| 49 | Relabels the sample records of the other files from USD to INR (amounts unchanged) and keeps the old currency in `app_documents`; `undo_49_rupee_sample_records.sql` reverses it |
| 50 | One PF UAN record per demo employee, for the UAN management screen. Skips employees that have one |
| 51 | Records for the screens that opened empty with 01–50 loaded: statuses, periods and tabs no other file covers (workflow rules, HR, sales, CRM, CPQ, estimation, after-sales, support, inventory, logistics, projects, finance, IT). Fixed ids, `ON CONFLICT DO NOTHING`, dates relative to the load day; also corrects a few sample rows stored in a shape the screens no longer read |
| 52 | Makes the finance books tally: enters in the ledger the posted journals, invoices, payments and supplier bills that had no entry, links the bank accounts to their ledgers and sets opening balances. Skips documents that have a voucher, and opening balances once any is set |
| 53 | A full workflow inbox for the administrators: about 50 approvals each, on records of the other files (requisitions, orders, bills, quotations, leave, expenses, …), waiting, decided or raised by them. Fixed ids, `ON CONFLICT DO NOTHING`, dates relative to the load day |
| 54 | Corrects sample records that linked to pages or files that do not exist, and gives the six custom CRM reports definitions the report builder can read. Removes no record |
| 55 | One opportunity per open lead, with the id of the lead, so that older links open |
| 56 | Buying roles for the sample contacts, and two service contract values the edit screen refused |
| 57 | Dock door numbers where file 47 had written dates, and three shipments on their way in from suppliers. Fixed ids, `ON CONFLICT DO NOTHING`, dates relative to the load day |
| 58 | Support rules, reply templates and CPQ connections in the words the screens and the ticket engine know, warehouse types the server accepts, and details for the sample units. Needs migration 1798350000000. Changes only rows that still hold the old value |
| 59 | Ticket rules that run on the clock, affected users and downtime of the sample incidents, the monthly split and cost of the aggregate plans, the times of the orders in the sample schedules, and the details the manufacturing masters now keep. Needs migrations 1798360000000 and 1798370000000. Fills only what is still empty |

Files 38–45 seeded the retired Django backend's tables and were removed with it
(ADR-0005); they live on the `archive/django-backend` branch.
