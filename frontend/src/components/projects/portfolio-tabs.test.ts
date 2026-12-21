import { resourceLoads } from './ResourceLeveling'
import { charterStakeholders } from './StakeholderCommunication'

jest.mock('@/services/ProjectManagementService', () => ({ projectManagementService: {} }))

describe('resourceLoads', () => {
  const today = new Date('2026-06-15T09:00:00Z')

  it('sums overlapping allocations into the peak and today load', () => {
    const loads = resourceLoads(
      [
        { id: '1', resourceName: 'Asha', projectName: 'A', startDate: '2026-06-01', endDate: '2026-06-30', allocation: 60 },
        { id: '2', resourceName: 'Asha', projectName: 'B', startDate: '2026-06-20', endDate: '2026-07-10', allocation: 50 },
        { id: '3', resourceName: 'Ravi', projectName: 'A', startDate: '2026-07-01', endDate: '2026-07-31', allocation: 80 },
      ],
      today,
    )
    const asha = loads.find((l) => l.name === 'Asha')!
    expect(asha.current).toBe(60)
    expect(asha.peak).toBe(110)
    expect(asha.projects).toEqual(['A', 'B'])
    const ravi = loads.find((l) => l.name === 'Ravi')!
    expect(ravi.current).toBe(0)
    expect(ravi.peak).toBe(80)
  })

  it('skips rows without a resource name', () => {
    expect(resourceLoads([{ id: 'x', resourceName: ' ', allocation: 100 }], today)).toEqual([])
  })
})

describe('charterStakeholders', () => {
  it('lists sponsor, client and named stakeholders per charter', () => {
    const rows = charterStakeholders([
      {
        id: 'c1',
        projectName: 'Kitchen',
        sponsor: 'Meera',
        client: '',
        stakeholders: [{ name: 'Joseph', role: 'Chef', responsibility: 'Sign-off' }, { name: '' }],
      },
    ])
    expect(rows.map((r) => [r.name, r.role, r.project])).toEqual([
      ['Meera', 'Sponsor', 'Kitchen'],
      ['Joseph', 'Chef', 'Kitchen'],
    ])
  })
})
