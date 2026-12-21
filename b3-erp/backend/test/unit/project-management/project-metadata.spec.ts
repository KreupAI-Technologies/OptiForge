import { projectMetadata } from '../../../src/modules/project-management/project.service';

describe('projectMetadata', () => {
  it('keeps contract value and department with other metadata', () => {
    expect(
      projectMetadata({ phase: 'Design' }, { contractValue: 2000, department: ' Projects ' }),
    ).toEqual({
      phase: 'Design',
      contractValue: 2000,
      department: 'Projects',
    });
  });

  it('leaves metadata alone when neither is given', () => {
    expect(projectMetadata(undefined, {})).toBeUndefined();
    expect(projectMetadata({ a: 1 }, {})).toEqual({ a: 1 });
  });
});
