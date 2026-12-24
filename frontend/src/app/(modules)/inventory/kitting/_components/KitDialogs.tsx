'use client';

import { ListSelect } from '@/components/ui/ListSelect';
import { listStart } from '@/lib/option-lists';
import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import React, { useState } from 'react';
import { X } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { Kit, KitComponent, kittingService } from '@/services/kitting.service';
import { apiErrorMessage } from '@/services/warehouse-task.service';

/** One component per line: item code, quantity, unit (optional), name (optional). */
export const componentsToText = (c: KitComponent[] | null | undefined) =>
  (c ?? []).map((x) => [x.itemCode, x.quantity, x.uom ?? '', x.itemName ?? ''].join(', ')).join('\n');

export function parseComponents(text: string): KitComponent[] {
  return text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const [itemCode, qty, uom, ...name] = l.split(',').map((s) => s.trim());
      const quantity = Number(qty);
      if (!itemCode || !(quantity > 0)) throw new Error(`"${l}" needs an item code and a quantity`);
      return { itemCode, quantity, uom: uom || undefined, itemName: name.join(', ') || undefined };
    });
}

/** Create or edit a kit definition. */
export function KitFormDialog({ kit, onClose, onSaved }: { kit: Kit | null; onClose: () => void; onSaved: () => void }) {
  const { toast } = useToast();
  const [kitName, setKitName] = useState(kit?.kitName ?? '');
  const [category, setCategory] = useState(kit?.category ?? '');
  const [outputQuantity, setOutputQuantity] = useState(String(kit?.outputQuantity ?? 1));
  const [outputUOM, setOutputUOM] = useState(kit?.outputUOM ?? listStart('units'));
  const [outputItemCode, setOutputItemCode] = useState(kit?.outputItemCode ?? '');
  const [status, setStatus] = useState(kit?.status ?? 'active');
  const [components, setComponents] = useState(componentsToText(kit?.components));
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    let parsed: KitComponent[];
    try {
      parsed = parseComponents(components);
    } catch (err) {
      toast({ title: 'Check the components', description: (err as Error).message, variant: 'destructive' });
      return;
    }
    if (!kitName.trim() || !parsed.length) {
      toast({ title: 'A kit needs a name and at least one component', variant: 'destructive' });
      return;
    }
    setSaving(true);
    try {
      const body = {
        kitName: kitName.trim(),
        category: category.trim() || undefined,
        components: parsed,
        componentCount: parsed.length,
        outputQuantity: Number(outputQuantity) || 1,
        outputUOM: outputUOM.trim() || undefined,
        outputItemCode: outputItemCode.trim(),
        status,
      };
      if (kit) await kittingService.updateKit(kit.id, body);
      else await kittingService.createKit(body);
      toast({ title: `Kit ${body.kitName} saved`, variant: 'success' });
      onSaved();
    } catch (err) {
      toast({ title: 'Could not save the kit', description: apiErrorMessage(err), variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/40 p-3">
      <form onSubmit={handleSubmit} className="w-full max-w-lg rounded-lg bg-white p-3 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold">{kit ? `Edit ${kit.kitNumber}` : 'Create Kit'}</h2>
          <button type="button" onClick={onClose} aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </div>
        <label className="block text-sm">
          Kit name
          <input value={kitName} onChange={(e) => setKitName(e.target.value)} className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm" />
        </label>
        <div className="grid grid-cols-2 gap-2">
          <label className="block text-sm">
            Category
            <input value={category} onChange={(e) => setCategory(e.target.value)} className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm" />
          </label>
          <label className="block text-sm">
            Status
            <select value={status} onChange={(e) => setStatus(e.target.value)} className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm">
              <option value="active">Active</option>
              <option value="draft">Draft</option>
              <option value="inactive">Inactive</option>
            </select>
          </label>
          <label className="block text-sm">
            Output quantity
            <input type="number" min="1" value={outputQuantity} onChange={(e) => setOutputQuantity(e.target.value)} className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm" />
          </label>
          <label className="block text-sm">
            Output unit
            <ListSelect list="units" value={outputUOM} onChange={(e) => setOutputUOM(e.target.value)} className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm" />
          </label>
        </div>
        <label className="block text-sm">
          Output item code (the item this kit makes; received into stock when an assembly completes)
          <input
            value={outputItemCode}
            onChange={(e) => setOutputItemCode(e.target.value)}
            placeholder="e.g. KIT-BURNER-4"
            className="h-8 mt-1 w-full font-mono rounded border border-gray-300 px-2 text-sm"
          />
        </label>
        <label className="block text-sm">
          Components, one per line: item code, quantity, unit, name
          <textarea
            value={components}
            onChange={(e) => setComponents(e.target.value)}
            rows={6}
            placeholder={'SS-304-2MM, 4, Nos, Steel sheet\nBOLT-M8, 16, Nos'}
            className="py-1.5 mt-1 w-full font-mono rounded border border-gray-300 px-2 text-sm"
          />
        </label>
        <div className="flex justify-end gap-2">
          <Button variant="outline" type="button" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? 'Saving…' : 'Save'}
          </Button>
        </div>
      </form>
    </div>
  );
}

/** Read-only view of a kit and its components. */
export function KitViewDialog({ kit, onClose, onEdit }: { kit: Kit; onClose: () => void; onEdit: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/40 p-3" onClick={onClose}>
      <div className="w-full max-w-lg rounded-lg bg-white p-3" onClick={(e) => e.stopPropagation()}>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-base font-semibold">
            {kit.kitNumber} - {kit.kitName}
          </h2>
          <button onClick={onClose} aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </div>
        <p className="text-sm text-gray-600 mb-2">
          {kit.category ?? 'No category'} - makes {kit.outputQuantity} {kit.outputUOM ?? ''}{' '}
          {kit.outputItemCode ? `of ${kit.outputItemCode}${kit.outputItemName ? ` (${kit.outputItemName})` : ''}` : '(no output item set)'} - assembled {kit.assemblyCount} time(s) - {kit.status}
        </p>
        <DataGrid>
          <thead>
            <tr className="text-gray-500">
              <th>Item</th>
              <th>Name</th>
              <th className="text-right">Qty</th>
            </tr>
          </thead>
          <tbody>
            {(kit.components ?? []).map((c, i) => (
              <tr key={i} className="border-t">
                <td className="font-mono">{c.itemCode}</td>
                <td>{c.itemName ?? ''}</td>
                <td className="text-right">
                  {c.quantity} {c.uom ?? ''}
                </td>
              </tr>
            ))}
          </tbody>
        </DataGrid>
        <div className="mt-3 flex justify-end">
          <Button onClick={onEdit}>
            Edit
          </Button>
        </div>
      </div>
    </div>
  );
}
