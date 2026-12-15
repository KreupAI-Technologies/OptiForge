/**
 * Parses TRUST_PROXY into the value Express expects for `trust proxy`.
 *
 * Express then works out `req.ip` from X-Forwarded-For by walking in from
 * the right and skipping only proxies it trusts, so a client can't pick its
 * own IP by sending the header. With nothing set, no proxy is trusted and
 * `req.ip` is the TCP peer.
 *
 *   unset / "false" / "0"  -> false (direct exposure; ignore the header)
 *   "1", "2", ...          -> that many hops (e.g. "1" behind one load balancer,
 *                             as on Render, Heroku, Fly or a single nginx)
 *   "loopback", "10.0.0.0/8, uniquelocal", ...
 *                          -> those addresses/subnets (Express names allowed)
 *   "true"                 -> refused: it trusts every hop, which is the
 *                             spoofable behaviour this exists to prevent
 */
export function parseTrustProxy(raw: string | undefined): false | number | string[] {
  const value = (raw ?? '').trim();
  if (value === '' || value === 'false' || value === '0') {
    return false;
  }
  if (value === 'true') {
    throw new Error(
      'TRUST_PROXY=true trusts every X-Forwarded-For hop, so clients could spoof their IP. ' +
        'Set the number of proxies in front of the app (usually 1) or their addresses.',
    );
  }
  if (/^\d+$/.test(value)) {
    return Number(value);
  }
  return value
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}
