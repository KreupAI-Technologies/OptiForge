import type { CreateDriverDto, Driver, UpdateDriverDto } from '@/services/fleet.service';

/** Editable driver fields, all as strings the way inputs hold them. */
export interface DriverForm {
  driverCode: string;
  firstName: string;
  middleName: string;
  lastName: string;
  dateOfBirth: string;
  gender: string;
  email: string;
  mobileNumber: string;
  alternateNumber: string;
  currentAddress: string;
  city: string;
  state: string;
  postalCode: string;
  licenseNumber: string;
  licenseType: string;
  licenseIssueDate: string;
  licenseExpiryDate: string;
  joiningDate: string;
  employmentType: string;
  experienceYears: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
  notes: string;
  status: string;
}

export const EMPTY_DRIVER_FORM: DriverForm = {
  driverCode: '', firstName: '', middleName: '', lastName: '', dateOfBirth: '', gender: '',
  email: '', mobileNumber: '', alternateNumber: '', currentAddress: '', city: '', state: '',
  postalCode: '', licenseNumber: '', licenseType: '', licenseIssueDate: '', licenseExpiryDate: '',
  joiningDate: '', employmentType: 'Full-time', experienceYears: '0', emergencyContactName: '',
  emergencyContactPhone: '', notes: '', status: 'Active',
};

const day = (v?: string | null) => (v ? String(v).slice(0, 10) : '');
const text = (v?: string | number | null) => (v === null || v === undefined ? '' : String(v));

export function driverFormFromApi(d: Driver): DriverForm {
  return {
    driverCode: text(d.driverCode),
    firstName: text(d.firstName),
    middleName: text(d.middleName),
    lastName: text(d.lastName),
    dateOfBirth: day(d.dateOfBirth),
    gender: text(d.gender),
    email: text(d.email),
    mobileNumber: text(d.mobileNumber),
    alternateNumber: text(d.alternateNumber),
    currentAddress: text(d.currentAddress),
    city: text(d.city),
    state: text(d.state),
    postalCode: text(d.postalCode),
    licenseNumber: text(d.licenseNumber),
    licenseType: text(d.licenseType),
    licenseIssueDate: day(d.licenseIssueDate),
    licenseExpiryDate: day(d.licenseExpiryDate),
    joiningDate: day(d.joiningDate),
    employmentType: text(d.employmentType),
    experienceYears: text(d.experienceYears ?? 0),
    emergencyContactName: text(d.emergencyContactName),
    emergencyContactPhone: text(d.emergencyContactPhone),
    notes: text(d.notes),
    status: text(d.status) || 'Active',
  };
}

const REQUIRED: Array<[keyof DriverForm, string]> = [
  ['driverCode', 'Driver code'],
  ['firstName', 'First name'],
  ['lastName', 'Last name'],
  ['dateOfBirth', 'Date of birth'],
  ['gender', 'Gender'],
  ['email', 'Email'],
  ['mobileNumber', 'Mobile number'],
  ['currentAddress', 'Address'],
  ['licenseNumber', 'Licence number'],
  ['licenseType', 'Licence type'],
  ['licenseIssueDate', 'Licence issue date'],
  ['licenseExpiryDate', 'Licence expiry date'],
  ['joiningDate', 'Joining date'],
];

/** Messages for every field the backend would refuse; empty when the form can be saved. */
export function validateDriverForm(f: DriverForm): string[] {
  const errors = REQUIRED.filter(([k]) => !f[k].trim()).map(([, label]) => `${label} is required`);
  if (f.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) errors.push('Email is not valid');
  const years = Number(f.experienceYears);
  if (!Number.isInteger(years) || years < 0) errors.push('Experience must be a whole number of years');
  if (f.licenseIssueDate && f.licenseExpiryDate && f.licenseExpiryDate <= f.licenseIssueDate) {
    errors.push('Licence expiry must be after the issue date');
  }
  if (f.dateOfBirth && f.joiningDate && f.joiningDate <= f.dateOfBirth) {
    errors.push('Joining date must be after the date of birth');
  }
  return errors;
}

const OPTIONAL: Array<keyof DriverForm> = [
  'middleName', 'alternateNumber', 'city', 'state', 'postalCode', 'employmentType',
  'emergencyContactName', 'emergencyContactPhone', 'notes',
];

/** POST body: trimmed values, full name built from its parts, empty optionals left out. */
export function driverCreatePayload(f: DriverForm): CreateDriverDto {
  const t = (k: keyof DriverForm) => f[k].trim();
  const body: CreateDriverDto = {
    driverCode: t('driverCode'),
    firstName: t('firstName'),
    lastName: t('lastName'),
    fullName: [t('firstName'), t('middleName'), t('lastName')].filter(Boolean).join(' '),
    dateOfBirth: t('dateOfBirth'),
    gender: t('gender'),
    email: t('email'),
    mobileNumber: t('mobileNumber'),
    currentAddress: t('currentAddress'),
    licenseNumber: t('licenseNumber'),
    licenseType: t('licenseType') as CreateDriverDto['licenseType'],
    licenseIssueDate: t('licenseIssueDate'),
    licenseExpiryDate: t('licenseExpiryDate'),
    joiningDate: t('joiningDate'),
    experienceYears: Number(t('experienceYears')) || 0,
  };
  for (const k of OPTIONAL) {
    if (t(k)) (body as unknown as Record<string, string>)[k] = t(k);
  }
  return body;
}

/** PUT body: the create fields plus status (On Leave / Suspended are set here). */
export function driverUpdatePayload(f: DriverForm): UpdateDriverDto {
  return { ...driverCreatePayload(f), status: f.status as UpdateDriverDto['status'] };
}

/** Whole days from today until the licence expires (negative = already expired). */
export function daysUntil(date: string | null | undefined, now = new Date()): number | null {
  if (!date) return null;
  const end = new Date(String(date).slice(0, 10) + 'T00:00:00');
  if (Number.isNaN(end.getTime())) return null;
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((end.getTime() - start.getTime()) / 86_400_000);
}
