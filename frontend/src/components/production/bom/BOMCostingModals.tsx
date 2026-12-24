'use client';

import { Button } from '@/components/ui/button';
import React from 'react';
import { X, Calculator } from 'lucide-react';
import { currencySign } from '@/lib/currency';

interface CostSummary {
  material: number;
  labor: number;
  overhead: number;
  total: number;
}

interface RecalculateCostsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onRecalculate: () => void;
  currentCosts: CostSummary;
}

/** Confirms a cost roll-up of the BOMs and shows the stored costs it starts from. */
export const RecalculateCostsModal: React.FC<RecalculateCostsModalProps> = ({
  isOpen,
  onClose,
  onRecalculate,
  currentCosts,
}) => {
  if (!isOpen) return null;

  const money = (amount: number) =>
    `${currencySign()}${amount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const tiles = [
    { label: 'Material', value: currentCosts.material },
    { label: 'Labour', value: currentCosts.labor },
    { label: 'Overhead', value: currentCosts.overhead },
    { label: 'Total', value: currentCosts.total },
  ];

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full max-w-2xl max-h-[90vh] overflow-y-auto">
        <div className="px-3 py-2 flex items-center justify-between border-b border-gray-200 text-gray-900">
          <h2 className="text-base font-semibold">Recalculate BOM costs</h2>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close">
            <X />
          </Button>
        </div>

        <div className="p-3 space-y-3">
          <p className="text-sm text-gray-600">
            Adds up the component costs of every BOM again, together with its operation and overhead costs, and saves the
            new totals.
          </p>
          <div>
            <h3 className="text-sm font-semibold text-gray-900 mb-2">Costs now</h3>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
              {tiles.map((tile) => (
                <div key={tile.label} className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                  <p className="text-xs text-gray-600 font-medium mb-1">{tile.label}</p>
                  <p className="text-base font-semibold text-gray-900">{money(tile.value)}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-gray-200">
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={onRecalculate}>
              <Calculator />
              Recalculate costs
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};
