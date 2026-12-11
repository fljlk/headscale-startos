// Pure validation helpers (no SDK imports), unit-tested in test/validate.test.ts.
// Callers map the returned problem codes to translated messages.

export type UrlProblem =
  | 'not-a-url'
  | 'not-https'
  | 'not-port-443'
  | 'has-path'
  | 'host-is-ip'
  | 'host-not-public'
  | 'base-domain-clash'
  | 'outside-wildcard-zone'

const DOMAIN_RE =
  /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/

/** True for a lowercase fully qualified domain name without a trailing dot. */
export function isDomain(value: string): boolean {
  return DOMAIN_RE.test(value)
}

/** The wildcard zone a host belongs to: the host minus its first label. */
export function wildcardZoneOf(host: string): string | null {
  const dot = host.indexOf('.')
  if (dot < 0) return null
  const zone = host.slice(dot + 1)
  return isDomain(zone) ? zone : null
}

/**
 * Check a candidate `server_url` against the package rules (ADR 0003):
 * https, port 443, a public domain name, no path, no clash with the MagicDNS
 * base domain, and in wildcard mode exactly one label under the zone.
 */
export function validateServerUrl(
  url: string,
  opts: { baseDomain: string | null; wildcardZone: string | null },
): UrlProblem | null {
  let u: URL
  try {
    u = new URL(url)
  } catch {
    return 'not-a-url'
  }
  if (u.protocol !== 'https:') return 'not-https'
  if (u.port !== '' && u.port !== '443') return 'not-port-443'
  if (u.pathname !== '/' && u.pathname !== '') return 'has-path'
  const host = u.hostname.toLowerCase()
  if (/^\d+\.\d+\.\d+\.\d+$/.test(host) || host.startsWith('[')) {
    return 'host-is-ip'
  }
  if (
    !isDomain(host) ||
    host.endsWith('.local') ||
    host.endsWith('.onion') ||
    host.endsWith('.internal')
  ) {
    return 'host-not-public'
  }
  if (opts.baseDomain) {
    const base = opts.baseDomain.toLowerCase()
    // Upstream rejects a base_domain equal to the server_url host or a suffix of it.
    if (host === base || host.endsWith(`.${base}`)) return 'base-domain-clash'
  }
  if (opts.wildcardZone && wildcardZoneOf(host) !== opts.wildcardZone) {
    return 'outside-wildcard-zone'
  }
  return null
}

/** True when a MagicDNS base domain equals the URL's host or is a parent of it. */
export function baseDomainClashes(url: string, baseDomain: string): boolean {
  let host: string
  try {
    host = new URL(url).hostname.toLowerCase()
  } catch {
    return false
  }
  const base = baseDomain.toLowerCase()
  return host === base || host.endsWith(`.${base}`)
}

/** The canonical server_url form: scheme and host only, no port or path. */
export function canonicalServerUrl(url: string): string {
  const u = new URL(url)
  return `https://${u.hostname.toLowerCase()}`
}

/** MagicDNS base domain rules: a domain name, not a public suffix we can guess. */
export function validateBaseDomain(value: string): boolean {
  return isDomain(value.toLowerCase())
}

/**
 * Node certificates need a lowercase base domain under a public suffix: the
 * CA looks up its DNS-01 TXT records on the public internet.
 */
export function isPublicBaseDomain(value: string): boolean {
  return (
    isDomain(value) &&
    !/\.(internal|local|lan|home\.arpa|onion|test|invalid|localhost)$/.test(
      value,
    )
  )
}

/**
 * True when `zone` is a domain that equals `baseDomain` or is a parent of it,
 * as Headscale requires of `dns.certificates.zone`.
 */
export function zoneContains(zone: string, baseDomain: string): boolean {
  return (
    isDomain(zone) && (baseDomain === zone || baseDomain.endsWith(`.${zone}`))
  )
}

/**
 * Durations accepted by Headscale for key and node expiry, e.g. 30m, 1h, 90d.
 * `allowZero` admits "0" (never expire), used for node key expiry.
 */
export function isDuration(value: string, allowZero = false): boolean {
  if (allowZero && value === '0') return true
  return /^[1-9]\d{0,4}(m|h|d)$/.test(value)
}
