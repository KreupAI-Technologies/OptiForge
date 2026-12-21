import { RouteService } from '../../../src/modules/logistics/services/route.service';

/** Single-route optimisation re-sequences stops by nearest neighbour and reports the saving. */
describe('RouteService.optimizeRoute', () => {
  const stop = (n: number, name: string, lat: number, lng: number) => ({
    stopNumber: n,
    stopName: name,
    address: name,
    latitude: lat,
    longitude: lng,
  });
  const make = (stops: any[]) => {
    const route: any = { id: 'r1', routeCode: 'R1', routeName: 'Chennai loop', stops, notes: '' };
    const repo: any = {
      findOne: jest.fn(async () => route),
      save: jest.fn(async (r: any) => r),
    };
    return { svc: new RouteService(repo), route, repo };
  };

  it('puts the nearer stop first and reports the km saved', async () => {
    // Chennai -> Coimbatore (far) -> Vellore (near) -> Bengaluru: Vellore should come first.
    const { svc, route } = make([
      stop(1, 'Chennai', 13.08, 80.27),
      stop(2, 'Coimbatore', 11.01, 76.95),
      stop(3, 'Vellore', 12.91, 79.13),
      stop(4, 'Bengaluru', 12.97, 77.59),
    ]);
    const out: any = await svc.optimizeRoute('r1');
    expect(route.stops.map((s: any) => s.stopName)).toEqual([
      'Chennai',
      'Vellore',
      'Coimbatore',
      'Bengaluru',
    ]);
    expect(route.stops.map((s: any) => s.stopNumber)).toEqual([1, 2, 3, 4]);
    expect(out.optimization.reordered).toBe(true);
    expect(out.optimization.savedKm).toBeGreaterThan(0);
    expect(out.optimization.afterKm).toBeLessThan(out.optimization.beforeKm);
    expect(route.isOptimized).toBe(true);
  });

  it('leaves an already optimal route alone', async () => {
    const stops = [stop(1, 'A', 0, 0), stop(2, 'B', 0, 1), stop(3, 'C', 0, 2)];
    const { svc, route } = make(stops);
    const out: any = await svc.optimizeRoute('r1');
    expect(out.optimization).toMatchObject({ reordered: false, savedKm: 0 });
    expect(route.stops.map((s: any) => s.stopName)).toEqual(['A', 'B', 'C']);
  });
});
