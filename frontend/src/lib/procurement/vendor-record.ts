/** What the vendor screens type in and what the vendor record keeps, in one place for add, edit and view. */

export interface VendorCertifications {
  iso9001: boolean;
  iso14001: boolean;
  ohsas18001: boolean;
  other: string[];
}

export interface VendorFormFields extends Omit<VendorCertifications, 'other'> {
  legalName: string;
  tradeName: string;
  vendorCode: string;
  gstNumber: string;
  panNumber: string;
  cinNumber: string;
  msmeRegistration: string;
  website: string;
  contactPersons: unknown[];
  addresses: unknown[];
  bankName: string;
  bankBranch: string;
  accountNumber: string;
  ifscCode: string;
  accountType: string;
  paymentNetDays: number;
  paymentMethod: string;
  discountTerms: string;
  categories: string[];
  specificMaterials: string[];
  otherCertifications: string[];
  notes: string;
  qualityAcceptanceCriteria?: string;
  inspectionRequirements?: string;
}

/** Certifications come as { iso9001, ... } flags or as a list of names. */
export function toCertifications(value: unknown, raw: Record<string, unknown>): VendorCertifications {
  const iso9001 = raw.isISO9001Certified === true;
  const iso14001 = raw.isISO14001Certified === true;
  if (Array.isArray(value)) {
    const names = value
      .map((c) => (typeof c === 'string' ? c : String((c as { name?: string })?.name ?? '')))
      .filter(Boolean);
    const has = (re: RegExp) => names.some((n) => re.test(n));
    return {
      iso9001: has(/9001/) || iso9001,
      iso14001: has(/14001/) || iso14001,
      ohsas18001: has(/18001|45001/),
      other: names.filter((n) => !/9001|14001|18001|45001/.test(n)),
    };
  }
  const c = (value ?? {}) as Partial<VendorCertifications>;
  return {
    iso9001: !!c.iso9001 || iso9001,
    iso14001: !!c.iso14001 || iso14001,
    ohsas18001: !!c.ohsas18001,
    other: Array.isArray(c.other) ? c.other : [],
  };
}

/** The request body that stores every field of the form. */
export function vendorPayload(f: VendorFormFields): Record<string, unknown> {
  const text = (v?: string) => v?.trim() || null;
  return {
    legalName: f.legalName.trim(),
    tradeName: text(f.tradeName),
    ...(f.vendorCode.trim() && { vendorCode: f.vendorCode.trim() }),
    gstNumber: text(f.gstNumber),
    panNumber: text(f.panNumber),
    cinNumber: text(f.cinNumber),
    msmeRegistration: text(f.msmeRegistration),
    website: text(f.website),
    contactPersons: f.contactPersons,
    addresses: f.addresses,
    bankDetails: {
      bankName: f.bankName,
      branch: f.bankBranch,
      accountNumber: f.accountNumber,
      ifscCode: f.ifscCode,
      accountType: f.accountType,
    },
    paymentTerms: {
      netDays: f.paymentNetDays,
      paymentMethod: f.paymentMethod,
      discountTerms: f.discountTerms,
    },
    categories: f.categories,
    specificMaterials: f.specificMaterials,
    isISO9001Certified: f.iso9001,
    isISO14001Certified: f.iso14001,
    certifications: {
      iso9001: f.iso9001,
      iso14001: f.iso14001,
      ohsas18001: f.ohsas18001,
      other: f.otherCertifications,
    },
    notes: text(f.notes),
  };
}

/** GST and PAN are Indian numbers: checked when typed in, not asked of a vendor abroad. */
export const isGst = (v: string) => /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[\dA-Z]$/.test(v);
export const isPan = (v: string) => /^[A-Z]{5}\d{4}[A-Z]$/.test(v);

/** Six digits in India; anything that looks like a postal code elsewhere. */
export const isPostalCode = (code: string, country?: string) =>
  !country || country === 'India' ? /^[1-9]\d{5}$/.test(code) : /^[A-Za-z\d][A-Za-z\d\s-]{1,11}$/.test(code);

/** Ten digits for an Indian mobile, or any number with a country code. */
export const isMobile = (v: string) => {
  const n = v.replace(/[\s()-]/g, '');
  return /^(\+91)?\d{10}$/.test(n) || /^\+(?!91)\d{7,15}$/.test(n);
};

type Row = Record<string, unknown>;
const str = (...values: unknown[]) => String(values.find((v) => v !== undefined && v !== null && v !== '') ?? '');

/** Contacts as the form shows them; imported ones carry role and phone instead of designation and mobile. */
export function toContactPersons(raw: Row) {
  const rows = Array.isArray(raw.contactPersons) ? (raw.contactPersons as Row[]) : [];
  const list = rows.length
    ? rows
    : raw.contactPerson
      ? [{ name: raw.contactPerson, email: raw.email, mobile: raw.mobile ?? raw.phone }]
      : [];
  const main = list.findIndex((c) => c.isPrimary === true);
  return list.map((c: Row, i) => ({
    ...c,
    id: str(c.id, `contact-${i}`),
    name: str(c.name),
    designation: str(c.designation, c.role),
    mobile: str(c.mobile, c.phone),
    email: str(c.email),
    department: str(c.department),
    isPrimary: i === Math.max(main, 0),
  }));
}

/** Addresses as the form shows them; the vendor's own address fills what the first one leaves out. */
export function toAddresses(raw: Row) {
  const own = { addressLine1: raw.address, city: raw.city, state: raw.state, pinCode: raw.zipCode, country: raw.country } as Row;
  const rows = Array.isArray(raw.addresses) ? (raw.addresses as Row[]) : [];
  const list = rows.length ? rows : raw.address ? [{ type: 'registered' }] : [];
  return list.map((a: Row, i) => {
    const rest = i === 0 ? own : {};
    return {
      ...a,
      id: str(a.id, `address-${i}`),
      type: str(a.type, 'registered') as 'registered' | 'factory' | 'warehouse' | 'office',
      addressLine1: str(a.addressLine1, a.line1, rest.addressLine1),
      addressLine2: str(a.addressLine2, a.line2),
      city: str(a.city, rest.city),
      state: str(a.state, rest.state),
      pinCode: str(a.pinCode, a.zipCode, rest.pinCode),
      country: str(a.country, rest.country),
    };
  });
}
