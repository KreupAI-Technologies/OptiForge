import { toEmployeeOption } from './use-employee-options';

describe('toEmployeeOption', () => {
  it('flattens relations', () => {
    expect(
      toEmployeeOption({ id: 'e1', firstName: 'Ajay', lastName: 'Pillai', employeeCode: 'EMP1', department: { name: 'QC' }, designation: { title: 'Inspector' }, companyEmail: 'a@x' }),
    ).toEqual({ id: 'e1', name: 'Ajay Pillai', code: 'EMP1', department: 'QC', designation: 'Inspector', email: 'a@x' });
  });
});
