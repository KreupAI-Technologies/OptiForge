/**
 * @jest-environment node
 *
 * Ratchet: no new frontend API call may target a route the backend does not
 * serve. Known broken calls are counted per file in api-routes-baseline.json,
 * which may only shrink. Regenerate after fixing some with
 *   UPDATE_API_ROUTES=1 npx jest src/__ratchets__/api-routes
 */
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { findBrokenCalls, normalise } from './api-routes';

const SRC = path.resolve(__dirname, '..');
const BACKEND = path.resolve(SRC, '../../backend/src');
const BASELINE = path.join(__dirname, 'api-routes-baseline.json');

const hasBackend = fs.existsSync(BACKEND);
(hasBackend ? describe : describe.skip)('frontend API calls hit real backend routes', () => {
  const broken = hasBackend ? findBrokenCalls(SRC, BACKEND) : [];
  const current: Record<string, number> = {};
  for (const b of broken) current[b.file] = (current[b.file] ?? 0) + 1;
  if (process.env.UPDATE_API_ROUTES === '1') {
    const sorted = Object.fromEntries(Object.entries(current).sort(([a], [b]) => a.localeCompare(b)));
    fs.writeFileSync(BASELINE, JSON.stringify(sorted, null, 2) + '\n');
  }
  const baseline: Record<string, number> = JSON.parse(fs.readFileSync(BASELINE, 'utf8'));

  it('adds no call to a missing route', () => {
    const grown = broken
      .filter((b) => (current[b.file] ?? 0) > (baseline[b.file] ?? 0))
      .map((b) => `${b.file}:${b.line} ${b.method} ${b.url}`);
    expect(grown).toEqual([]);
  });

  it('baseline is tight (shrink it after fixing calls)', () => {
    const stale = Object.entries(baseline)
      .filter(([f, n]) => (current[f] ?? 0) < n)
      .map(([f, n]) => `${f}: baseline ${n}, now ${current[f] ?? 0}`);
    expect(stale).toEqual([]);
  });
});

describe('route matcher', () => {
  it('normalises template literals', () => {
    expect(normalise('/production/work-center/${id}/shifts')).toEqual(['production', 'work-center', '*', 'shifts']);
    expect(normalise('/sales/quotations${qs}')).toEqual(['sales', 'quotations']);
    expect(normalise('/api/v1/core/items?limit=2')).toEqual(['core', 'items']);
    expect(normalise('${this.baseUrl}/x', { baseUrl: '/production' })).toEqual(['production', 'x']);
    expect(normalise('/sales/quotations${qs ? ')).toEqual(['sales', 'quotations']);
    expect(normalise('${API}/x', { API: "${process.env.URL || 'http://h/api/v1'}/companies" })).toEqual(['companies', 'x']);
    expect(normalise('https://example.com/x')).toBeNull();
  });

  it('flags a call with no backend route', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'routes-'));
    fs.mkdirSync(path.join(dir, 'be'));
    fs.mkdirSync(path.join(dir, 'fe'));
    fs.writeFileSync(
      path.join(dir, 'be/a.controller.ts'),
      "@Controller('production/work-center')\nclass A { @Get(':id') one() {} @Post() make() {} }",
    );
    fs.writeFileSync(
      path.join(dir, 'fe/s.ts'),
      "apiClient.get(`/production/work-center/${id}`);\napiClient.get('/production/work-centers');\n" +
        "apiClient.put(`/production/work-center/${id}`, d);\n" +
        "this.request(`/production/work-center/${id}`, { method: 'PATCH', body });\n" +
        "request('/production/work-centre');\n",
    );
    const broken = findBrokenCalls(path.join(dir, 'fe'), path.join(dir, 'be'));
    expect(broken.map((b) => `${b.method} ${b.url}`)).toEqual([
      'GET /production/work-centers',
      'PUT /production/work-center/${id}',
      'PATCH /production/work-center/${id}',
      'GET /production/work-centre',
    ]);
  });
});
