'use client';
import { Button } from '@/components/ui/button';
import { use } from 'react';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { LogisticsService } from '@/services/logistics.service';
import { logisticsInsightsService } from '@/services/logistics-insights.service';
import { EMPTY_CARRIER_FORM, carrierPayload, carrierToForm, type CarrierForm } from '@/components/logistics/carrier-form';
import { ArrowLeft, Save, X, Phone, Mail, Globe, CheckCircle2, AlertTriangle } from 'lucide-react';

export default function EditCarrierPage({ params: paramsPromise }: { params: Promise<{ id: string }> }) {
  const params = use(paramsPromise);
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const [formData, setFormData] = useState<CarrierForm>(EMPTY_CARRIER_FORM);
  const [loadedStatus, setLoadedStatus] = useState<CarrierForm['status'] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Available options
  const carrierTypes = [
    'Courier Service',
    'Freight Forwarder',
    'Logistics Provider',
    'Transportation Company',
    'Express Delivery',
    'International Shipper',
  ];

  const allServiceTypes = [
    'Express',
    'Surface',
    'Surface Premium',
    'Air Express',
    'Same Day',
    'Next Day',
    'International',
    'Standard',
  ];

  const allTransportModes = ['Air', 'Surface', 'Rail', 'Sea', 'Multimodal'];

  const indianStates = [
    'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh',
    'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jharkhand',
    'Karnataka', 'Kerala', 'Madhya Pradesh', 'Maharashtra', 'Manipur',
    'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Punjab',
    'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura',
    'Uttar Pradesh', 'Uttarakhand', 'West Bengal', 'Delhi',
  ];

  useEffect(() => {
    let active = true;
    logisticsInsightsService
      .carrier(String(params.id))
      .then((c) => {
        if (!active) return;
        const form = carrierToForm(c);
        setFormData(form);
        setLoadedStatus(form.status);
      })
      .catch((err: any) => {
        if (active) setLoadError(err?.response?.status === 404 ? 'Carrier not found' : 'Failed to load the carrier');
      });
    return () => {
      active = false;
    };
  }, [params.id]);

  const handleInputChange = (field: keyof CarrierForm, value: any) => {
    setFormData(prev => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors(prev => ({ ...prev, [field]: '' }));
    }
  };

  const handleServiceTypeToggle = (serviceType: string) => {
    setFormData(prev => ({
      ...prev,
      serviceTypes: prev.serviceTypes.includes(serviceType)
        ? (prev.serviceTypes ?? []).filter(s => s !== serviceType)
        : [...prev.serviceTypes, serviceType]
    }));
  };

  const handleTransportModeToggle = (mode: string) => {
    setFormData(prev => ({
      ...prev,
      transportModes: prev.transportModes.includes(mode)
        ? (prev.transportModes ?? []).filter(m => m !== mode)
        : [...prev.transportModes, mode]
    }));
  };

  const validateForm = (): boolean => {
    const newErrors: Record<string, string> = {};

    if (!formData.carrierName.trim()) newErrors.carrierName = 'Carrier name is required';
    if (!formData.carrierType) newErrors.carrierType = 'Carrier type is required';
    if (!formData.contactPerson.trim()) newErrors.contactPerson = 'Contact person is required';

    if (!formData.email.trim()) {
      newErrors.email = 'Email is required';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
      newErrors.email = 'Invalid email format';
    }

    if (!formData.phone.trim()) {
      newErrors.phone = 'Phone number is required';
    } else if (!/^[+]?[\d\s-]{10,}$/.test(formData.phone)) {
      newErrors.phone = 'Invalid phone number';
    }

    if (!formData.address.trim()) newErrors.address = 'Address is required';
    if (!formData.city.trim()) newErrors.city = 'City is required';
    if (!formData.state) newErrors.state = 'State is required';
    if (!formData.pincode.trim()) {
      newErrors.pincode = 'Pincode is required';
    } else if (!/^\d{6}$/.test(formData.pincode)) {
      newErrors.pincode = 'Pincode must be 6 digits';
    }

    if ((formData.serviceTypes ?? []).length === 0) {
      newErrors.serviceTypes = 'Select at least one service type';
    }

    if ((formData.transportModes ?? []).length === 0) {
      newErrors.transportModes = 'Select at least one transport mode';
    }

    if (formData.gstNumber && !/^\d{2}[A-Z]{5}\d{4}[A-Z]{1}\d{1}[Z]{1}[A-Z\d]{1}$/.test(formData.gstNumber)) {
      newErrors.gstNumber = 'Invalid GST number format';
    }

    if (formData.panNumber && !/^[A-Z]{5}\d{4}[A-Z]{1}$/.test(formData.panNumber)) {
      newErrors.panNumber = 'Invalid PAN number format';
    }

    if (formData.ifscCode && !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(formData.ifscCode)) {
      newErrors.ifscCode = 'Invalid IFSC code format';
    }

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
      await LogisticsService.updateTransportCompany(String(params.id), carrierPayload(formData));
      if (loadedStatus && formData.status !== loadedStatus) {
        await logisticsInsightsService.setCarrierActive(String(params.id), formData.status === 'active');
      }
      router.push(`/logistics/carriers/view/${params.id}`);
    } catch (err) {
      setErrors((prev) => ({ ...prev, submit: err instanceof Error ? err.message : 'Failed to save the carrier' }));
    } finally {
      setIsLoading(false);
    }
  };

  const handleCancel = () => {
    router.push(`/logistics/carriers/view/${params.id}`);
  };

  return (
    <div className="p-3">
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
              <h1 className="text-xl font-semibold text-gray-900">Edit Carrier</h1>
              <p className="text-gray-600 mt-1">Update carrier information and settings</p>
              {(errors.submit || loadError) && <p className="mt-1 text-sm text-red-600">{errors.submit || loadError}</p>}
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
              disabled={isLoading}
            >
              {isLoading ? (
                <>
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  Saving...
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  Save Changes
                </>
              )}
            </Button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-2">
          {/* Basic Information */}
          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <div className="flex items-center gap-3 mb-2">
              <div>
                <h2 className="text-base font-semibold text-gray-900">Basic Information</h2>
                <p className="text-sm text-gray-600">Carrier details and identification</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Carrier Code <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={formData.carrierCode}
                  disabled
                  className="h-8 w-full bg-gray-50 text-gray-500 rounded border border-gray-300 px-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Status <span className="text-red-500">*</span>
                </label>
                <select
                  value={formData.status}
                  onChange={(e) => handleInputChange('status', e.target.value)}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                >
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                  <option value="suspended">Suspended</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Carrier Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={formData.carrierName}
                  onChange={(e) => handleInputChange('carrierName', e.target.value)}
                  className={`w-full px-4 py-2.5 border rounded-lg ${errors.carrierName ? 'border-red-500' : 'border-gray-300'
                    }`}
                  placeholder="Enter carrier name"
                />
                {errors.carrierName && (
                  <p className="mt-1 text-sm text-red-500">{errors.carrierName}</p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Carrier Type <span className="text-red-500">*</span>
                </label>
                <select
                  value={formData.carrierType}
                  onChange={(e) => handleInputChange('carrierType', e.target.value)}
                  className={`w-full px-4 py-2.5 border rounded-lg ${errors.carrierType ? 'border-red-500' : 'border-gray-300'
                    }`}
                >
                  <option value="">Select carrier type</option>
                  {carrierTypes.map(type => (
                    <option key={type} value={type}>{type}</option>
                  ))}
                </select>
                {errors.carrierType && (
                  <p className="mt-1 text-sm text-red-500">{errors.carrierType}</p>
                )}
              </div>
            </div>
          </div>

          {/* Contact Information */}
          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <div className="flex items-center gap-3 mb-2">
              <div>
                <h2 className="text-base font-semibold text-gray-900">Contact Information</h2>
                <p className="text-sm text-gray-600">Primary contact details</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Contact Person <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={formData.contactPerson}
                  onChange={(e) => handleInputChange('contactPerson', e.target.value)}
                  className={`w-full px-4 py-2.5 border rounded-lg ${errors.contactPerson ? 'border-red-500' : 'border-gray-300'
                    }`}
                  placeholder="Enter contact person name"
                />
                {errors.contactPerson && (
                  <p className="mt-1 text-sm text-red-500">{errors.contactPerson}</p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Email <span className="text-red-500">*</span>
                </label>
                <input
                  type="email"
                  value={formData.email}
                  onChange={(e) => handleInputChange('email', e.target.value)}
                  className={`w-full px-4 py-2.5 border rounded-lg ${errors.email ? 'border-red-500' : 'border-gray-300'
                    }`}
                  placeholder="contact@carrier.com"
                />
                {errors.email && (
                  <p className="mt-1 text-sm text-red-500">{errors.email}</p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Phone <span className="text-red-500">*</span>
                </label>
                <input
                  type="tel"
                  value={formData.phone}
                  onChange={(e) => handleInputChange('phone', e.target.value)}
                  className={`w-full px-4 py-2.5 border rounded-lg ${errors.phone ? 'border-red-500' : 'border-gray-300'
                    }`}
                  placeholder="+91 98765 43210"
                />
                {errors.phone && (
                  <p className="mt-1 text-sm text-red-500">{errors.phone}</p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Website
                </label>
                <input
                  type="text"
                  value={formData.website}
                  onChange={(e) => handleInputChange('website', e.target.value)}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  placeholder="www.carrier.com"
                />
              </div>
            </div>
          </div>

          {/* Address Information */}
          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <div className="flex items-center gap-3 mb-2">
              <div>
                <h2 className="text-base font-semibold text-gray-900">Address Information</h2>
                <p className="text-sm text-gray-600">Carrier location details</p>
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Address <span className="text-red-500">*</span>
                </label>
                <textarea
                  value={formData.address}
                  onChange={(e) => handleInputChange('address', e.target.value)}
                  rows={2}
                  className={`w-full px-4 py-2.5 border rounded-lg ${errors.address ? 'border-red-500' : 'border-gray-300'
                    }`}
                  placeholder="Enter full address"
                />
                {errors.address && (
                  <p className="mt-1 text-sm text-red-500">{errors.address}</p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    City <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={formData.city}
                    onChange={(e) => handleInputChange('city', e.target.value)}
                    className={`w-full px-4 py-2.5 border rounded-lg ${errors.city ? 'border-red-500' : 'border-gray-300'
                      }`}
                    placeholder="Enter city"
                  />
                  {errors.city && (
                    <p className="mt-1 text-sm text-red-500">{errors.city}</p>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    State <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={formData.state}
                    onChange={(e) => handleInputChange('state', e.target.value)}
                    className={`w-full px-4 py-2.5 border rounded-lg ${errors.state ? 'border-red-500' : 'border-gray-300'
                      }`}
                  >
                    <option value="">Select state</option>
                    {indianStates.map(state => (
                      <option key={state} value={state}>{state}</option>
                    ))}
                  </select>
                  {errors.state && (
                    <p className="mt-1 text-sm text-red-500">{errors.state}</p>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Pincode <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={formData.pincode}
                    onChange={(e) => handleInputChange('pincode', e.target.value)}
                    className={`w-full px-4 py-2.5 border rounded-lg ${errors.pincode ? 'border-red-500' : 'border-gray-300'
                      }`}
                    placeholder="110003"
                    maxLength={6}
                  />
                  {errors.pincode && (
                    <p className="mt-1 text-sm text-red-500">{errors.pincode}</p>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Country <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={formData.country}
                    onChange={(e) => handleInputChange('country', e.target.value)}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                    placeholder="India"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Service Information */}
          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <div className="flex items-center gap-3 mb-2">
              <div>
                <h2 className="text-base font-semibold text-gray-900">Service Information</h2>
                <p className="text-sm text-gray-600">Services offered and coverage</p>
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-3">
                  Service Types <span className="text-red-500">*</span>
                </label>
                <div className="grid grid-cols-4 gap-2">
                  {allServiceTypes.map(service => (
                    <button
                      key={service}
                      type="button"
                      onClick={() => handleServiceTypeToggle(service)}
                      className={`px-4 py-2.5 rounded-lg border-2 font-medium ${formData.serviceTypes.includes(service)
                          ? 'bg-blue-50 border-blue-500 text-blue-700'
                          : 'bg-white border-gray-300 text-gray-700 hover:border-gray-400'
                        }`}
                    >
                      {service}
                    </button>
                  ))}
                </div>
                {errors.serviceTypes && (
                  <p className="mt-2 text-sm text-red-500">{errors.serviceTypes}</p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-3">
                  Transport Modes <span className="text-red-500">*</span>
                </label>
                <div className="grid grid-cols-5 gap-2">
                  {allTransportModes.map(mode => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => handleTransportModeToggle(mode)}
                      className={`px-4 py-2.5 rounded-lg border-2 font-medium ${formData.transportModes.includes(mode)
                          ? 'bg-green-50 border-green-500 text-green-700'
                          : 'bg-white border-gray-300 text-gray-700 hover:border-gray-400'
                        }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
                {errors.transportModes && (
                  <p className="mt-2 text-sm text-red-500">{errors.transportModes}</p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Coverage Area <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={formData.coverageArea}
                  onChange={(e) => handleInputChange('coverageArea', e.target.value)}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  placeholder="e.g., Pan India, Regional, International"
                />
              </div>
            </div>
          </div>

          {/* Tax Information */}
          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <div className="flex items-center gap-3 mb-2">
              <div>
                <h2 className="text-base font-semibold text-gray-900">Tax Information</h2>
                <p className="text-sm text-gray-600">GST and PAN details</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  GST Number
                </label>
                <input
                  type="text"
                  value={formData.gstNumber}
                  onChange={(e) => handleInputChange('gstNumber', e.target.value.toUpperCase())}
                  className={`w-full px-4 py-2.5 border rounded-lg uppercase font-mono ${errors.gstNumber ? 'border-red-500' : 'border-gray-300'
                    }`}
                  placeholder="07AAACB1234F1Z5"
                  maxLength={15}
                />
                {errors.gstNumber && (
                  <p className="mt-1 text-sm text-red-500">{errors.gstNumber}</p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  PAN Number
                </label>
                <input
                  type="text"
                  value={formData.panNumber}
                  onChange={(e) => handleInputChange('panNumber', e.target.value.toUpperCase())}
                  className={`w-full px-4 py-2.5 border rounded-lg uppercase font-mono ${errors.panNumber ? 'border-red-500' : 'border-gray-300'
                    }`}
                  placeholder="AAACB1234F"
                  maxLength={10}
                />
                {errors.panNumber && (
                  <p className="mt-1 text-sm text-red-500">{errors.panNumber}</p>
                )}
              </div>
            </div>
          </div>

          {/* Bank Information */}
          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <div className="flex items-center gap-3 mb-2">
              <div>
                <h2 className="text-base font-semibold text-gray-900">Bank Information</h2>
                <p className="text-sm text-gray-600">Payment and banking details</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Bank Name
                </label>
                <input
                  type="text"
                  value={formData.bankName}
                  onChange={(e) => handleInputChange('bankName', e.target.value)}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  placeholder="Enter bank name"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Account Number
                </label>
                <input
                  type="text"
                  value={formData.accountNumber}
                  onChange={(e) => handleInputChange('accountNumber', e.target.value)}
                  className="h-8 w-full font-mono rounded border border-gray-300 px-2 text-sm"
                  placeholder="12345678901234"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  IFSC Code
                </label>
                <input
                  type="text"
                  value={formData.ifscCode}
                  onChange={(e) => handleInputChange('ifscCode', e.target.value.toUpperCase())}
                  className={`w-full px-4 py-2.5 border rounded-lg uppercase font-mono ${errors.ifscCode ? 'border-red-500' : 'border-gray-300'
                    }`}
                  placeholder="HDFC0001234"
                  maxLength={11}
                />
                {errors.ifscCode && (
                  <p className="mt-1 text-sm text-red-500">{errors.ifscCode}</p>
                )}
              </div>
            </div>
          </div>

          {/* Additional Information */}
          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <div className="flex items-center gap-3 mb-2">
              <div>
                <h2 className="text-base font-semibold text-gray-900">Additional Information</h2>
                <p className="text-sm text-gray-600">Notes and remarks</p>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Remarks
              </label>
              <textarea
                value={formData.remarks}
                onChange={(e) => handleInputChange('remarks', e.target.value)}
                rows={4}
                className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
                placeholder="Any additional notes or remarks about this carrier"
              />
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
              disabled={isLoading}
            >
              {isLoading ? (
                <>
                  <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  Saving Changes...
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  Save Changes
                </>
              )}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
