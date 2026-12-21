import { apiClient } from './api/client';

/** hr_expense_categories row with the number of claims that use it. */
export interface ExpenseCategory {
  id: string;
  name: string;
  description: string | null;
  maxAmount: number | string | null;
  requiresReceipt: boolean;
  receiptThreshold: number | string | null;
  submissionWindowDays: number | null;
  isActive: boolean;
  usageCount?: number;
}

export interface ExpenseApprovalLevel {
  level: number;
  role: string;
}

export interface ExpenseApprovalRule {
  id: string;
  name: string;
  category: string | null;
  minAmount: number | string;
  maxAmount: number | string | null;
  levels: ExpenseApprovalLevel[];
  requireJustification: boolean;
  isActive: boolean;
}

export type ExpenseCategoryInput = Partial<Omit<ExpenseCategory, 'id' | 'usageCount'>>;
export type ExpenseApprovalRuleInput = Partial<Omit<ExpenseApprovalRule, 'id'>>;

/** Turns a numeric API value (numeric columns arrive as strings) into a number or null. */
export const amountOrNull = (v: unknown): number | null =>
  v === null || v === undefined || v === '' ? null : Number(v);

export const ExpenseSettingsService = {
  async categories(): Promise<ExpenseCategory[]> {
    const res = await apiClient.get<ExpenseCategory[]>('/hr/expense-categories');
    return res.data ?? [];
  },
  async createCategory(body: ExpenseCategoryInput): Promise<ExpenseCategory> {
    const res = await apiClient.post<ExpenseCategory>('/hr/expense-categories', body);
    return res.data;
  },
  async updateCategory(id: string, body: ExpenseCategoryInput): Promise<ExpenseCategory> {
    const res = await apiClient.put<ExpenseCategory>(`/hr/expense-categories/${id}`, body);
    return res.data;
  },
  async deleteCategory(id: string): Promise<void> {
    await apiClient.delete(`/hr/expense-categories/${id}`);
  },
  async rules(): Promise<ExpenseApprovalRule[]> {
    const res = await apiClient.get<ExpenseApprovalRule[]>('/hr/expense-approval-rules');
    return res.data ?? [];
  },
  async createRule(body: ExpenseApprovalRuleInput): Promise<ExpenseApprovalRule> {
    const res = await apiClient.post<ExpenseApprovalRule>('/hr/expense-approval-rules', body);
    return res.data;
  },
  async updateRule(id: string, body: ExpenseApprovalRuleInput): Promise<ExpenseApprovalRule> {
    const res = await apiClient.put<ExpenseApprovalRule>(`/hr/expense-approval-rules/${id}`, body);
    return res.data;
  },
  async deleteRule(id: string): Promise<void> {
    await apiClient.delete(`/hr/expense-approval-rules/${id}`);
  },
  /** RBAC roles of the company (approval levels name one). */
  async roles(): Promise<{ id: string; code: string; name: string }[]> {
    const res = await apiClient.get<any>('/it-admin/roles');
    const rows = Array.isArray(res.data) ? res.data : res.data?.data ?? [];
    return rows.map((r: any) => ({ id: r.id, code: r.code, name: r.name }));
  },
};
