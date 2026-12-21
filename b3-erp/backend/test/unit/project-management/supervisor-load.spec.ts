import { supervisorLoad } from '../../../src/modules/project-management/services/supervisor-load';

describe('supervisorLoad', () => {
  const people = [
    { id: 'u1', name: 'Asha', department: null, designation: null },
    { id: 'u2', name: 'Bala', department: null, designation: null },
    { id: 'u3', name: 'Chen', department: null, designation: null },
  ];
  const rows = [
    { userId: 'u1', projectId: 'p1', role: 'Supervisor', projectStatus: 'active' },
    { userId: 'u1', projectId: 'p1', role: 'Site Supervisor', projectStatus: 'active' },
    { userId: 'u1', projectId: 'p2', role: 'supervisor', projectStatus: 'completed' },
    { userId: 'u2', projectId: 'p2', role: 'Installer', projectStatus: 'active' },
    { userId: 'u3', projectId: 'p3', role: 'Supervisor', projectStatus: 'planning' },
  ];

  it('counts live supervised projects and marks the assigned one first', () => {
    expect(
      supervisorLoad(people, rows, 'p1').map((r) => [r.id, r.activeProjects, r.assigned]),
    ).toEqual([
      ['u1', 1, true],
      ['u2', 0, false],
      ['u3', 1, false],
    ]);
  });
});
