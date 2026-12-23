'use client';

import { cn } from '@/lib/utils';
import { buttonVariants, cardLink } from '@/components/ui/button';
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
    <div className="h-screen flex flex-col overflow-hidden bg-white border border-gray-200">
      <div className="flex-1 overflow-y-auto overflow-x-hidden">
        <div className="w-full px-3 py-2 space-y-2">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {modules.map((module) => (
              <Link
                key={module.title}
                href={module.href}
                className={cn(cardLink, 'block group')}
              >
                <div className="w-12 h-12 bg-blue-100 rounded-lg flex items-center justify-center mb-2">
                  <module.icon className="w-4 h-4 text-blue-600" />
                </div>
                <h3 className="text-sm font-semibold text-gray-900 mb-2 group-hover:text-blue-600 transition-colors">{module.title}</h3>
                <p className="text-gray-600 text-sm mb-2">{module.description}</p>
                <div className="flex items-center text-blue-600 font-medium text-sm">
                  <span>Open</span>
                  <ArrowRight className="w-4 h-4 ml-2" />
                </div>
              </Link>
            ))}
          </div>
          <Link
            href="/it-admin/system/integrations"
            className={buttonVariants({ variant: 'outline' })}
          >
            <Plug />
            External connections (email, webhooks, SSO, storage) are under IT Admin → Integrations.
          </Link>
        </div>
      </div>
    </div>
  );
}
