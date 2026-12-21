import { stageState } from './stage-progress';

const FLOW = ['new', 'contacted', 'qualified', 'proposal', 'negotiation', 'won'];
const states = (status: string) => FLOW.map((s) => stageState(FLOW, status, s));

describe('stageState', () => {
  it('marks stages before the status done and the status current', () => {
    expect(states('qualified')).toEqual(['completed', 'completed', 'current', 'pending', 'pending', 'pending']);
    expect(states('new')).toEqual(['current', 'pending', 'pending', 'pending', 'pending', 'pending']);
  });
  it('completes everything at the last stage and only the first off the flow', () => {
    expect(states('won').every((s) => s === 'completed')).toBe(true);
    expect(states('lost')).toEqual(['completed', 'pending', 'pending', 'pending', 'pending', 'pending']);
  });
});
