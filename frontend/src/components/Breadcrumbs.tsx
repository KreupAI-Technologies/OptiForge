'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { segmentLabel } from '@/lib/page-label';
import { hasPage } from '@/lib/sections-without-page';

interface BreadcrumbItem {
  label: string;
  href: string;
}

interface BreadcrumbsProps {
  customItems?: BreadcrumbItem[];
}

export default function Breadcrumbs({ customItems }: BreadcrumbsProps) {
  const pathname = usePathname();

  const segments = (pathname ?? '').split('/').filter(Boolean);
  const items =
    customItems ??
    segments.map((segment, i) => ({
      label: segmentLabel(segment),
      href: `/${segments.slice(0, i + 1).join('/')}`,
    }));

  if (items.length === 0) return null;

  return (
    <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-xs text-gray-500">
      <Link href="/dashboard" className="hover:text-primary-700">
        Home
      </Link>
      {items.map((item, i) => (
        <React.Fragment key={item.href}>
          <span aria-hidden className="text-gray-300">
            /
          </span>
          {i === items.length - 1 ? (
            <span aria-current="page" className="truncate font-medium text-gray-900">
              {item.label}
            </span>
          ) : !hasPage(item.href) ? (
            <span className="truncate">{item.label}</span>
          ) : (
            <Link href={item.href} className="truncate hover:text-primary-700">
              {item.label}
            </Link>
          )}
        </React.Fragment>
      ))}
    </nav>
  );
}
