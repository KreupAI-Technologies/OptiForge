import { ApprovalRoute } from './approval-route';
import { FINANCE_ROUTES } from './routes/finance';
import { HR_ROUTES } from './routes/hr';
import { OPERATIONS_ROUTES } from './routes/operations';
import { PROCUREMENT_ROUTES } from './routes/procurement';
import { PROJECT_ROUTES } from './routes/projects';
import { SALES_ROUTES } from './routes/sales';
import { SERVICE_ROUTES } from './routes/service';

/** Every kind of record that waits for an approval. A new one needs an entry in routes/. */
export const APPROVAL_ROUTES: ApprovalRoute[] = [
  ...FINANCE_ROUTES,
  ...PROCUREMENT_ROUTES,
  ...SALES_ROUTES,
  ...HR_ROUTES,
  ...OPERATIONS_ROUTES,
  ...PROJECT_ROUTES,
  ...SERVICE_ROUTES,
];
