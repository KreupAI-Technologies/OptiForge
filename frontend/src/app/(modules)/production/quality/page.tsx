import { redirect } from 'next/navigation';

/**
 * This list showed non-conformance reports as if they were inspections, and
 * its edit form dropped most of what was typed. Inspections have their own
 * screens; the NCR register is at /production/quality/ncr.
 */
export default function ProductionQualityPage() {
  redirect('/quality/inspections');
}
