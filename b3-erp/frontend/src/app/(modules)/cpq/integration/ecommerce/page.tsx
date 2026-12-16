'use client'

import { IntegrationConsole } from '@/components/cpq/IntegrationConsole'

const providers = { shopify: 'Shopify', magento: 'Adobe Commerce (Magento)', woocommerce: 'WooCommerce', bigcommerce: 'BigCommerce', other: 'Other' }

const syncOptions = [
  { key: 'catalog', label: 'catalogue' },
  { key: 'prices', label: 'prices' },
  { key: 'carts', label: 'carts / quote requests' },
  { key: 'orders', label: 'orders' },
]

export default function CPQIntegrationEcommercePage() {
  return (
    <IntegrationConsole
      type="ecommerce"
      title="E-commerce Integration"
      subtitle="Connections between CPQ and storefronts: catalogue, prices, carts and orders."
      providers={providers}
      syncOptions={syncOptions}
      sourceLabel="Store"
    />
  )
}
