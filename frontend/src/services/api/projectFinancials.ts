import { apiClient } from './client';

export interface VendorPayableRow {
    poId: string;
    poNumber: string;
    vendorId: string | null;
    vendorName: string;
    poAmount: number;
    invoices: { id: string; number: string; vendorNumber: string; dueDate: string | null; amount: number; paid: number; status: string }[];
    invoiced: number;
    paid: number;
    balance: number;
    nextDue: string | null;
    status: 'Not invoiced' | 'Awaiting approval' | 'Due' | 'Overdue' | 'Partly paid' | 'Paid';
}

export interface VendorPayables {
    rows: VendorPayableRow[];
    totals: { committed: number; invoiced: number; paid: number; outstanding: number; overdue: number };
}

export interface IoEData {
    totalExpenditure: number;
    totalIncome: number;
    margin: number;
    financialStatus: string;
    budget: number;
}

// The backend controller is mounted at api/project-management under the
// api/v1 prefix, hence the /api in front of these paths.
const BASE = '/api/project-management';

/** Project income and expenditure (backend: ProjectFinancialsController). Errors propagate. */
export const projectFinancialsApi = {
    /** allTransactions: every transaction instead of the latest five. */
    getFinancials: async (projectId: string, opts: { allTransactions?: boolean } = {}) => {
        const query = opts.allTransactions ? '?transactions=all' : '';
        const response = await apiClient.get<any>(`${BASE}/${encodeURIComponent(projectId)}/financials${query}`);
        return { success: true, data: response.data };
    },

    trackExpense: async (projectId: string, amount: number, category: string, description: string) => {
        const response = await apiClient.post(`${BASE}/${encodeURIComponent(projectId)}/financials/expense`, {
            amount,
            category,
            description,
        });
        return { success: true, data: response.data };
    },

    trackIncome: async (projectId: string, amount: number, source: string, description: string) => {
        const response = await apiClient.post(`${BASE}/${encodeURIComponent(projectId)}/financials/income`, {
            amount,
            source,
            description,
        });
        return { success: true, data: response.data };
    },

    calculateIoE: async (projectId: string) => {
        const response = await apiClient.get<IoEData>(`${BASE}/${encodeURIComponent(projectId)}/financials/ioe`);
        return { success: true, data: response.data };
    },

    /** Committed POs of the project with their supplier invoices and what is paid. */
    getVendorPayables: async (projectId: string): Promise<VendorPayables> => {
        const response = await apiClient.get<any>(`${BASE}/${encodeURIComponent(projectId)}/vendor-payables`);
        const body = response.data;
        return (body && 'rows' in body ? body : body?.data) as VendorPayables;
    },
};
