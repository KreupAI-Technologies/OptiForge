'use client';
import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { use } from 'react';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { AfterSalesPagesService } from '@/services/after-sales-pages.service';
import { ShoppingCart, Edit, AlertCircle, Package, Calendar, User, MapPin } from 'lucide-react';
import { companyCurrency } from '@/lib/currency';

interface RequisitionItem {
  id?: string;
  partNumber?: string;
  partName?: string;
  category?: string;
  requestedQuantity?: number;
  approvedQuantity?: number;
  unitCost?: number;
  totalCost?: number;
  status?: string;
}

interface PartsRequisition {
  id: string;
  requisitionNumber?: string;
  requestDate?: string;
  requiredDate?: string;
  requestedBy?: string;
  department?: string;
  customerName?: string;
  priority?: string;
  status?: string;
  totalItems?: number;
  totalValue?: number;
  estimatedCost?: number;
  actualCost?: number;
  supplier?: string;
  deliveryLocation?: string;
  justification?: string;
  internalNotes?: string;
  items?: RequisitionItem[];
}

const formatDate = (d?: string) => {
  if (!d) return '—';
  const dt = new Date(d);
  return isNaN(dt.getTime())
    ? '—'
    : dt.toLocaleDateString('en-IN', { year: 'numeric', month: 'short', day: 'numeric' });
};
const formatCurrency = (n?: number) =>
  n == null
    ? '—'
    : new Intl.NumberFormat('en-IN', { style: 'currency', currency: companyCurrency(), maximumFractionDigits: 0 }).format(n);

export default function ViewRequisitionPage({ params: paramsPromise }: { params: Promise<{ id: string }> }) {
  const params = use(paramsPromise);
  const router = useRouter();
  const [req, setReq] = useState<PartsRequisition | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const data = await AfterSalesPagesService.partsRequisition<PartsRequisition>(String(params.id));
        if (cancelled) return;
        if (!data) {
          setError('Requisition not found.');
          setReq(null);
          return;
        }
        setReq({ ...data, items: Array.isArray(data.items) ? data.items : [] });
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load requisition.');
          setReq(null);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [params.id]);

  if (loading) {
    return (
      <div className="p-3 space-y-2">
        <div className="h-8 w-64 bg-gray-200 rounded animate-pulse" />
        <div className="bg-white p-3 rounded-lg border border-gray-200 space-y-2">
          {[...Array(5)].map((_, i) => (
            <div key={i} className="h-10 bg-gray-100 rounded animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (error || !req) {
    return (
      <div className="p-3">
        <div className="bg-red-50 border border-red-200 rounded-lg p-3 flex items-start gap-3">
          <AlertCircle className="w-4 h-4 text-red-600 mt-0.5" />
          <div>
            <h2 className="text-base font-semibold text-red-900">Unable to load requisition</h2>
            <p className="text-sm text-red-700 mt-1">{error || 'Requisition not found.'}</p>
            <Button
              variant="outline"
              onClick={() => router.push('/after-sales-service/parts/requisition')}
              className="text-red-700 mt-3"
            >
              Back to Requisitions
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="p-3 space-y-2">
      <div className="flex items-center justify-between">
        <div>
          <div className="flex items-center gap-3">
            <ShoppingCart className="w-4 h-4 text-blue-600" />
            <h1 className="text-xl font-semibold text-gray-900">
              {req.requisitionNumber ?? req.id}
            </h1>
            {req.status && (
              <span className="px-1.5 py-0.5 rounded text-xs font-medium bg-blue-100 text-blue-700">
                {req.status}
              </span>
            )}
          </div>
          <p className="text-sm text-gray-500 mt-1">
            {req.department} • Requested {formatDate(req.requestDate)}
          </p>
        </div>
        <Button
          variant="outline"
          onClick={() => router.push(`/after-sales-service/parts/requisition/edit/${req.id}`)}
        >
          <Edit />
          Edit
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
        <div className="bg-white p-3 rounded-lg border border-gray-200 space-y-2">
          <h2 className="text-base font-semibold text-gray-900">Request Information</h2>
          <div className="flex items-center gap-2 text-sm">
            <User className="w-4 h-4 text-gray-400" />
            <span className="text-gray-500">Requested By:</span>
            <span className="text-gray-900">{req.requestedBy ?? '—'}</span>
          </div>
          <div className="flex items-center gap-2 text-sm">
            <User className="w-4 h-4 text-gray-400" />
            <span className="text-gray-500">Customer:</span>
            <span className="text-gray-900">{req.customerName ?? '—'}</span>
          </div>
          <div className="flex items-center gap-2 text-sm">
            <Calendar className="w-4 h-4 text-gray-400" />
            <span className="text-gray-500">Required Date:</span>
            <span className="text-gray-900">{formatDate(req.requiredDate)}</span>
          </div>
          <div className="flex items-center gap-2 text-sm">
            <MapPin className="w-4 h-4 text-gray-400" />
            <span className="text-gray-500">Delivery Location:</span>
            <span className="text-gray-900">{req.deliveryLocation ?? '—'}</span>
          </div>
          <div className="text-sm">
            <span className="text-gray-500">Priority:</span>{' '}
            <span className="text-gray-900">{req.priority ?? '—'}</span>
          </div>
          <div className="text-sm">
            <span className="text-gray-500">Supplier:</span>{' '}
            <span className="text-gray-900">{req.supplier ?? '—'}</span>
          </div>
        </div>

        <div className="bg-white p-3 rounded-lg border border-gray-200 space-y-2">
          <h2 className="text-base font-semibold text-gray-900">Costs</h2>
          <div className="text-sm flex justify-between">
            <span className="text-gray-500">Total Items</span>
            <span className="text-gray-900">{req.totalItems ?? req.items?.length ?? 0}</span>
          </div>
          <div className="text-sm flex justify-between">
            <span className="text-gray-500">Total Value</span>
            <span className="text-gray-900">{formatCurrency(req.totalValue)}</span>
          </div>
          <div className="text-sm flex justify-between">
            <span className="text-gray-500">Estimated Cost</span>
            <span className="text-gray-900">{formatCurrency(req.estimatedCost)}</span>
          </div>
          <div className="text-sm flex justify-between">
            <span className="text-gray-500">Actual Cost</span>
            <span className="text-gray-900">{formatCurrency(req.actualCost)}</span>
          </div>
        </div>
      </div>

      <div className="bg-white p-3 rounded-lg border border-gray-200">
        <h2 className="text-base font-semibold text-gray-900 mb-2">Requested Parts</h2>
        {req.items && (req.items ?? []).length > 0 ? (
          <div className="overflow-x-auto">
            <DataGrid emptyText={null}>
              <thead>
                <tr className="text-gray-500">
                  <th className="pr-4">Part</th>
                  <th className="pr-4">Category</th>
                  <th className="pr-4">Requested</th>
                  <th className="pr-4">Approved</th>
                  <th className="pr-4">Unit Cost</th>
                  <th className="pr-4">Total</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {(req.items ?? []).map((item, idx) => (
                  <tr key={item.id ?? idx}>
                    <td className="pr-4">
                      <div className="flex items-center gap-2">
                        <Package className="w-4 h-4 text-gray-400" />
                        <div>
                          <div className="text-gray-900">{item.partName ?? '—'}</div>
                          <div className="text-xs text-gray-500">{item.partNumber ?? ''}</div>
                        </div>
                      </div>
                    </td>
                    <td className="pr-4 text-gray-700">{item.category ?? '—'}</td>
                    <td className="pr-4 text-gray-700">{item.requestedQuantity ?? '—'}</td>
                    <td className="pr-4 text-gray-700">{item.approvedQuantity ?? '—'}</td>
                    <td className="pr-4 text-gray-700">{formatCurrency(item.unitCost)}</td>
                    <td className="pr-4 text-gray-700">{formatCurrency(item.totalCost)}</td>
                    <td className="text-gray-700">{item.status ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </DataGrid>
          </div>
        ) : (
          <div className="text-sm text-gray-500 py-3 text-center">No line items on this requisition.</div>
        )}
      </div>

      {(req.justification || req.internalNotes) && (
        <div className="bg-white p-3 rounded-lg border border-gray-200 space-y-2">
          {req.justification && (
            <div>
              <div className="text-sm font-medium text-gray-700 mb-1">Justification</div>
              <div className="text-sm text-gray-600 bg-gray-50 p-3 rounded-md">{req.justification}</div>
            </div>
          )}
          {req.internalNotes && (
            <div>
              <div className="text-sm font-medium text-gray-700 mb-1">Internal Notes</div>
              <div className="text-sm text-gray-600 bg-gray-50 p-3 rounded-md">{req.internalNotes}</div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
