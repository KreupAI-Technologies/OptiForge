'use client'

import { IntegrationConsole } from '@/components/cpq/IntegrationConsole'

const providers = { sap: 'SAP', oracle: 'Oracle', netsuite: 'NetSuite', dynamics: 'Microsoft Dynamics', infor: 'Infor', other: 'Other' }

const syncOptions = [
  { key: 'products', label: 'products' },
  { key: 'pricing', label: 'pricing' },
  { key: 'inventory', label: 'inventory' },
  { key: 'orders', label: 'orders' },
  { key: 'customers', label: 'customers' },
]

export default function CPQIntegrationERPPage() {
  return (
    <IntegrationConsole
      type="erp"
      title="ERP Integration"
      subtitle="Connections between CPQ and an external ERP: pricing, inventory, orders and customers."
      providers={providers}
      syncOptions={syncOptions}
      sourceLabel="ERP"
    />
  )
}
