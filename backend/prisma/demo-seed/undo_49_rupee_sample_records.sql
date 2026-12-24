-- Undoes 49_rupee_sample_records.sql: every record it changed gets its old
-- currency back. Not part of a fresh load (the name has no number in front);
-- run it with DB_CATCH_UP=seed DB_SEED_FILES=undo_49_rupee_sample_records.sql.
-- A record whose currency was changed again since then is left alone.
DO $body$
DECLARE
  x record;
BEGIN
  FOR x IN
    SELECT "docId" AS tab, data,
           CASE "docId" WHEN 'estimation_estimate_templates' THEN 'defaultCurrency' ELSE 'currency' END AS col
    FROM app_documents WHERE collection = 'demo_currency_before_inr'
  LOOP
    EXECUTE format(
      'UPDATE %1$I t SET %2$I = d.value FROM jsonb_each_text($1) d WHERE t.id::text = d.key AND t.%2$I = ''INR''',
      x.tab, x.col) USING x.data;
  END LOOP;
  DELETE FROM app_documents WHERE collection = 'demo_currency_before_inr';
END
$body$;
