import { promises as dns } from 'dns';
import { BlockList, isIP, Socket } from 'net';
import { BadRequestException } from '@nestjs/common';

/**
 * Addresses a tenant-configured integration must not reach on a shared
 * (SaaS) deployment: loopback, private ranges, link-local (cloud metadata
 * at 169.254.169.254), CGNAT, multicast and unspecified.
 *
 * On-prem installs usually talk to machines on the plant LAN, so setting
 * OUTBOUND_ALLOW_PRIVATE_HOSTS=true lifts the private-range block there.
 */
const blocked = new BlockList();
for (const [net, prefix] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.168.0.0', 16],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4],
] as const) {
  blocked.addSubnet(net, prefix, 'ipv4');
}
for (const [net, prefix] of [
  ['::', 128],
  ['::1', 128],
  ['fc00::', 7],
  ['fe80::', 10],
  ['ff00::', 8],
] as const) {
  blocked.addSubnet(net, prefix, 'ipv6');
}

export function isBlockedAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 0) {
    return true;
  }
  const mapped = address.toLowerCase().match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) {
    return blocked.check(mapped[1], 'ipv4');
  }
  return blocked.check(address, family === 4 ? 'ipv4' : 'ipv6');
}

function privateHostsAllowed(): boolean {
  return (process.env.OUTBOUND_ALLOW_PRIVATE_HOSTS ?? '').toLowerCase() === 'true';
}

/**
 * Resolves `host` and returns the address to connect to, refusing hosts
 * that resolve to a blocked range (every resolved address is checked, so a
 * name with one public and one private record is refused too).
 */
export async function resolveOutboundHost(host: string): Promise<string> {
  const name = (host ?? '').trim();
  if (!name) {
    throw new BadRequestException('Host is not configured');
  }
  let addresses: string[];
  try {
    addresses = isIP(name)
      ? [name]
      : (await dns.lookup(name, { all: true, verbatim: true })).map((a) => a.address);
  } catch {
    throw new BadRequestException(`Host ${name} could not be resolved`);
  }
  if (addresses.length === 0) {
    throw new BadRequestException(`Host ${name} could not be resolved`);
  }
  if (!privateHostsAllowed() && addresses.some(isBlockedAddress)) {
    throw new BadRequestException(
      `Host ${name} resolves to a private or reserved address, which is not allowed on this deployment`,
    );
  }
  return addresses[0];
}

export interface TcpProbeResult {
  reachable: boolean;
  latencyMs: number | null;
  error: string | null;
}

/** Opens (and closes) a TCP connection to address:port, timing the handshake. */
export function probeTcp(
  address: string,
  port: number,
  timeoutMs: number,
): Promise<TcpProbeResult> {
  return new Promise((resolve) => {
    const started = process.hrtime.bigint();
    const socket = new Socket();
    const finish = (result: TcpProbeResult) => {
      socket.destroy();
      resolve(result);
    };
    socket.setTimeout(timeoutMs);
    socket.once('connect', () =>
      finish({
        reachable: true,
        latencyMs: Number((process.hrtime.bigint() - started) / 1_000_000n),
        error: null,
      }),
    );
    socket.once('timeout', () =>
      finish({ reachable: false, latencyMs: null, error: `No response within ${timeoutMs} ms` }),
    );
    socket.once('error', (err: NodeJS.ErrnoException) =>
      finish({ reachable: false, latencyMs: null, error: err.code ?? err.message }),
    );
    socket.connect(port, address);
  });
}
