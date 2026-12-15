import { createServer, Server } from 'net';
import { BadRequestException, NotImplementedException } from '@nestjs/common';
import {
  isBlockedAddress,
  probeTcp,
  resolveOutboundHost,
} from '../../src/common/net/outbound-host';
import { MESIntegrationService } from '../../src/modules/production/services/mes-integration.service';

describe('outbound host guard', () => {
  const saved = process.env.OUTBOUND_ALLOW_PRIVATE_HOSTS;
  afterEach(() => {
    if (saved === undefined) {
      delete process.env.OUTBOUND_ALLOW_PRIVATE_HOSTS;
    } else {
      process.env.OUTBOUND_ALLOW_PRIVATE_HOSTS = saved;
    }
  });

  it.each([
    '127.0.0.1',
    '10.1.2.3',
    '172.20.0.1',
    '192.168.1.10',
    '169.254.169.254',
    '100.64.0.1',
    '0.0.0.0',
    '::1',
    'fd00::1',
    'fe80::1',
    '::ffff:127.0.0.1',
  ])('blocks %s', (ip) => expect(isBlockedAddress(ip)).toBe(true));

  it.each(['8.8.8.8', '20.50.1.1', '2606:4700::1111'])('allows %s', (ip) =>
    expect(isBlockedAddress(ip)).toBe(false),
  );

  it('refuses a private host on a shared deployment, allows it when on-prem says so', async () => {
    delete process.env.OUTBOUND_ALLOW_PRIVATE_HOSTS;
    await expect(resolveOutboundHost('localhost')).rejects.toBeInstanceOf(BadRequestException);
    await expect(resolveOutboundHost('169.254.169.254')).rejects.toBeInstanceOf(
      BadRequestException,
    );
    process.env.OUTBOUND_ALLOW_PRIVATE_HOSTS = 'true';
    await expect(resolveOutboundHost('127.0.0.1')).resolves.toBe('127.0.0.1');
  });

  it('refuses an empty host', async () => {
    await expect(resolveOutboundHost('  ')).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('TCP probe', () => {
  let server: Server;
  let port: number;
  beforeAll(async () => {
    server = createServer((s) => s.end());
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
    port = (server.address() as { port: number }).port;
  });
  afterAll(() => new Promise<void>((r) => server.close(() => r())));

  it('reports a listening port as reachable with a latency', async () => {
    const res = await probeTcp('127.0.0.1', port, 2000);
    expect(res.reachable).toBe(true);
    expect(res.latencyMs).toBeGreaterThanOrEqual(0);
  });

  it('reports a closed port as unreachable', async () => {
    const closed = createServer();
    await new Promise<void>((r) => closed.listen(0, '127.0.0.1', () => r()));
    const freePort = (closed.address() as { port: number }).port;
    await new Promise<void>((r) => closed.close(() => r()));
    const res = await probeTcp('127.0.0.1', freePort, 2000);
    expect(res).toMatchObject({ reachable: false, latencyMs: null });
    expect(res.error).toBe('ECONNREFUSED');
  });
});

describe('MESIntegrationService connection test and sync', () => {
  const integration: any = {
    id: 'i1',
    integrationName: 'Line 1 OPC',
    protocol: 'opc_ua',
    status: 'active',
    errorCount: 0,
    connectionConfig: { host: '127.0.0.1', port: 1, timeout: 1000 },
  };
  const repo: any = {
    findOne: jest.fn(async () => integration),
    save: jest.fn(async (x) => x),
  };
  const service = new MESIntegrationService(repo);

  beforeEach(() => {
    process.env.OUTBOUND_ALLOW_PRIVATE_HOSTS = 'true';
    integration.errorCount = 0;
    repo.save.mockClear();
  });
  afterAll(() => delete process.env.OUTBOUND_ALLOW_PRIVATE_HOSTS);

  it('does not pretend to sync', async () => {
    await expect(service.sync('i1')).rejects.toBeInstanceOf(NotImplementedException);
    expect(repo.save).not.toHaveBeenCalled();
  });

  it('reports an unreachable machine and counts the error', async () => {
    const res = await service.testConnection('i1');
    expect(res.connectionStatus).toBe('unreachable');
    expect(integration.errorCount).toBe(1);
  });

  it('refuses an integration with no port', async () => {
    integration.connectionConfig = { host: '127.0.0.1' };
    await expect(service.testConnection('i1')).rejects.toBeInstanceOf(BadRequestException);
    integration.connectionConfig = { host: '127.0.0.1', port: 1, timeout: 1000 };
  });
});
