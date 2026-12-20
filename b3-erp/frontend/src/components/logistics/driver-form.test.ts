import {
  EMPTY_DRIVER_FORM, daysUntil, driverCreatePayload, driverFormFromApi, driverUpdatePayload, validateDriverForm,
} from './driver-form';
import type { Driver } from '@/services/fleet.service';

const filled = {
  ...EMPTY_DRIVER_FORM,
  driverCode: ' DRV-001 ', firstName: 'Ravi', middleName: '', lastName: 'Kumar', dateOfBirth: '1990-04-01',
  gender: 'Male', email: 'ravi@example.com', mobileNumber: '9876543210', currentAddress: 'Plot 4, MIDC',
  licenseNumber: 'MH12 2015000123', licenseType: 'Heavy Motor Vehicle (HMV)', licenseIssueDate: '2015-05-01',
  licenseExpiryDate: '2035-04-30', joiningDate: '2020-01-15', experienceYears: '9', city: 'Pune',
};

describe('driver form', () => {
  it('lists every missing required field', () => {
    const errors = validateDriverForm(EMPTY_DRIVER_FORM);
    expect(errors).toContain('Driver code is required');
    expect(errors).toContain('Licence expiry date is required');
    expect(errors).toHaveLength(13);
  });

  it('checks email, experience and date order', () => {
    expect(validateDriverForm(filled)).toEqual([]);
    expect(validateDriverForm({ ...filled, email: 'ravi', experienceYears: '2.5', licenseExpiryDate: '2010-01-01' }))
      .toEqual(['Email is not valid', 'Experience must be a whole number of years', 'Licence expiry must be after the issue date']);
  });

  it('builds the backend body with the full name and no empty optionals', () => {
    const body = driverCreatePayload(filled);
    expect(body.driverCode).toBe('DRV-001');
    expect(body.fullName).toBe('Ravi Kumar');
    expect(body.experienceYears).toBe(9);
    expect(body.city).toBe('Pune');
    expect('middleName' in body).toBe(false);
    expect('status' in body).toBe(false);
    expect(driverUpdatePayload({ ...filled, status: 'On Leave' }).status).toBe('On Leave');
  });

  it('round-trips an API row', () => {
    const row = { ...driverCreatePayload(filled), id: '1', status: 'Suspended', dateOfBirth: '1990-04-01T00:00:00.000Z' } as unknown as Driver;
    const form = driverFormFromApi(row);
    expect(form.dateOfBirth).toBe('1990-04-01');
    expect(form.status).toBe('Suspended');
    expect(form.middleName).toBe('');
  });

  it('counts days to expiry', () => {
    const now = new Date(2026, 11, 20, 15, 0);
    expect(daysUntil('2026-12-30', now)).toBe(10);
    expect(daysUntil('2026-12-19', now)).toBe(-1);
    expect(daysUntil(null, now)).toBeNull();
  });
});
