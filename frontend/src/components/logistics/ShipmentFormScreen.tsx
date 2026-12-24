'use client';

import { Button } from '@/components/ui/button';
import React, { useState, useEffect } from 'react';
import { MasterDataService, MDWarehouse, MDProduct } from '@/services/master-data.service';
import { LogisticsService } from '@/services/logistics.service';
import { salesOrderService } from '@/services/sales-order.service';
import { useRouter } from 'next/navigation';
import apiClient from '@/lib/api-client';
import { useToast } from '@/components/ui';
import { estimateFreight, shipmentBody, shipmentToForm, type CarrierRateLine, type ShipmentRecord } from '@/components/logistics/shipment-form';
import {
  ArrowLeft,
  Save,
  X,
  Package,
  Banknote,
  AlertTriangle,
  Search,
  Plus,
  Trash2,
  CheckCircle2,
  Weight,
  Box,
  ShoppingCart,
  Calculator,
} from 'lucide-react';
import { currencySign } from '@/lib/currency';

interface ShipmentItem {
  id: string;
  /** Item master id when picked from the list. */
  itemId?: string;
  itemCode: string;
  itemName: string;
  quantity: number;
  weight: number;
  volume: number;
  packageType: string;
  remarks: string;
}

interface ShipmentForm {
  referenceType: string;
  referenceNumber: string;
  trackingNumber: string;
  carrier: string;
  carrierService: string;
  vehicleNumber: string;
  vehicleType: string;
  driverName: string;
  driverPhone: string;
  driverLicense: string;

  fromWarehouse: string;
  fromAddress: string;
  fromCity: string;
  fromState: string;
  fromPincode: string;
  fromContactPerson: string;
  fromContactPhone: string;

  toCustomer: string;
  toAddress: string;
  toCity: string;
  toState: string;
  toPincode: string;
  toContactPerson: string;
  toContactPhone: string;

  status: 'draft' | 'scheduled';
  priority: 'standard' | 'express' | 'urgent';

  scheduledPickupDate: string;
  scheduledPickupTime: string;
  expectedDeliveryDate: string;
  expectedDeliveryTime: string;

  shipmentType: string;
  serviceType: string;
  paymentTerms: string;
  insuranceRequired: boolean;
  insuranceValue: number;

  freightCharges: number;
  insuranceCharges: number;
  loadingCharges: number;
  unloadingCharges: number;
  packagingCharges: number;
  otherCharges: number;

  specialInstructions: string;
  remarks: string;
}

/** Statuses whose goods can still be changed (the server refuses others). */
const EDITABLE_LINES = ['Draft', 'Confirmed'];

/**
 * The shipment form: creates a shipment, or edits one when `shipmentId` is
 * given (loaded from the API, saved with PUT).
 */
export default function ShipmentFormScreen({ shipmentId }: { shipmentId?: string } = {}) {
  const editing = !!shipmentId;
  const router = useRouter();
  const { addToast } = useToast();

  type WarehouseItem = {
    code: string;
    name: string;
    address: string;
    city: string;
    state: string;
    pincode: string;
    contact: string;
    phone: string;
  };
  type StockItem = {
    id: string;
    code: string;
    name: string;
    stock: number;
    weight: number;
    volume: number;
  };

  type OrderItem = {
    /** Sales order uuid. */
    uuid: string;
    id: string;
    customer: string;
    date: string;
    amount: number;
    items: number; currency?: string;
  };

  const [warehouses, setWarehouses] = useState<WarehouseItem[]>([]);
  const [stockItems, setStockItems] = useState<StockItem[]>([]);
  const [warehousesLoading, setWarehousesLoading] = useState(false);
  const [stockItemsLoading, setStockItemsLoading] = useState(false);
  const [carriers, setCarriers] = useState<string[]>([]);
  const [carrierIds, setCarrierIds] = useState<Record<string, string>>({});
  const [selectedOrderId, setSelectedOrderId] = useState<string | undefined>(undefined);
  const [carriersLoading, setCarriersLoading] = useState(false);
  const [orders, setOrders] = useState<OrderItem[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);

  const [isLoading, setIsLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [showOrderSearch, setShowOrderSearch] = useState(false);
  const [showItemSearch, setShowItemSearch] = useState(false);
  const [orderSearchQuery, setOrderSearchQuery] = useState('');
  const [itemSearchQuery, setItemSearchQuery] = useState('');

  const [formData, setFormData] = useState<ShipmentForm>({
    referenceType: 'Sales Order',
    referenceNumber: '',
    trackingNumber: '',
    carrier: '',
    carrierService: '',
    vehicleNumber: '',
    vehicleType: '',
    driverName: '',
    driverPhone: '',
    driverLicense: '',

    fromWarehouse: '',
    fromAddress: '',
    fromCity: '',
    fromState: '',
    fromPincode: '',
    fromContactPerson: '',
    fromContactPhone: '',

    toCustomer: '',
    toAddress: '',
    toCity: '',
    toState: '',
    toPincode: '',
    toContactPerson: '',
    toContactPhone: '',

    status: 'draft',
    priority: 'standard',

    scheduledPickupDate: '',
    scheduledPickupTime: '09:00',
    expectedDeliveryDate: '',
    expectedDeliveryTime: '17:00',

    shipmentType: 'Domestic',
    serviceType: 'Door to Door',
    paymentTerms: 'Prepaid',
    insuranceRequired: false,
    insuranceValue: 0,

    freightCharges: 0,
    insuranceCharges: 0,
    loadingCharges: 0,
    unloadingCharges: 0,
    packagingCharges: 0,
    otherCharges: 0,

    specialInstructions: '',
    remarks: '',
  });

  const [items, setItems] = useState<ShipmentItem[]>([]);

  // Mock data for dropdowns
  const referenceTypes = ['Sales Order', 'Purchase Order', 'Transfer Order', 'Production Order', 'Direct'];
  const carrierServices = ['Express', 'Surface', 'Surface Premium', 'Air Express', 'Same Day'];
  const vehicleTypes = ['Tata Ace', '14 Feet', '17 Feet', '19 Feet', '20 Feet Container', '32 Feet Container', '40 Feet Container'];
  const packageTypes = ['Boxes', 'Pallets', 'Crates', 'Bundles', 'Drums', 'Bags', 'Loose'];
  const shipmentTypes = ['Domestic', 'International', 'Express', 'Standard'];
  const serviceTypes = ['Door to Door', 'Port to Port', 'Door to Port', 'Port to Door'];
  const paymentTermsOptions = ['Prepaid', 'To Pay', 'Third Party'];

  const [record, setRecord] = useState<(ShipmentRecord & { shipmentNumber?: string; status?: string }) | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const linesLocked = editing && !!record?.status && !EDITABLE_LINES.includes(record.status);

  useEffect(() => {
    if (!shipmentId) return;
    let active = true;
    apiClient
      .get(`/logistics/shipments/${shipmentId}`)
      .then(({ data }) => {
        if (!active) return;
        const r = data as ShipmentRecord & { shipmentNumber?: string; status?: string };
        const back = shipmentToForm(r);
        setRecord(r);
        setFormData((prev) => ({ ...prev, ...back.form }));
        setItems((back.items ?? []).map((it, idx) => ({ ...it, id: String(idx + 1) })));
        setSelectedOrderId(back.refs.salesOrderId);
        if (back.form.carrier && back.refs.transportCompanyId) {
          const name = back.form.carrier;
          const id = back.refs.transportCompanyId;
          setCarriers((prev) => (prev.includes(name) ? prev : [...prev, name]));
          setCarrierIds((prev) => ({ ...prev, [name]: id }));
        }
      })
      .catch((err: any) => {
        if (active) setLoadError(err?.response?.status === 404 ? 'Shipment not found' : 'Failed to load the shipment');
      });
    return () => {
      active = false;
    };
  }, [shipmentId]);

  useEffect(() => {
    setWarehousesLoading(true);
    MasterDataService.getWarehouses().then((live) => {
      setWarehouses(live.map((w: MDWarehouse) => ({
        code: w.warehouseCode || w.id,
        name: w.warehouseName || w.warehouseCode || w.id,
        address: '',
        city: w.city || '',
        state: '',
        pincode: '',
        contact: '',
        phone: '',
      })));
      setWarehousesLoading(false);
    });

    setCarriersLoading(true);
    LogisticsService.getTransportCompanies({ status: 'Active' })
      .then((live) => {
        const rows = (Array.isArray(live) ? live : []).filter((c: any) => c?.companyName || c?.companyCode);
        const names: string[] = rows.map((c: any) => c.companyName || c.companyCode);
        setCarriers((prev) => Array.from(new Set([...names, ...prev])));
        setCarrierIds((prev) => ({ ...Object.fromEntries(rows.map((c: any) => [c.companyName || c.companyCode, String(c.id)])), ...prev }));
      })
      .catch(() => setCarriers([]))
      .finally(() => setCarriersLoading(false));

    setStockItemsLoading(true);
    MasterDataService.getProducts().then((live) => {
      setStockItems(live.map((p: MDProduct) => ({
        id: p.id,
        code: p.sku || p.id,
        name: p.name || p.productName || p.sku || p.id,
        stock: 0,
        weight: 0,
        volume: 0,
      })));
      setStockItemsLoading(false);
    });

    setOrdersLoading(true);
    salesOrderService
      .getAllOrders()
      .then((res) => {
        const list = Array.isArray(res?.data) ? res.data : [];
        setOrders(list.map((o) => ({
          uuid: o.id,
          id: o.orderNumber || o.id,
          customer: o.customerName || '',
          date: (o.orderDate || '').toString().slice(0, 10),
          amount: Number(o.totalAmount ?? 0),
          items: Array.isArray(o.items) ? (o.items ?? []).length : 0, currency: o.currency,
        })));
      })
      .catch(() => setOrders([]))
      .finally(() => setOrdersLoading(false));
  }, []);

  const handleInputChange = (field: keyof ShipmentForm, value: any) => {
    setFormData(prev => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors(prev => ({ ...prev, [field]: '' }));
    }
  };

  const handleItemChange = (index: number, field: keyof ShipmentItem, value: any) => {
    const updatedItems = [...items];
    updatedItems[index] = { ...updatedItems[index], [field]: value };
    setItems(updatedItems);
  };

  const handleWarehouseSelect = (warehouseCode: string) => {
    const warehouse = warehouses.find(w => w.code === warehouseCode);
    if (warehouse) {
      handleInputChange('fromWarehouse', warehouse.code);
      handleInputChange('fromAddress', warehouse.address);
      handleInputChange('fromCity', warehouse.city);
      handleInputChange('fromState', warehouse.state);
      handleInputChange('fromPincode', warehouse.pincode);
      handleInputChange('fromContactPerson', warehouse.contact);
      handleInputChange('fromContactPhone', warehouse.phone);
    }
  };

  const handleOrderSelect = (order: OrderItem) => {
    handleInputChange('referenceNumber', order.id);
    setSelectedOrderId(order.uuid);
    handleInputChange('toCustomer', order.customer);
    setShowOrderSearch(false);
  };

  const handleStockItemSelect = (item: typeof stockItems[0]) => {
    const newItem: ShipmentItem = {
      id: Date.now().toString(),
      itemId: item.id,
      itemCode: item.code,
      itemName: item.name,
      quantity: 1,
      weight: item.weight,
      volume: item.volume,
      packageType: 'Boxes',
      remarks: '',
    };
    setItems([...items, newItem]);
    setShowItemSearch(false);
    setItemSearchQuery('');
  };

  const addManualItem = () => {
    setItems([...items, {
      id: Date.now().toString(),
      itemCode: '',
      itemName: '',
      quantity: 0,
      weight: 0,
      volume: 0,
      packageType: 'Boxes',
      remarks: '',
    }]);
  };

  const removeItem = (index: number) => {
    setItems(items.filter((_, i) => i !== index));
  };

  const calculateTotals = () => {
    const totalWeight = items.reduce((sum, item) => sum + (item.weight * item.quantity), 0);
    const totalVolume = items.reduce((sum, item) => sum + (item.volume * item.quantity), 0);
    const totalPackages = items.length;
    const totalCharges = formData.freightCharges + formData.insuranceCharges +
      formData.loadingCharges + formData.unloadingCharges +
      formData.packagingCharges + formData.otherCharges;
    return { totalWeight, totalVolume, totalPackages, totalCharges };
  };

  const totals = calculateTotals();

  const [estimating, setEstimating] = useState(false);

  /** Freight (and insurance) from the selected carrier's rate card. */
  const handleCalculateFreight = async () => {
    if (!formData.carrier) {
      addToast({ title: 'Choose a Carrier', message: 'Freight comes from the carrier\'s rate card.', variant: 'warning' });
      return;
    }
    setEstimating(true);
    try {
      const rates = (await LogisticsService.getCarrierRates({ carrier: formData.carrier })) as CarrierRateLine[];
      const on = formData.scheduledPickupDate ? new Date(formData.scheduledPickupDate) : new Date();
      const est = estimateFreight(rates, { weightKg: totals.totalWeight, destinationCity: formData.toCity, on });
      if (!est) {
        addToast({
          title: 'No Rate Card Line',
          message: `${formData.carrier} has no active rate for ${totals.totalWeight} kg${formData.toCity ? ` to ${formData.toCity}` : ''}. Enter the freight quoted by the carrier.`,
          variant: 'warning',
        });
        return;
      }
      handleInputChange('freightCharges', est.amount);
      addToast({ title: 'Freight Estimated', message: `Rate ${est.rateCode}: ${(est.amount ?? 0).toLocaleString()}`, variant: 'success' });
    } catch (err) {
      addToast({ title: 'Rates Unavailable', message: err instanceof Error ? err.message : 'Could not read the rate card.', variant: 'error' });
    } finally {
      setEstimating(false);
    }
  };

  const validateForm = (): boolean => {
    const newErrors: Record<string, string> = {};

    if (formData.referenceType !== 'Direct' && !formData.referenceNumber.trim()) {
      newErrors.referenceNumber = 'Reference number is required';
    }
    if (!formData.carrier) newErrors.carrier = 'Carrier is required';
    if (!formData.vehicleNumber.trim()) newErrors.vehicleNumber = 'Vehicle number is required';
    if (!formData.driverName.trim()) newErrors.driverName = 'Driver name is required';
    if (!formData.driverPhone.trim()) newErrors.driverPhone = 'Driver phone is required';

    if (!formData.fromWarehouse) newErrors.fromWarehouse = 'From warehouse is required';
    if (!formData.fromAddress.trim()) newErrors.fromAddress = 'From address is required';
    if (!formData.toCustomer.trim()) newErrors.toCustomer = 'To customer is required';
    if (!formData.toAddress.trim()) newErrors.toAddress = 'To address is required';

    if (!formData.scheduledPickupDate) newErrors.scheduledPickupDate = 'Pickup date is required';
    if (!formData.expectedDeliveryDate) newErrors.expectedDeliveryDate = 'Delivery date is required';

    if (formData.expectedDeliveryDate && formData.scheduledPickupDate &&
      formData.expectedDeliveryDate < formData.scheduledPickupDate) {
      newErrors.expectedDeliveryDate = 'Delivery date must be after pickup date';
    }

    if (items.length === 0) {
      newErrors.items = 'At least one item is required';
    }

    items.forEach((item, index) => {
      if (!item.itemCode.trim()) newErrors[`item_${index}_code`] = 'Item code is required';
      if (item.quantity <= 0) newErrors[`item_${index}_quantity`] = 'Quantity must be greater than 0';
      if (item.weight <= 0) newErrors[`item_${index}_weight`] = 'Weight must be greater than 0';
    });

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!validateForm()) {
      return;
    }

    setIsLoading(true);
    try {
      const body = shipmentBody(formData, items, {
        transportCompanyId: carrierIds[formData.carrier],
        warehouseName: warehouses.find((w) => w.code === formData.fromWarehouse)?.name,
        salesOrderId: selectedOrderId,
      });
      if (editing) {
        // Goods that have left can't change; send everything else.
        const { items: lines, ...fields } = body;
        await apiClient.put(`/logistics/shipments/${shipmentId}`, linesLocked ? fields : { ...fields, items: lines });
        addToast({ title: 'Shipment Saved', message: record?.shipmentNumber ? `${record.shipmentNumber} updated` : 'Changes saved', variant: 'success' });
        router.push(`/logistics/shipping/view/${shipmentId}`);
        return;
      }
      const created = (await apiClient.post('/logistics/shipments', body)).data as { shipmentNumber?: string; data?: { shipmentNumber?: string } };
      const number = created?.shipmentNumber ?? created?.data?.shipmentNumber;
      addToast({ title: 'Shipment Created', message: number ? `${number} saved as a draft` : 'Saved as a draft', variant: 'success' });
      router.push('/logistics/shipping');
    } catch (err: any) {
      const msg = err?.response?.data?.message;
      addToast({
        title: 'Shipment Not Saved',
        message: Array.isArray(msg) ? msg.join('; ') : msg || (err instanceof Error ? err.message : 'Please try again.'),
        variant: 'error',
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleCancel = () => {
    router.push(editing ? `/logistics/shipping/view/${shipmentId}` : '/logistics/shipping');
  };

  const filteredOrders = orders.filter(order =>
    (order.id ?? '').toLowerCase().includes(orderSearchQuery.toLowerCase()) ||
    (order.customer ?? '').toLowerCase().includes(orderSearchQuery.toLowerCase())
  );

  const filteredStockItems = stockItems.filter(item =>
    (item.code ?? '').toLowerCase().includes(itemSearchQuery.toLowerCase()) ||
    (item.name ?? '').toLowerCase().includes(itemSearchQuery.toLowerCase())
  );

  return (
    <div className="min-h-screen bg-gray-50 p-3">
      <div className="w-full">
        {/* Header */}
        <div className="mb-2 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="icon"
              onClick={handleCancel}
            >
              <ArrowLeft />
            </Button>
            <div>
              <h1 className="text-xl font-semibold text-gray-900">
                {editing ? `Edit Shipment${record?.shipmentNumber ? ` ${record.shipmentNumber}` : ''}` : 'Create New Shipment'}
              </h1>
              <p className="text-gray-600 mt-1">
                {loadError
                  ? <span className="text-red-600">{loadError}</span>
                  : linesLocked
                    ? `This shipment is ${record?.status}; its goods can no longer change.`
                    : editing ? 'Update shipment details' : 'Schedule a new shipment for delivery'}
              </p>
            </div>
          </div>
          <div className="flex gap-3">
            <Button
              variant="ghost"
              type="button"
              onClick={handleCancel}
            >
              <X />
              Cancel
            </Button>
            <Button
              onClick={handleSubmit}
              disabled={isLoading || !!loadError}
            >
              {isLoading ? (
                <>
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  {editing ? 'Saving...' : 'Creating...'}
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  {editing ? 'Save Changes' : 'Create Shipment'}
                </>
              )}
            </Button>
          </div>
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-4 gap-2 mb-2">
          <div className="p-3 rounded-lg border border-gray-200 bg-white">
            <Package className="w-5 h-5 mb-3" />
            <div className="text-xl font-semibold mb-1">{totals.totalPackages}</div>
            <div className="text-gray-600 text-sm">Total Items</div>
          </div>
          <div className="p-3 rounded-lg border border-gray-200 bg-white">
            <Weight className="w-5 h-5 mb-3" />
            <div className="text-xl font-semibold mb-1">{(totals.totalWeight ?? 0).toLocaleString()}</div>
            <div className="text-gray-600 text-sm">Total Weight (kg)</div>
          </div>
          <div className="p-3 rounded-lg border border-gray-200 bg-white">
            <Box className="w-5 h-5 mb-3" />
            <div className="text-xl font-semibold mb-1">{Number(totals.totalVolume ?? 0).toFixed(2)}</div>
            <div className="text-gray-600 text-sm">Total Volume (m³)</div>
          </div>
          <div className="p-3 rounded-lg border border-gray-200 bg-white">
            <Banknote className="w-5 h-5 mb-3" />
            <div className="text-xl font-semibold mb-1">{currencySign()}{(totals.totalCharges ?? 0).toLocaleString()}</div>
            <div className="text-gray-600 text-sm">Estimated Charges</div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-2">
          {/* Reference Information */}
          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <div className="flex items-center gap-3 mb-2">
              <div>
                <h2 className="text-base font-semibold text-gray-900">Reference Information</h2>
                <p className="text-sm text-gray-600">Link shipment to order or create direct shipment</p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Reference Type <span className="text-red-500">*</span>
                </label>
                <select
                  value={formData.referenceType}
                  onChange={(e) => handleInputChange('referenceType', e.target.value)}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                >
                  {referenceTypes.map(type => (
                    <option key={type} value={type}>{type}</option>
                  ))}
                </select>
              </div>

              {formData.referenceType !== 'Direct' && (
                <div className="col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Reference Number <span className="text-red-500">*</span>
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={formData.referenceNumber}
                      onChange={(e) => { handleInputChange('referenceNumber', e.target.value); setSelectedOrderId(undefined); }}
                      className={`flex-1 px-4 py-2.5 border rounded-lg ${errors.referenceNumber ? 'border-red-500' : 'border-gray-300'
                        }`}
                      placeholder="Enter or search for order"
                      readOnly
                    />
                    <Button
                      type="button"
                      onClick={() => setShowOrderSearch(true)}
                    >
                      <Search />
                      Search
                    </Button>
                  </div>
                  {errors.referenceNumber && (
                    <p className="mt-1 text-sm text-red-500">{errors.referenceNumber}</p>
                  )}
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Status <span className="text-red-500">*</span>
                </label>
                <select
                  value={formData.status}
                  onChange={(e) => handleInputChange('status', e.target.value)}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                >
                  <option value="draft">Draft</option>
                  <option value="scheduled">Scheduled</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Priority <span className="text-red-500">*</span>
                </label>
                <select
                  value={formData.priority}
                  onChange={(e) => handleInputChange('priority', e.target.value)}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                >
                  <option value="standard">Standard</option>
                  <option value="express">Express</option>
                  <option value="urgent">Urgent</option>
                </select>
              </div>
            </div>
          </div>

          {/* Carrier Information */}
          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <div className="flex items-center gap-3 mb-2">
              <div>
                <h2 className="text-base font-semibold text-gray-900">Carrier & Vehicle Information</h2>
                <p className="text-sm text-gray-600">Select carrier and assign vehicle</p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Carrier <span className="text-red-500">*</span>
                </label>
                <select
                  value={formData.carrier}
                  onChange={(e) => handleInputChange('carrier', e.target.value)}
                  className={`w-full px-4 py-2.5 border rounded-lg ${errors.carrier ? 'border-red-500' : 'border-gray-300'
                    }`}
                >
                  <option value="">
                    {carriersLoading
                      ? 'Loading…'
                      : carriers.length === 0
                        ? 'No carriers available'
                        : 'Select carrier'}
                  </option>
                  {carriers.map(carrier => (
                    <option key={carrier} value={carrier}>{carrier}</option>
                  ))}
                </select>
                {errors.carrier && (
                  <p className="mt-1 text-sm text-red-500">{errors.carrier}</p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Carrier Service <span className="text-red-500">*</span>
                </label>
                <select
                  value={formData.carrierService}
                  onChange={(e) => handleInputChange('carrierService', e.target.value)}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  disabled={!formData.carrier}
                >
                  <option value="">Select service</option>
                  {carrierServices.map(service => (
                    <option key={service} value={service}>{service}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Carrier Tracking / AWB Number
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={formData.trackingNumber}
                    onChange={(e) => handleInputChange('trackingNumber', e.target.value)}
                    className={`flex-1 px-4 py-2.5 border rounded-lg ${errors.trackingNumber ? 'border-red-500' : 'border-gray-300'
                      }`}
                    placeholder="From the carrier, if already issued"
                  />
                </div>
                {errors.trackingNumber && (
                  <p className="mt-1 text-sm text-red-500">{errors.trackingNumber}</p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Vehicle Number <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={formData.vehicleNumber}
                  onChange={(e) => handleInputChange('vehicleNumber', e.target.value.toUpperCase())}
                  className={`w-full px-4 py-2.5 border rounded-lg uppercase ${errors.vehicleNumber ? 'border-red-500' : 'border-gray-300'
                    }`}
                  placeholder="MH-12-AB-1234"
                />
                {errors.vehicleNumber && (
                  <p className="mt-1 text-sm text-red-500">{errors.vehicleNumber}</p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Vehicle Type <span className="text-red-500">*</span>
                </label>
                <select
                  value={formData.vehicleType}
                  onChange={(e) => handleInputChange('vehicleType', e.target.value)}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                >
                  <option value="">Select vehicle type</option>
                  {vehicleTypes.map(type => (
                    <option key={type} value={type}>{type}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Driver Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={formData.driverName}
                  onChange={(e) => handleInputChange('driverName', e.target.value)}
                  className={`w-full px-4 py-2.5 border rounded-lg ${errors.driverName ? 'border-red-500' : 'border-gray-300'
                    }`}
                  placeholder="Enter driver name"
                />
                {errors.driverName && (
                  <p className="mt-1 text-sm text-red-500">{errors.driverName}</p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Driver Phone <span className="text-red-500">*</span>
                </label>
                <input
                  type="tel"
                  value={formData.driverPhone}
                  onChange={(e) => handleInputChange('driverPhone', e.target.value)}
                  className={`w-full px-4 py-2.5 border rounded-lg ${errors.driverPhone ? 'border-red-500' : 'border-gray-300'
                    }`}
                  placeholder="+91 98765 43210"
                />
                {errors.driverPhone && (
                  <p className="mt-1 text-sm text-red-500">{errors.driverPhone}</p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Driver License Number
                </label>
                <input
                  type="text"
                  value={formData.driverLicense}
                  onChange={(e) => handleInputChange('driverLicense', e.target.value.toUpperCase())}
                  className="h-8 w-full uppercase rounded border border-gray-300 px-2 text-sm"
                  placeholder="MH1234567890"
                />
              </div>
            </div>
          </div>

          {/* From Location */}
          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <div className="flex items-center gap-3 mb-2">
              <div>
                <h2 className="text-base font-semibold text-gray-900">From Location (Pickup)</h2>
                <p className="text-sm text-gray-600">Select warehouse for pickup</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Warehouse <span className="text-red-500">*</span>
                </label>
                <select
                  value={formData.fromWarehouse}
                  onChange={(e) => handleWarehouseSelect(e.target.value)}
                  className={`w-full px-4 py-2.5 border rounded-lg ${errors.fromWarehouse ? 'border-red-500' : 'border-gray-300'
                    }`}
                >
                  <option value="">{warehousesLoading ? 'Loading…' : 'Select warehouse'}</option>
                  {warehouses.map(wh => (
                    <option key={wh.code} value={wh.code}>
                      {wh.code} - {wh.name}
                    </option>
                  ))}
                </select>
                {errors.fromWarehouse && (
                  <p className="mt-1 text-sm text-red-500">{errors.fromWarehouse}</p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Contact Person <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={formData.fromContactPerson}
                  onChange={(e) => handleInputChange('fromContactPerson', e.target.value)}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  placeholder="Enter contact person"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Contact Phone <span className="text-red-500">*</span>
                </label>
                <input
                  type="tel"
                  value={formData.fromContactPhone}
                  onChange={(e) => handleInputChange('fromContactPhone', e.target.value)}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  placeholder="+91 98765 11111"
                />
              </div>

              <div className="col-span-2">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Address <span className="text-red-500">*</span>
                </label>
                <textarea
                  value={formData.fromAddress}
                  onChange={(e) => handleInputChange('fromAddress', e.target.value)}
                  rows={2}
                  className={`w-full px-4 py-2.5 border rounded-lg ${errors.fromAddress ? 'border-red-500' : 'border-gray-300'
                    }`}
                  placeholder="Enter pickup address"
                />
                {errors.fromAddress && (
                  <p className="mt-1 text-sm text-red-500">{errors.fromAddress}</p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  City <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={formData.fromCity}
                  onChange={(e) => handleInputChange('fromCity', e.target.value)}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  placeholder="Enter city"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  State <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={formData.fromState}
                  onChange={(e) => handleInputChange('fromState', e.target.value)}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  placeholder="Enter state"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Pincode <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={formData.fromPincode}
                  onChange={(e) => handleInputChange('fromPincode', e.target.value)}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  placeholder="411019"
                  maxLength={6}
                />
              </div>
            </div>
          </div>

          {/* To Location */}
          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <div className="flex items-center gap-3 mb-2">
              <div>
                <h2 className="text-base font-semibold text-gray-900">To Location (Delivery)</h2>
                <p className="text-sm text-gray-600">Enter delivery destination</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Customer <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={formData.toCustomer}
                  onChange={(e) => handleInputChange('toCustomer', e.target.value)}
                  className={`w-full px-4 py-2.5 border rounded-lg ${errors.toCustomer ? 'border-red-500' : 'border-gray-300'
                    }`}
                  placeholder="Enter customer name"
                />
                {errors.toCustomer && (
                  <p className="mt-1 text-sm text-red-500">{errors.toCustomer}</p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Contact Person <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={formData.toContactPerson}
                  onChange={(e) => handleInputChange('toContactPerson', e.target.value)}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  placeholder="Enter contact person"
                />
              </div>

              <div className="col-span-2">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Address <span className="text-red-500">*</span>
                </label>
                <textarea
                  value={formData.toAddress}
                  onChange={(e) => handleInputChange('toAddress', e.target.value)}
                  rows={2}
                  className={`w-full px-4 py-2.5 border rounded-lg ${errors.toAddress ? 'border-red-500' : 'border-gray-300'
                    }`}
                  placeholder="Enter delivery address"
                />
                {errors.toAddress && (
                  <p className="mt-1 text-sm text-red-500">{errors.toAddress}</p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  City <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={formData.toCity}
                  onChange={(e) => handleInputChange('toCity', e.target.value)}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  placeholder="Enter city"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  State <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={formData.toState}
                  onChange={(e) => handleInputChange('toState', e.target.value)}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  placeholder="Enter state"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Pincode <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={formData.toPincode}
                  onChange={(e) => handleInputChange('toPincode', e.target.value)}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  placeholder="831007"
                  maxLength={6}
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Contact Phone <span className="text-red-500">*</span>
                </label>
                <input
                  type="tel"
                  value={formData.toContactPhone}
                  onChange={(e) => handleInputChange('toContactPhone', e.target.value)}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  placeholder="+91 98765 22222"
                />
              </div>
            </div>
          </div>

          {/* Schedule Details */}
          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <div className="flex items-center gap-3 mb-2">
              <div>
                <h2 className="text-base font-semibold text-gray-900">Schedule Details</h2>
                <p className="text-sm text-gray-600">Set pickup and delivery schedule</p>
              </div>
            </div>

            <div className="grid grid-cols-4 gap-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Scheduled Pickup Date <span className="text-red-500">*</span>
                </label>
                <input
                  type="date"
                  value={formData.scheduledPickupDate}
                  onChange={(e) => handleInputChange('scheduledPickupDate', e.target.value)}
                  className={`w-full px-4 py-2.5 border rounded-lg ${errors.scheduledPickupDate ? 'border-red-500' : 'border-gray-300'
                    }`}
                  min={new Date().toISOString().split('T')[0]}
                />
                {errors.scheduledPickupDate && (
                  <p className="mt-1 text-sm text-red-500">{errors.scheduledPickupDate}</p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Pickup Time <span className="text-red-500">*</span>
                </label>
                <input
                  type="time"
                  value={formData.scheduledPickupTime}
                  onChange={(e) => handleInputChange('scheduledPickupTime', e.target.value)}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Expected Delivery Date <span className="text-red-500">*</span>
                </label>
                <input
                  type="date"
                  value={formData.expectedDeliveryDate}
                  onChange={(e) => handleInputChange('expectedDeliveryDate', e.target.value)}
                  className={`w-full px-4 py-2.5 border rounded-lg ${errors.expectedDeliveryDate ? 'border-red-500' : 'border-gray-300'
                    }`}
                  min={formData.scheduledPickupDate || new Date().toISOString().split('T')[0]}
                />
                {errors.expectedDeliveryDate && (
                  <p className="mt-1 text-sm text-red-500">{errors.expectedDeliveryDate}</p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Delivery Time <span className="text-red-500">*</span>
                </label>
                <input
                  type="time"
                  value={formData.expectedDeliveryTime}
                  onChange={(e) => handleInputChange('expectedDeliveryTime', e.target.value)}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Shipment Type <span className="text-red-500">*</span>
                </label>
                <select
                  value={formData.shipmentType}
                  onChange={(e) => handleInputChange('shipmentType', e.target.value)}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                >
                  {shipmentTypes.map(type => (
                    <option key={type} value={type}>{type}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Service Type <span className="text-red-500">*</span>
                </label>
                <select
                  value={formData.serviceType}
                  onChange={(e) => handleInputChange('serviceType', e.target.value)}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                >
                  {serviceTypes.map(type => (
                    <option key={type} value={type}>{type}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Payment Terms <span className="text-red-500">*</span>
                </label>
                <select
                  value={formData.paymentTerms}
                  onChange={(e) => handleInputChange('paymentTerms', e.target.value)}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                >
                  {paymentTermsOptions.map(term => (
                    <option key={term} value={term}>{term}</option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Items Section */}
          <fieldset disabled={linesLocked} className="contents">
          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-3">
                <div>
                  <h2 className="text-base font-semibold text-gray-900">Shipment Items</h2>
                  <p className="text-sm text-gray-600">Add items to this shipment</p>
                </div>
              </div>
              <div className="flex gap-3">
                <Button
                  type="button"
                  onClick={() => setShowItemSearch(true)}
                >
                  <Search />
                  Search Items
                </Button>
                <Button
                  type="button"
                  onClick={addManualItem}
                >
                  <Plus />
                  Add Manual
                </Button>
              </div>
            </div>

            {errors.items && (
              <div className="mb-2 p-3 bg-red-50 border border-red-200 rounded-lg flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-red-600" />
                <span className="text-sm text-red-700">{errors.items}</span>
              </div>
            )}

            <div className="space-y-2">
              {items.map((item, index) => (
                <div key={item.id} className="p-3 bg-gray-50 rounded-lg border border-gray-200">
                  <div className="flex items-start justify-between mb-2">
                    <h4 className="font-semibold text-gray-900">Item {index + 1}</h4>
                    <Button
                      variant="ghost"
                      size="icon"
                      type="button"
                      onClick={() => removeItem(index)}
                      className="text-red-700"
                    >
                      <Trash2 />
                    </Button>
                  </div>

                  <div className="grid grid-cols-6 gap-2">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Item Code <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        value={item.itemCode}
                        onChange={(e) => handleItemChange(index, 'itemCode', e.target.value)}
                        className={`w-full px-3 py-2 border rounded-lg ${errors[`item_${index}_code`] ? 'border-red-500' : 'border-gray-300'
                          }`}
                        placeholder="RM-001"
                      />
                      {errors[`item_${index}_code`] && (
                        <p className="mt-1 text-xs text-red-500">{errors[`item_${index}_code`]}</p>
                      )}
                    </div>

                    <div className="col-span-2">
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Item Name <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        value={item.itemName}
                        onChange={(e) => handleItemChange(index, 'itemName', e.target.value)}
                        className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                        placeholder="Enter item name"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Quantity <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="number"
                        value={item.quantity || ''}
                        onChange={(e) => handleItemChange(index, 'quantity', parseFloat(e.target.value) || 0)}
                        className={`w-full px-3 py-2 border rounded-lg ${errors[`item_${index}_quantity`] ? 'border-red-500' : 'border-gray-300'
                          }`}
                        placeholder="0"
                        min="0"
                      />
                      {errors[`item_${index}_quantity`] && (
                        <p className="mt-1 text-xs text-red-500">{errors[`item_${index}_quantity`]}</p>
                      )}
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Weight (kg) <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="number"
                        value={item.weight || ''}
                        onChange={(e) => handleItemChange(index, 'weight', parseFloat(e.target.value) || 0)}
                        className={`w-full px-3 py-2 border rounded-lg ${errors[`item_${index}_weight`] ? 'border-red-500' : 'border-gray-300'
                          }`}
                        placeholder="0"
                        min="0"
                        step="0.01"
                      />
                      {errors[`item_${index}_weight`] && (
                        <p className="mt-1 text-xs text-red-500">{errors[`item_${index}_weight`]}</p>
                      )}
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Volume (m³)
                      </label>
                      <input
                        type="number"
                        value={item.volume || ''}
                        onChange={(e) => handleItemChange(index, 'volume', parseFloat(e.target.value) || 0)}
                        className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                        placeholder="0"
                        min="0"
                        step="0.01"
                      />
                    </div>

                    <div className="col-span-2">
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Package Type
                      </label>
                      <select
                        value={item.packageType}
                        onChange={(e) => handleItemChange(index, 'packageType', e.target.value)}
                        className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                      >
                        {packageTypes.map(type => (
                          <option key={type} value={type}>{type}</option>
                        ))}
                      </select>
                    </div>

                    <div className="col-span-4">
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Remarks
                      </label>
                      <input
                        type="text"
                        value={item.remarks}
                        onChange={(e) => handleItemChange(index, 'remarks', e.target.value)}
                        className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                        placeholder="Any special handling instructions"
                      />
                    </div>
                  </div>
                </div>
              ))}

              {items.length === 0 && (
                <div className="text-center py-6 bg-gray-50 rounded-lg border-2 border-dashed border-gray-300">
                  <Package className="w-5 h-5 text-gray-400 mb-3" />
                  <p className="text-gray-600 mb-2">No items added yet</p>
                  <Button
                    type="button"
                    onClick={() => setShowItemSearch(true)}
                  >
                    Search & Add Items
                  </Button>
                </div>
              )}
            </div>
          </div>
          </fieldset>

          {/* Charges Section */}
          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-3">
                <div>
                  <h2 className="text-base font-semibold text-gray-900">Charges & Insurance</h2>
                  <p className="text-sm text-gray-600">Calculate freight and additional charges</p>
                </div>
              </div>
              <Button
                type="button"
                onClick={handleCalculateFreight}
                disabled={items.length === 0 || estimating}
              >
                <Calculator />
                Calculate Freight
              </Button>
            </div>

            <div className="grid grid-cols-3 gap-3 mb-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Freight Charges ({currencySign()}) <span className="text-red-500">*</span>
                </label>
                <input
                  type="number"
                  value={formData.freightCharges || ''}
                  onChange={(e) => handleInputChange('freightCharges', parseFloat(e.target.value) || 0)}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  placeholder="0.00"
                  min="0"
                  step="0.01"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Loading Charges ({currencySign()})
                </label>
                <input
                  type="number"
                  value={formData.loadingCharges || ''}
                  onChange={(e) => handleInputChange('loadingCharges', parseFloat(e.target.value) || 0)}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  placeholder="0.00"
                  min="0"
                  step="0.01"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Unloading Charges ({currencySign()})
                </label>
                <input
                  type="number"
                  value={formData.unloadingCharges || ''}
                  onChange={(e) => handleInputChange('unloadingCharges', parseFloat(e.target.value) || 0)}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  placeholder="0.00"
                  min="0"
                  step="0.01"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Packaging Charges ({currencySign()})
                </label>
                <input
                  type="number"
                  value={formData.packagingCharges || ''}
                  onChange={(e) => handleInputChange('packagingCharges', parseFloat(e.target.value) || 0)}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  placeholder="0.00"
                  min="0"
                  step="0.01"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Other Charges ({currencySign()})
                </label>
                <input
                  type="number"
                  value={formData.otherCharges || ''}
                  onChange={(e) => handleInputChange('otherCharges', parseFloat(e.target.value) || 0)}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  placeholder="0.00"
                  min="0"
                  step="0.01"
                />
              </div>
            </div>

            <div className="p-3 bg-blue-50 rounded-lg border border-blue-200 mb-3">
              <div className="flex items-center gap-2 mb-3">
                <input
                  type="checkbox"
                  id="insuranceRequired"
                  checked={formData.insuranceRequired}
                  onChange={(e) => handleInputChange('insuranceRequired', e.target.checked)}
                  className="w-4 h-4 text-blue-600 rounded"
                />
                <label htmlFor="insuranceRequired" className="font-semibold text-blue-900">
                  Insurance Required
                </label>
              </div>

              {formData.insuranceRequired && (
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-sm font-medium text-blue-900 mb-2">
                      Insurance Value ({currencySign()})
                    </label>
                    <input
                      type="number"
                      value={formData.insuranceValue || ''}
                      onChange={(e) => handleInputChange('insuranceValue', parseFloat(e.target.value) || 0)}
                      className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                      placeholder="0.00"
                      min="0"
                      step="0.01"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-blue-900 mb-2">
                      Insurance Charges ({currencySign()})
                    </label>
                    <input
                      type="number"
                      value={formData.insuranceCharges || ''}
                      onChange={(e) => handleInputChange('insuranceCharges', parseFloat(e.target.value) || 0)}
                      className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                      placeholder="0.00"
                      min="0"
                      step="0.01"
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-sm text-gray-600 font-medium mb-1">Total Estimated Charges</div>
                  <div className="text-xl font-semibold text-gray-900">
                    {currencySign()}{(totals.totalCharges ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </div>
                </div>
                <CheckCircle2 className="h-4 w-4 text-gray-400" />
              </div>
            </div>
          </div>

          {/* Additional Information */}
          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <div className="flex items-center gap-3 mb-2">
              <div>
                <h2 className="text-base font-semibold text-gray-900">Additional Information</h2>
                <p className="text-sm text-gray-600">Special instructions and remarks</p>
              </div>
            </div>

            <div className="space-y-2">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Special Instructions
                </label>
                <textarea
                  value={formData.specialInstructions}
                  onChange={(e) => handleInputChange('specialInstructions', e.target.value)}
                  rows={3}
                  className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
                  placeholder="Any special handling or delivery instructions"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Remarks
                </label>
                <textarea
                  value={formData.remarks}
                  onChange={(e) => handleInputChange('remarks', e.target.value)}
                  rows={2}
                  className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
                  placeholder="Additional remarks or notes"
                />
              </div>
            </div>
          </div>

          {/* Form Actions */}
          <div className="flex justify-end gap-3">
            <Button
              variant="ghost"
              type="button"
              onClick={handleCancel}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isLoading || !!loadError}
            >
              {isLoading ? (
                <>
                  <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  {editing ? 'Saving...' : 'Creating Shipment...'}
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  {editing ? 'Save Changes' : 'Create Shipment'}
                </>
              )}
            </Button>
          </div>
        </form>
      </div>

      {/* Order Search Modal */}
      {showOrderSearch && (
        <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg w-full max-w-3xl max-h-[80vh] overflow-hidden">
            <div className="p-3 border-b border-gray-200">
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-sm font-semibold text-gray-900">Select Order</h3>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setShowOrderSearch(false)}
                >
                  <X />
                </Button>
              </div>
              <input
                type="text"
                value={orderSearchQuery}
                onChange={(e) => setOrderSearchQuery(e.target.value)}
                placeholder="Search by order number or customer name..."
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              />
            </div>
            <div className="overflow-y-auto max-h-96 p-3">
              <div className="space-y-2">
                {ordersLoading && (
                  <div className="p-3 text-center text-gray-500 text-sm">Loading orders…</div>
                )}
                {!ordersLoading && filteredOrders.length === 0 && (
                  <div className="p-3 text-center text-gray-500 text-sm">No orders found.</div>
                )}
                {!ordersLoading && filteredOrders.map(order => (
                  <button
                    key={order.id}
                    type="button"
                    onClick={() => handleOrderSelect(order)}
                    className="w-full p-3 border border-gray-200 rounded-lg hover:border-blue-500 hover:bg-blue-50 text-left"
                  >
                    <div className="flex items-start justify-between">
                      <div>
                        <div className="font-semibold text-gray-900 mb-1">{order.id}</div>
                        <div className="text-sm text-gray-600">{order.customer}</div>
                        <div className="text-xs text-gray-500 mt-1">
                          {order.date} • {order.items} items • {currencySign(order.currency)}{(order.amount ?? 0).toLocaleString()}
                        </div>
                      </div>
                      <ShoppingCart className="w-4 h-4 text-gray-400" />
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Item Search Modal */}
      {showItemSearch && (
        <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg w-full max-w-3xl max-h-[80vh] overflow-hidden">
            <div className="p-3 border-b border-gray-200">
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-sm font-semibold text-gray-900">Search Stock Items</h3>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setShowItemSearch(false)}
                >
                  <X />
                </Button>
              </div>
              <input
                type="text"
                value={itemSearchQuery}
                onChange={(e) => setItemSearchQuery(e.target.value)}
                placeholder="Search by item code or name..."
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              />
            </div>
            <div className="overflow-y-auto max-h-96 p-3">
              <div className="space-y-2">
                {stockItemsLoading && (
                  <div className="p-3 text-center text-gray-500 text-sm">Loading items…</div>
                )}
                {!stockItemsLoading && filteredStockItems.map(item => (
                  <button
                    key={item.code}
                    type="button"
                    onClick={() => handleStockItemSelect(item)}
                    className="w-full p-3 border border-gray-200 rounded-lg hover:border-blue-500 hover:bg-blue-50 text-left"
                  >
                    <div className="flex items-start justify-between">
                      <div>
                        <div className="font-semibold text-gray-900 mb-1">{item.code}</div>
                        <div className="text-sm text-gray-600">{item.name}</div>
                        <div className="text-xs text-gray-500 mt-1">
                          Stock: {item.stock} • Weight: {item.weight}kg • Volume: {item.volume}m³
                        </div>
                      </div>
                      <Package className="w-4 h-4 text-gray-400" />
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
