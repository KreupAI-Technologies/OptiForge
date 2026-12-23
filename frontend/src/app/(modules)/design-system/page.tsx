'use client';

import { Plus } from 'lucide-react';
import PalettePicker from '@/components/layout/PalettePicker';
import { DataGrid } from '@/components/data-grid';
import { StatStrip } from '@/components/dashboard/DashboardWidgets';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

const STEPS = ['50', '100', '200', '300', '400', '500', '600', '700', '800', '900', '950'];
const CHART = [1, 2, 3, 4, 5, 6, 7, 8];

const TYPE = [
  { use: 'Page heading', classes: 'text-xl font-semibold', size: '20 px, semibold' },
  { use: 'Section heading', classes: 'text-base font-semibold', size: '16 px, semibold' },
  { use: 'Body and controls', classes: 'text-sm', size: '14 px, regular' },
  { use: 'Table cells', classes: 'text-[13px]', size: '13 px, regular' },
  { use: 'Labels and notes', classes: 'text-xs text-gray-600', size: '12 px, regular' },
];

function Section({ title, note, children }: { title: string; note: string; children: React.ReactNode }) {
  return (
    <section className="rounded-lg border border-gray-200 bg-white">
      <div className="border-b border-gray-200 px-3 py-2">
        <h2 className="text-base font-semibold text-gray-900">{title}</h2>
        <p className="text-sm text-gray-600">{note}</p>
      </div>
      <div className="p-3">{children}</div>
    </section>
  );
}

/** What pages are built from. New screens should use these and nothing else. */
export default function StyleGuidePage() {
  return (
    <div className="space-y-2 p-3">
      <h1 className="text-xl font-semibold text-gray-900">Style guide</h1>

      <Section title="Palette" note="Each person picks one; every page follows it.">
        <div className="max-w-xs">
          <PalettePicker />
        </div>
        <div className="mt-3 grid grid-cols-6 gap-px overflow-hidden rounded sm:grid-cols-11">
          {STEPS.map((step) => (
            <div key={step}>
              <div className="h-10" style={{ background: `rgb(var(--p-${step}))` }} />
              <div className="pt-1 text-xs text-gray-600">{step}</div>
            </div>
          ))}
        </div>
      </Section>

      <Section title="Charts" note="Series take these colours in order.">
        <div className="flex gap-1">
          {CHART.map((n) => (
            <div key={n} className="flex-1">
              <div className="h-8 rounded-sm" style={{ background: `var(--chart-${n})` }} />
              <div className="pt-1 text-xs text-gray-600">{n}</div>
            </div>
          ))}
        </div>
      </Section>

      <Section title="Buttons and fields" note="One filled button per view, for its main action.">
        <div className="flex flex-wrap items-center gap-2">
          <span className={buttonVariants()}>
            <Plus />
            Create order
          </span>
          <span className={buttonVariants({ variant: 'outline' })}>Edit</span>
          <span className={buttonVariants({ variant: 'ghost' })}>Cancel</span>
          <span className={buttonVariants({ variant: 'destructive' })}>Delete</span>
          <span className={buttonVariants({ variant: 'link' })}>Open</span>
          <Input className="w-56" placeholder="Order number" aria-label="Sample field" />
        </div>
      </Section>

      <Section title="Figures and status" note="Colour marks a state, never decoration.">
        <StatStrip
          items={[
            { label: 'Open orders', value: 12, note: '3 due today' },
            { label: 'On time', value: '94%' },
          ]}
        />
        <div className="mt-2 flex gap-2">
          <Badge>Open</Badge>
          <Badge variant="secondary">Draft</Badge>
          <Badge variant="destructive">Overdue</Badge>
        </div>
      </Section>

      <Section title="Type and tables" note="DataGrid adds sorting, filters, column order, preview and export to ordinary table markup.">
        <DataGrid title="Type sizes">
          <thead>
            <tr>
              <th>Use</th>
              <th>Size</th>
              <th>Sample</th>
            </tr>
          </thead>
          <tbody>
            {TYPE.map((t) => (
              <tr key={t.use}>
                <td>{t.use}</td>
                <td>{t.size}</td>
                <td>
                  <span className={t.classes}>Hydraulic press, 40 t</span>
                </td>
              </tr>
            ))}
          </tbody>
        </DataGrid>
      </Section>
    </div>
  );
}
