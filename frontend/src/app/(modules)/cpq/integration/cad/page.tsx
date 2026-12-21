'use client'

import { IntegrationConsole } from '@/components/cpq/IntegrationConsole'

const providers = { solidworks: 'SolidWorks', autocad: 'AutoCAD', inventor: 'Inventor', fusion: 'Fusion', creo: 'Creo', catia: 'CATIA', other: 'Other' }

const syncOptions = [
  { key: 'models', label: 'models' },
  { key: 'boms', label: 'bills of materials' },
  { key: 'drawings', label: 'drawings' },
  { key: 'properties', label: 'part properties' },
]

export default function CPQIntegrationCADPage() {
  return (
    <IntegrationConsole
      type="cad"
      title="CAD Integration"
      subtitle="Connections between CPQ and CAD/PLM systems for model data and bills of materials."
      providers={providers}
      syncOptions={syncOptions}
      sourceLabel="CAD"
    />
  )
}
