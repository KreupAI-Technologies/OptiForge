'use client';

import { listStart } from '@/lib/option-lists';
import { useEffect, useState } from 'react';
import { HrPagesService } from '@/services/hr-pages.service';

/**
 * Form state shared by the employee add and edit pages, and the translation
 * to and from the /hr/employees API (CreateEmployeeDto). The API refuses
 * unknown keys, so the form is never sent as is.
 */
export interface EmployeeFormValues {
  employeeId: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  alternatePhone: string;
  dateOfBirth: string;
  gender: string;
  bloodGroup: string;

  address: string;
  city: string;
  state: string;
  pincode: string;
  country: string;

  /** hr department id */
  department: string;
  /** hr designation id */
  position: string;
  employmentType: string;
  status: string;
  joinDate: string;
  confirmationDate: string;
  manager: string;
  location: string;

  /** monthly gross */
  salary: number;
  /** monthly basic */
  basicSalary: number;
  bankName: string;
  accountNumber: string;
  ifscCode: string;
  panNumber: string;
  aadhaarNumber: string;
  uanNumber: string;
  esiNumber: string;

  emergencyContactName: string;
  emergencyContactPhone: string;
  emergencyContactRelation: string;

  education: string;
  previousExperience: number;
  skills: string;
}

export const EMPLOYMENT_TYPES = ['Full Time', 'Part Time', 'Contract', 'Intern', 'Consultant', 'Temporary'] as const;
export const EMPLOYEE_STATUSES = ['Active', 'On Probation', 'On Leave', 'Suspended', 'Resigned', 'Terminated', 'Retired'] as const;
export const NEW_EMPLOYEE_STATUSES = ['Active', 'On Probation'] as const;
export const GENDERS = ['Male', 'Female', 'Other'] as const;
const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

export function emptyEmployeeForm(): EmployeeFormValues {
  return {
    employeeId: '',
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    alternatePhone: '',
    dateOfBirth: '',
    gender: '',
    bloodGroup: '',
    address: '',
    city: '',
    state: '',
    pincode: '',
    country: listStart('countries'),
    department: '',
    position: '',
    employmentType: 'Full Time',
    status: 'Active',
    joinDate: '',
    confirmationDate: '',
    manager: '',
    location: '',
    salary: 0,
    basicSalary: 0,
    bankName: '',
    accountNumber: '',
    ifscCode: '',
    panNumber: '',
    aadhaarNumber: '',
    uanNumber: '',
    esiNumber: '',
    emergencyContactName: '',
    emergencyContactPhone: '',
    emergencyContactRelation: '',
    education: '',
    previousExperience: 0,
    skills: '',
  };
}

const ymd = (d: unknown): string => {
  if (!d) return '';
  const s = String(d);
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const date = new Date(s);
  return isNaN(date.getTime()) ? '' : date.toISOString().slice(0, 10);
};

const str = (v: unknown): string => (v === null || v === undefined ? '' : String(v));

function pickCase<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  const key = str(value).replace(/[_\s-]+/g, '').toLowerCase();
  return allowed.find((a) => a.replace(/[_\s-]+/g, '').toLowerCase() === key) ?? fallback;
}

/** Employee row from GET /hr/employees/:id -> form values. */
export function employeeToForm(raw: any): EmployeeFormValues {
  const base = emptyEmployeeForm();
  if (!raw) return base;
  const custom = (raw.customFields ?? {}) as Record<string, unknown>;
  const monthlyGross = Number(raw.grossSalary ?? 0);
  return {
    ...base,
    employeeId: str(raw.employeeCode),
    firstName: str(raw.firstName),
    lastName: str(raw.lastName),
    email: str(raw.personalEmail ?? raw.companyEmail ?? raw.email),
    phone: str(raw.mobileNumber ?? raw.phone),
    alternatePhone: str(raw.alternateNumber),
    dateOfBirth: ymd(raw.dateOfBirth),
    gender: pickCase<string>(raw.gender, GENDERS, ''),
    bloodGroup: BLOOD_GROUPS.includes(str(raw.bloodGroup)) ? str(raw.bloodGroup) : '',
    address: str(raw.currentAddress ?? raw.address),
    city: str(raw.city),
    state: str(raw.state),
    pincode: str(raw.postalCode),
    country: str(raw.country) || base.country,
    department: str(raw.departmentId ?? raw.department?.id),
    position: str(raw.designationId ?? raw.designation?.id),
    employmentType: pickCase(raw.employmentType, EMPLOYMENT_TYPES, 'Full Time'),
    status: pickCase(raw.status, EMPLOYEE_STATUSES, 'Active'),
    joinDate: ymd(raw.joiningDate ?? raw.dateOfJoining),
    confirmationDate: ymd(raw.confirmationDate),
    manager: str(raw.reportingManagerName),
    location: str(raw.workLocation),
    salary: Number.isFinite(monthlyGross) ? monthlyGross : 0,
    basicSalary: Number(raw.basicSalary ?? 0) || 0,
    bankName: str(raw.bankName),
    accountNumber: str(raw.accountNumber),
    ifscCode: str(raw.ifscCode),
    panNumber: str(raw.panNumber),
    aadhaarNumber: str(raw.aadharNumber),
    uanNumber: str(raw.uanNumber),
    esiNumber: str(raw.esiNumber),
    emergencyContactName: str(raw.emergencyContactName),
    emergencyContactPhone: str(raw.emergencyContactPhone),
    emergencyContactRelation: str(raw.emergencyContactRelation),
    education: str(custom.education),
    previousExperience: Number(custom.previousExperienceYears ?? 0) || 0,
    skills: Array.isArray(raw.skills) ? raw.skills.join(', ') : '',
  };
}

const opt = (v: string): string | undefined => {
  const t = v.trim();
  return t ? t : undefined;
};

/**
 * Form values -> CreateEmployeeDto body. Salaries on the form are monthly:
 * gross and basic go as entered, CTC is twelve months of gross.
 */
export function employeeFormToApi(
  form: EmployeeFormValues,
  existingCustomFields: Record<string, unknown> = {},
): Record<string, unknown> {
  const gross = Number(form.salary) || 0;
  const basic = Number(form.basicSalary) || 0;
  const skills = form.skills
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const customFields: Record<string, unknown> = { ...existingCustomFields };
  delete customFields.education;
  delete customFields.previousExperienceYears;
  if (form.education.trim()) customFields.education = form.education.trim();
  if (Number(form.previousExperience) > 0) customFields.previousExperienceYears = Number(form.previousExperience);

  const body: Record<string, unknown> = {
    employeeCode: form.employeeId.trim(),
    firstName: form.firstName.trim(),
    lastName: form.lastName.trim(),
    dateOfBirth: form.dateOfBirth,
    gender: pickCase<string>(form.gender, GENDERS, '') || undefined,
    bloodGroup: BLOOD_GROUPS.includes(form.bloodGroup) ? form.bloodGroup : undefined,
    personalEmail: form.email.trim(),
    mobileNumber: form.phone.trim(),
    alternateNumber: opt(form.alternatePhone),
    currentAddress: form.address.trim(),
    city: opt(form.city),
    state: opt(form.state),
    postalCode: opt(form.pincode),
    country: opt(form.country),
    departmentId: form.department,
    designationId: form.position,
    employmentType: pickCase(form.employmentType, EMPLOYMENT_TYPES, 'Full Time'),
    status: pickCase(form.status, EMPLOYEE_STATUSES, 'Active'),
    joiningDate: form.joinDate,
    confirmationDate: opt(form.confirmationDate),
    reportingManagerName: opt(form.manager),
    workLocation: opt(form.location),
    basicSalary: basic,
    grossSalary: gross,
    ctc: gross * 12,
    salaryFrequency: 'Monthly',
    bankName: opt(form.bankName),
    accountNumber: opt(form.accountNumber),
    ifscCode: opt(form.ifscCode),
    panNumber: opt(form.panNumber),
    aadharNumber: opt(form.aadhaarNumber.replace(/\s/g, '')),
    uanNumber: opt(form.uanNumber),
    esiNumber: opt(form.esiNumber),
    emergencyContactName: opt(form.emergencyContactName),
    emergencyContactPhone: opt(form.emergencyContactPhone),
    emergencyContactRelation: opt(form.emergencyContactRelation),
    skills: skills.length ? skills : undefined,
    customFields: Object.keys(customFields).length ? customFields : undefined,
  };
  for (const k of Object.keys(body)) if (body[k] === undefined) delete body[k];
  return body;
}

/** Validation the API would otherwise answer with a 400. */
export function employeeFormErrors(
  form: EmployeeFormValues,
  { confidential = true }: { confidential?: boolean } = {},
): Record<string, string> {
  const e: Record<string, string> = {};
  // Without confidential HR access, address and pay are hidden (and ignored by the API).
  if (confidential) {
    if (!form.address.trim()) e.address = 'Address is required';
    if (!(Number(form.salary) > 0)) e.salary = 'Monthly gross salary is required';
    if (Number(form.basicSalary) < 0) e.basicSalary = 'Basic salary cannot be negative';
    if (Number(form.basicSalary) > Number(form.salary)) e.basicSalary = 'Basic cannot exceed gross';
  }
  if (!form.position) e.position = 'Designation is required';
  return e;
}

export interface MasterOption {
  id: string;
  label: string;
}

/** Departments and designations of the signed-in company, for the form selects. */
export function useEmployeeMasters(): { departments: MasterOption[]; designations: MasterOption[]; error: string | null } {
  const [departments, setDepartments] = useState<MasterOption[]>([]);
  const [designations, setDesignations] = useState<MasterOption[]>([]);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    const rows = (r: any): any[] => (Array.isArray(r) ? r : Array.isArray(r?.data) ? r.data : []);
    Promise.all([HrPagesService.departments(), HrPagesService.designations()])
      .then(([d, g]) => {
        if (!live) return;
        setDepartments(rows(d).map((x) => ({ id: String(x.id), label: String(x.name ?? x.code ?? x.id) })));
        setDesignations(rows(g).map((x) => ({ id: String(x.id), label: String(x.title ?? x.code ?? x.id) })));
      })
      .catch((err) => live && setError(err instanceof Error ? err.message : 'Could not load departments and designations'));
    return () => {
      live = false;
    };
  }, []);
  return { departments, designations, error };
}
