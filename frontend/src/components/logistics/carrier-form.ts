/**
 * The carrier (transport company) add/edit form and its mapping to and from
 * /logistics/transport-companies. Everything the form shows is saved.
 */
export interface CarrierForm {
  carrierCode: string;
  carrierName: string;
  carrierType: string;
  status: 'active' | 'inactive';
  contactPerson: string;
  email: string;
  phone: string;
  website: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  country: string;
  serviceTypes: string[];
  coverageArea: string;
  transportModes: string[];
  gstNumber: string;
  panNumber: string;
  bankName: string;
  accountNumber: string;
  ifscCode: string;
  remarks: string;
}

export const EMPTY_CARRIER_FORM: CarrierForm = {
  carrierCode: '',
  carrierName: '',
  carrierType: '',
  status: 'active',
  contactPerson: '',
  email: '',
  phone: '',
  website: '',
  address: '',
  city: '',
  state: '',
  pincode: '',
  country: 'India',
  serviceTypes: [],
  coverageArea: '',
  transportModes: [],
  gstNumber: '',
  panNumber: '',
  bankName: '',
  accountNumber: '',
  ifscCode: '',
  remarks: '',
};

const COMPANY_TYPE_MAP: Record<string, string> = {
  'fleet owner': 'Fleet Owner',
  broker: 'Broker',
  'freight forwarder': 'Freight Forwarder',
  '3pl': '3PL',
  courier: 'Courier',
  'courier service': 'Courier',
  'express delivery': 'Courier',
  rail: 'Rail',
  air: 'Air',
  sea: 'Sea',
};

/** The form's label for a stored company type. */
const TYPE_LABEL: Record<string, string> = {
  'Fleet Owner': 'Transportation Company',
  Broker: 'Logistics Provider',
  'Freight Forwarder': 'Freight Forwarder',
  '3PL': 'Logistics Provider',
  Courier: 'Courier Service',
  Rail: 'Transportation Company',
  Air: 'Express Delivery',
  Sea: 'International Shipper',
};

const SERVICE_TYPE_MAP: Record<string, string> = {
  road: 'Road',
  surface: 'Road',
  'surface premium': 'Road',
  rail: 'Rail',
  air: 'Air',
  'air express': 'Air',
  express: 'Air',
  sea: 'Sea',
  courier: 'Courier',
  multimodal: 'Multimodal',
};

/** Stored service type as the form's transport mode. */
const MODE_LABEL: Record<string, string> = { Road: 'Surface', Rail: 'Rail', Air: 'Air', Sea: 'Sea', Multimodal: 'Multimodal', Courier: 'Surface' };

export function carrierPayload(f: CarrierForm): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    companyCode: f.carrierCode,
    companyName: f.carrierName,
    address: f.address,
    city: f.city,
    state: f.state,
    postalCode: f.pincode,
    country: f.country,
    email: f.email,
    phone: f.phone,
    contactPersonName: f.contactPerson,
    contactPersonEmail: f.email,
    contactPersonPhone: f.phone,
  };
  const mappedType = COMPANY_TYPE_MAP[(f.carrierType || '').toLowerCase()];
  if (mappedType) payload.companyType = mappedType;
  const services = Array.from(
    new Set(
      [...f.serviceTypes, ...f.transportModes]
        .map((s) => SERVICE_TYPE_MAP[(s || '').toLowerCase()])
        .filter((s): s is string => Boolean(s)),
    ),
  );
  payload.serviceTypes = services.length > 0 ? services : ['Road'];
  if (f.website) payload.website = f.website;
  if (f.gstNumber) payload.gstNumber = f.gstNumber;
  if (f.panNumber) payload.panNumber = f.panNumber;
  if (f.coverageArea) payload.serviceAreas = [f.coverageArea];
  payload.bankName = f.bankName || undefined;
  payload.accountNumber = f.accountNumber || undefined;
  payload.ifscCode = f.ifscCode || undefined;
  payload.notes = f.remarks || undefined;
  return payload;
}

/** A stored transport company as the edit form. */
export function carrierToForm(c: Record<string, any>): CarrierForm {
  const services: string[] = Array.isArray(c.serviceTypes) ? c.serviceTypes : [];
  const areas: string[] = Array.isArray(c.serviceAreas) ? c.serviceAreas : [];
  return {
    ...EMPTY_CARRIER_FORM,
    carrierCode: c.companyCode ?? '',
    carrierName: c.companyName ?? '',
    carrierType: TYPE_LABEL[c.companyType] ?? '',
    status: c.isActive === false || /inactive|blacklisted|suspended/i.test(String(c.status ?? '')) ? 'inactive' : 'active',
    contactPerson: c.contactPersonName ?? '',
    email: c.email ?? c.contactPersonEmail ?? '',
    phone: c.phone ?? c.contactPersonPhone ?? '',
    website: c.website ?? '',
    address: c.address ?? '',
    city: c.city ?? '',
    state: c.state ?? '',
    pincode: c.postalCode ?? '',
    country: c.country ?? 'India',
    serviceTypes: [],
    transportModes: Array.from(new Set(services.map((s) => MODE_LABEL[s]).filter(Boolean))),
    coverageArea: areas[0] ?? '',
    gstNumber: c.gstNumber ?? '',
    panNumber: c.panNumber ?? '',
    bankName: c.bankName ?? '',
    accountNumber: c.accountNumber ?? '',
    ifscCode: c.ifscCode ?? '',
    remarks: c.notes ?? '',
  };
}
