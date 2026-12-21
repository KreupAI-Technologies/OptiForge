'use client'

import { IntegrationConsole } from '@/components/cpq/IntegrationConsole'

const providers = { salesforce: 'Salesforce', hubspot: 'HubSpot', dynamics: 'Microsoft Dynamics 365', zoho: 'Zoho CRM', other: 'Other' }

const syncOptions = [
  { key: 'leads', label: 'leads' },
  { key: 'opportunities', label: 'opportunities' },
  { key: 'contacts', label: 'contacts' },
  { key: 'accounts', label: 'accounts' },
  { key: 'quoteStatus', label: 'quote status' },
]

export default function CPQIntegrationCRMPage() {
  return (
    <IntegrationConsole
      type="crm"
      title="CRM Integration"
      subtitle="Connections between CPQ and your CRM: endpoint, credentials, what is exchanged and how fields map."
      providers={providers}
      syncOptions={syncOptions}
      sourceLabel="CRM"
    />
  )
}
