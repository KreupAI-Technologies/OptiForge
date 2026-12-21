import {
  isPrivateAddress,
  probeEndpoint,
} from '../../src/modules/cpq/services/cpq-integration-probe';

describe('CPQ integration connection test', () => {
  it('classifies private, loopback and link-local addresses', () => {
    for (const ip of [
      '10.0.0.1',
      '127.0.0.1',
      '169.254.169.254',
      '172.16.5.5',
      '192.168.1.1',
      '100.64.0.1',
      '::1',
      'fd00::1',
      'fe80::1',
      '::ffff:10.1.1.1',
      '0.0.0.0',
    ]) {
      expect(isPrivateAddress(ip)).toBe(true);
    }
    for (const ip of ['8.8.8.8', '172.32.0.1', '2606:4700::1111']) {
      expect(isPrivateAddress(ip)).toBe(false);
    }
  });

  it('refuses missing, malformed, non-http and private targets without calling out', async () => {
    const fetchSpy = jest.spyOn(global, 'fetch');
    expect((await probeEndpoint(undefined)).message).toMatch(/No API URL/);
    expect((await probeEndpoint('not a url')).success).toBe(false);
    expect((await probeEndpoint('ftp://example.com')).message).toMatch(/http/);
    expect((await probeEndpoint('http://169.254.169.254/latest')).message).toMatch(
      /private address/,
    );
    expect((await probeEndpoint('http://[::1]:3001/')).message).toMatch(/private address/);
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });
});
