import { LucideIcon } from 'lucide-react';
import Link from 'next/link';

export interface StatItem {
  label: string;
  value: string | number;
  note?: string;
  href?: string;
}

/** Headline figures in one bordered row, each linking to its list. */
export function StatStrip({ items }: { items: StatItem[] }) {
  return (
    <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-gray-200 bg-gray-200 lg:grid-cols-4">
      {items.map((s) => (
        <div key={s.label} className="bg-white px-3 py-2">
          <dt className="text-xs text-gray-600">
            {s.href ? (
              <Link href={s.href} className="hover:text-primary-700 hover:underline">
                {s.label}
              </Link>
            ) : (
              s.label
            )}
          </dt>
          <dd className="mt-0.5 flex items-baseline gap-2">
            <span className="text-xl font-semibold tabular-nums text-gray-900">{s.value}</span>
            {s.note && <span className="text-xs text-gray-500">{s.note}</span>}
          </dd>
        </div>
      ))}
    </dl>
  );
}

interface ModuleLinkProps {
  name: string;
  description: string;
  href: string;
  icon: LucideIcon;
  /** total counts `unit`; null = not loaded or unreadable. */
  stats?: { total: number | null; new: number | null; unit?: string } | null;
}

export function ModuleLink({ name, description, href, icon: Icon, stats }: ModuleLinkProps) {
  return (
    <Link href={href} className="flex items-center gap-3 bg-white px-3 py-2 hover:bg-gray-50">
      <Icon className="h-4 w-4 flex-shrink-0 text-primary-600" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-gray-900">{name}</span>
        <span className="block truncate text-xs text-gray-500">{description}</span>
      </span>
      {typeof stats?.total === 'number' && (
        <span className="text-right">
          <span className="block text-sm font-medium tabular-nums text-gray-900">
            {stats.total.toLocaleString('en-IN')}
          </span>
          <span className="block text-xs text-gray-500">{(stats.unit ?? 'total').toLowerCase()}</span>
        </span>
      )}
    </Link>
  );
}
