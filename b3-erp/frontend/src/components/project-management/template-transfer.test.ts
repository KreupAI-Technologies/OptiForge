import { parseTemplatesJson, portableTemplate } from './template-transfer';

jest.mock('@/services/ProjectManagementService', () => ({ projectManagementService: {} }));

describe('template transfer', () => {
  it('drops server-owned fields', () => {
    expect(portableTemplate({ id: 'x', companyId: 'c', name: 'Kitchen fit-out', phases: [1] })).toEqual({
      name: 'Kitchen fit-out',
      phases: [1],
    });
  });

  it('reads one template or a list and rejects junk', () => {
    expect(parseTemplatesJson('{"id":"1","name":"A"}')).toEqual([{ name: 'A' }]);
    expect(parseTemplatesJson('[{"name":"A"},{"name":"B"},3]')).toHaveLength(2);
    expect(() => parseTemplatesJson('not json')).toThrow(/not valid JSON/);
    expect(() => parseTemplatesJson('[]')).toThrow(/No templates/);
  });
});
