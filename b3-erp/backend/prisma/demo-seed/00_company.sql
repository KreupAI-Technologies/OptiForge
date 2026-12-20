-- Demo seed — anchor company for every other demo-seed file.
-- The other files scope their rows to core_companies id
-- b3000000-0000-4000-8000-000000000001 (B3 MACBIS). Run this first, then start
-- the backend once with SEED_DEMO_DATA=true so company provisioning creates the
-- masters the later files read (items, warehouses, locations, chart of
-- accounts, ...). Idempotent.
INSERT INTO core_companies (id, name, "taxId", "baseCurrency", "isActive")
VALUES ('b3000000-0000-4000-8000-000000000001', 'B3 MACBIS', '29AABCB3000M1Z5', 'INR', true)
ON CONFLICT (id) DO NOTHING;
