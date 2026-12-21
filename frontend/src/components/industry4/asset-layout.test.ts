import { layoutByZone } from './AssetTrackingMap';

const asset = (id: string, zone: string, history: string[] = []) => ({
  id,
  name: id,
  type: 'equipment' as const,
  trackingId: id,
  trackingMethod: 'rfid' as const,
  status: 'stationary' as const,
  location: { zone, x: 0, y: 0 },
  lastUpdate: new Date('2026-12-19'),
  history: history.map((z) => ({ zone: z, x: 0, y: 0, timestamp: new Date('2026-12-18') })),
});

describe('asset tracking layout', () => {
  it('one zone per reported zone, assets inside their zone, trails between zone centres', () => {
    const { zones, assets } = layoutByZone([asset('a', 'Stores', ['Receiving']), asset('b', 'Stores'), asset('c', 'Line 1')]);
    expect(zones.map((z) => z.name)).toEqual(['Line 1', 'Receiving', 'Stores']);
    for (const a of assets) {
      const z = zones.find((x) => x.name === a.location.zone)!;
      expect(a.location.x).toBeGreaterThanOrEqual(z.x);
      expect(a.location.x).toBeLessThanOrEqual(z.x + z.width);
      expect(a.location.y).toBeGreaterThanOrEqual(z.y);
      expect(a.location.y).toBeLessThanOrEqual(z.y + z.height);
    }
    expect(assets[0].location.x).not.toBe(assets[1].location.x);
    const receiving = zones.find((z) => z.name === 'Receiving')!;
    expect(assets[0].history[0]).toMatchObject({ x: receiving.x + receiving.width / 2, y: receiving.y + receiving.height / 2 });
    expect(layoutByZone([])).toEqual({ zones: [], assets: [] });
  });
});
