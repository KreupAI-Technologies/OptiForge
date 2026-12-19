'use client';

import { useEffect, useState } from 'react';
import apiClient from '@/lib/api-client';
import { useEmployeeOptions } from '@/lib/use-employee-options';

/** Options for the project create / edit forms, from the company's own records. */
export interface Option {
  label: string;
  value: string;
}
export interface SalesOrderOption extends Option {
  customerName: string;
  customerId: string;
}
export interface CustomerOption extends Option {
  id: string;
}

const rows = (r: any): any[] => (Array.isArray(r?.data?.data) ? r.data.data : Array.isArray(r?.data) ? r.data : []);

/** Orders a project can be raised for (not cancelled, not still draft). */
export function salesOrderOptions(orders: any[]): SalesOrderOption[] {
  return orders
    .filter((o) => o?.orderNumber && !['Cancelled', 'Draft'].includes(String(o.status)))
    .map((o) => ({
      label: `${o.orderNumber}${o.customerName ? ` · ${o.customerName}` : ''}`,
      value: String(o.orderNumber),
      customerName: o.customerName ?? '',
      customerId: o.customerId ?? '',
    }));
}

export function useProjectFormOptions() {
  const employees = useEmployeeOptions();
  const [customers, setCustomers] = useState<CustomerOption[]>([]);
  const [salesOrders, setSalesOrders] = useState<SalesOrderOption[]>([]);
  const [departments, setDepartments] = useState<Option[]>([]);

  useEffect(() => {
    let live = true;
    apiClient
      .get('/core/customers', { params: { limit: 1000 } })
      .then((r) => live && setCustomers(rows(r).map((c: any) => ({ id: String(c.id), label: c.customerName, value: c.customerName })).filter((c: CustomerOption) => c.value)))
      .catch(() => live && setCustomers([]));
    apiClient
      .get('/sales/orders')
      .then((r) => live && setSalesOrders(salesOrderOptions(rows(r))))
      .catch(() => live && setSalesOrders([]));
    apiClient
      .get('/hr/departments')
      .then((r) => live && setDepartments(rows(r).map((d: any) => ({ label: d.name, value: d.name })).filter((d: Option) => d.value)))
      .catch(() => live && setDepartments([]));
    return () => {
      live = false;
    };
  }, []);

  return {
    customers,
    salesOrders,
    departments,
    /** Project managers / team members: value is the employee id. */
    employees: employees.map((e) => ({ label: e.code ? `${e.name} (${e.code})` : e.name, value: e.id })),
    employeeName: (id: string) => employees.find((e) => e.id === id)?.name ?? id,
  };
}
