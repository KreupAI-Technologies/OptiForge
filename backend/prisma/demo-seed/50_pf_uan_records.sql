-- Demo seed: one UAN (provident fund member number) record per employee, for
-- HR > Payroll > PF > UAN, which no other file fills.
-- companyId anchors to core_companies row b3000000-0000-4000-8000-000000000001.
-- Needs the employees of file 09. Safe to run again: an employee who already
-- has a record is left as is. All numbers are invented.
\set company '''b3000000-0000-4000-8000-000000000001'''

INSERT INTO hr_payroll_statutory_filings
  ("companyId", category, "employeeId", "employeeName", "employeeCode", department, status, details)
SELECT :company, 'pf-uan', e.id::text, e."firstName" || ' ' || e."lastName", e."employeeCode", d.name,
       CASE WHEN e.pending THEN 'pending' ELSE 'active' END,
       jsonb_build_object(
         'employeeId', e."employeeCode",
         'designation', g.title,
         'dateOfJoining', to_char(e."joiningDate", 'YYYY-MM-DD'),
         'uan', CASE WHEN e.pending THEN '' ELSE '1000000' || lpad(e.n::text, 5, '0') END,
         'uanStatus', CASE WHEN e.pending THEN 'pending' ELSE 'active' END,
         'pfAccountNumber', 'DEMO/PF/0000001/' || lpad(e.n::text, 7, '0'),
         'aadharLinked', NOT e.pending,
         'bankLinked', NOT e.pending AND e.n % 4 <> 0,
         'nomineeAdded', e.n % 3 <> 0,
         'kycCompleted', NOT e.pending AND e.n % 4 <> 0,
         'lastUpdated', to_char(now() - e.n * interval '9 days', 'YYYY-MM-DD')
       )
FROM (
  SELECT emp.*, right("employeeCode", 4)::int AS n, right("employeeCode", 4)::int % 7 = 0 AS pending
  FROM hr_employees emp
  WHERE "companyId" = :company AND "employeeCode" ~ '^EMP[0-9]{4}$'
) e
LEFT JOIN hr_departments d ON d.id = e."departmentId"
LEFT JOIN hr_designations g ON g.id = e."designationId"
WHERE NOT EXISTS (
  SELECT 1 FROM hr_payroll_statutory_filings f
  WHERE f."companyId" = :company AND f.category = 'pf-uan' AND f."employeeCode" = e."employeeCode"
);
