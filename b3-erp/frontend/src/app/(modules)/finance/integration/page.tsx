'use client';

import Link from 'next/link';
import { Factory, ShoppingCart, ArrowRight, Plug } from 'lucide-react';

const modules = [
  {
    title: 'Production Integration',
    description: 'Job cost sheets from production: material, labour and overhead posted to WIP',
    href: '/finance/integration/production',
    icon: Factory,
  },
  {
    title: 'Procurement Integration',
    description: 'Supplier invoices and payables raised from purchase orders and goods receipts',
    href: '/finance/integration/procurement',
    icon: ShoppingCart,
  },
];

export default function IntegrationPage() {
  return (
    <div className="h-screen flex flex-col overflow-hidden bg-gradient-to-br from-gray-50 to-blue-50">
      <div className="flex-1 overflow-y-auto overflow-x-hidden">
        <div className="w-full px-3 py-2 space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {modules.map((module) => (
              <Link
                key={module.title}
                href={module.href}
                className="group bg-white rounded-xl shadow-sm border border-gray-200 p-3 hover:shadow-lg hover:border-blue-300 transition-all"
              >
                <div className="w-12 h-12 bg-blue-100 rounded-lg flex items-center justify-center mb-2">
                  <module.icon className="w-6 h-6 text-blue-600" />
                </div>
                <h3 className="text-xl font-bold text-gray-900 mb-2 group-hover:text-blue-600 transition-colors">{module.title}</h3>
                <p className="text-gray-600 text-sm mb-2">{module.description}</p>
                <div className="flex items-center text-blue-600 font-medium text-sm">
                  <span>Open</span>
                  <ArrowRight className="w-4 h-4 ml-2 group-hover:translate-x-1 transition-transform" />
                </div>
              </Link>
            ))}
          </div>
          <Link
            href="/it-admin/system/integrations"
            className="flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-4 py-3 text-sm text-gray-700 hover:border-blue-300"
          >
            <Plug className="h-4 w-4 text-gray-500" />
            External connections (email, webhooks, SSO, storage) are under IT Admin → Integrations.
          </Link>
        </div>
      </div>
    </div>
  );
}
