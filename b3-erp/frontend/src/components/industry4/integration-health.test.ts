import { integrationHealth } from './IntegrationHealthMonitor';

describe('integration health band', () => {
  it('follows status first, then recorded error rate and uptime', () => {
    expect(integrationHealth({ status: 'inactive', healthMetrics: { uptime: 100, errorRate: 0 } })).toBe('offline');
    expect(integrationHealth({ status: 'error' })).toBe('critical');
    expect(integrationHealth({ status: 'active' })).toBe('unknown');
    expect(integrationHealth({ status: 'active', healthMetrics: { uptime: 99.9, errorRate: 0.1 } })).toBe('healthy');
    expect(integrationHealth({ status: 'active', healthMetrics: { uptime: 98, errorRate: 0 } })).toBe('degraded');
    expect(integrationHealth({ status: 'maintenance', healthMetrics: { uptime: 100, errorRate: 0 } })).toBe('degraded');
    expect(integrationHealth({ status: 'active', healthMetrics: { uptime: 99.5, errorRate: 12 } })).toBe('critical');
  });
});
