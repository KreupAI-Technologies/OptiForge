import { BlockList, isIP } from 'net';

/**
 * Matching for a company's IP allow-list (IT admin > Security > IP
 * whitelist): single addresses and CIDR ranges, IPv4 and IPv6. IPv4 clients
 * seen as IPv4-mapped IPv6 (::ffff:10.0.0.1) match their IPv4 entries.
 */

/** The canonical form of a client address (mapped IPv4 unwrapped). */
export function normaliseIp(ip: string | null | undefined): string {
  const v = String(ip ?? '')
    .trim()
    .replace(/^\[|\]$/g, '');
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(v);
  return mapped ? mapped[1] : v;
}

/** Why an allow-list entry is not usable, or null. */
export function allowEntryProblem(entry: string | null | undefined): string | null {
  const v = String(entry ?? '').trim();
  const [addr, prefix, extra] = v.split('/');
  if (extra !== undefined || !addr) return `"${v}" is not an IP address or CIDR range`;
  const family = isIP(addr);
  if (!family) return `"${v}" is not an IP address or CIDR range`;
  if (prefix !== undefined) {
    const n = Number(prefix);
    const max = family === 4 ? 32 : 128;
    if (!/^\d+$/.test(prefix) || n < 0 || n > max)
      return `"${v}" has an invalid prefix length (0-${max})`;
  }
  return null;
}

export function isRange(entry: string): boolean {
  return String(entry).includes('/');
}

/** True when `ip` is covered by any of the entries. */
export function ipAllowed(entries: string[], ip: string | null | undefined): boolean {
  const client = normaliseIp(ip);
  const family = isIP(client);
  if (!family) return false;
  const list = new BlockList();
  for (const raw of entries) {
    const v = String(raw).trim();
    if (allowEntryProblem(v)) continue;
    const [addr, prefix] = v.split('/');
    const f = isIP(addr) === 4 ? 'ipv4' : 'ipv6';
    if (prefix === undefined) list.addAddress(addr, f);
    else list.addSubnet(addr, Number(prefix), f);
  }
  return list.check(client, family === 4 ? 'ipv4' : 'ipv6');
}
