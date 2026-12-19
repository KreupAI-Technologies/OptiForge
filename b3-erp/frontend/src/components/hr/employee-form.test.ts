import { employeeFormErrors, employeeFormToApi, employeeToForm, emptyEmployeeForm } from './employee-form';

jest.mock('@/services/hr-pages.service', () => ({ HrPagesService: {} }));

describe('employee form <-> API', () => {
  const form = {
    ...emptyEmployeeForm(),
    employeeId: 'EMP-9',
    firstName: 'Asha',
    lastName: 'Rao',
    email: 'asha@example.com',
    phone: '9876543210',
    dateOfBirth: '1990-01-02',
    address: '1 Main Rd',
    department: 'dep-1',
    position: 'des-1',
    employmentType: 'Part Time',
    joinDate: '2026-01-05',
    salary: 50000,
    basicSalary: 25000,
    skills: 'Welding, CNC',
    education: 'B.Tech',
    aadhaarNumber: '1234 5678 9012',
  };

  it('sends only CreateEmployeeDto keys', () => {
    const body = employeeFormToApi(form, { badgeColour: 'red', education: 'old' });
    expect(body).toMatchObject({
      employeeCode: 'EMP-9',
      personalEmail: 'asha@example.com',
      mobileNumber: '9876543210',
      currentAddress: '1 Main Rd',
      departmentId: 'dep-1',
      designationId: 'des-1',
      employmentType: 'Part Time',
      status: 'Active',
      joiningDate: '2026-01-05',
      grossSalary: 50000,
      basicSalary: 25000,
      ctc: 600000,
      aadharNumber: '123456789012',
      skills: ['Welding', 'CNC'],
      customFields: { badgeColour: 'red', education: 'B.Tech' },
    });
    for (const k of ['email', 'phone', 'address', 'department', 'position', 'joinDate', 'salary', 'employeeId', 'pincode']) {
      expect(body).not.toHaveProperty(k);
    }
  });

  it('reads an employee row back into the form', () => {
    const back = employeeToForm({
      employeeCode: 'EMP-9',
      personalEmail: 'asha@example.com',
      mobileNumber: '98',
      currentAddress: 'x',
      departmentId: 'dep-1',
      designationId: 'des-1',
      designation: 'Welder',
      employmentType: 'Full Time',
      status: 'On Probation',
      joiningDate: '2026-01-05T00:00:00.000Z',
      grossSalary: '50000.00',
      basicSalary: '25000.00',
      skills: ['A', 'B'],
      customFields: { previousExperienceYears: 3 },
    });
    expect(back).toMatchObject({
      employeeId: 'EMP-9',
      email: 'asha@example.com',
      department: 'dep-1',
      position: 'des-1',
      status: 'On Probation',
      joinDate: '2026-01-05',
      salary: 50000,
      basicSalary: 25000,
      skills: 'A, B',
      previousExperience: 3,
    });
  });

  it('flags what the API would refuse', () => {
    expect(employeeFormErrors({ ...form, salary: 0, address: ' ', position: '' })).toEqual({
      address: 'Address is required',
      salary: 'Monthly gross salary is required',
      basicSalary: 'Basic cannot exceed gross',
      position: 'Designation is required',
    });
  });
});
