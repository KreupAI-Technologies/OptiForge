import { ANALYTICS_FREQUENCIES } from '../../../src/modules/project-management/dto/pm-analytics-config.dto';
import { nextRun } from '../../../src/modules/project-management/services/pm-analytics-config.service';

it('runs a schedule at each frequency the form offers', () => {
  const from = new Date(2026, 0, 15);
  const next = ANALYTICS_FREQUENCIES.map((f) => [f, nextRun(f, from)]);
  expect(next).toEqual([
    ['daily', new Date(2026, 0, 16)],
    ['weekly', new Date(2026, 0, 22)],
    ['monthly', new Date(2026, 1, 15)],
    ['quarterly', new Date(2026, 3, 15)],
  ]);
});
