// Pure handling of the DNS provider Headscale uses for node certificates
// (`dns.certificates`, `dns.challenge.provider`), no SDK imports, unit-tested
// in test/dnsChallenge.test.ts. Every setting is stored in its own 0600 file
// and the config names it as `file:<path>`, so no credential reaches
// config.yaml, which Headplane reads.

/**
 * Headscale's providers and their settings (configuration reference,
 * `dns.challenge.provider`). Left out: `acmedns`, which needs one registration
 * per node, and `googleclouddns`, which takes a credential file path, not a
 * value. Added: `desec`, which this package's Headscale build patches in
 * (images/headscale-desec.patch, ADR 0013).
 */
export const CHALLENGE_PROVIDERS = {
  cloudflare: ['api_token', 'zone_token'],
  desec: ['token'],
  digitalocean: ['auth_token'],
  gigahost: ['api_key'],
  hetzner: ['api_token'],
  ovh: ['application_key', 'application_secret', 'consumer_key', 'endpoint'],
  porkbun: ['api_key', 'api_secret_key'],
  powerdns: ['api_token', 'server_id', 'server_url'],
  rfc2136: ['key', 'key_alg', 'key_name', 'server'],
} as const satisfies Record<string, readonly string[]>

export type ChallengeProvider = keyof typeof CHALLENGE_PROVIDERS

export function isChallengeProvider(p: string): p is ChallengeProvider {
  return Object.hasOwn(CHALLENGE_PROVIDERS, p)
}

export type SettingsResult =
  | { ok: true; entries: [string, string][] }
  | {
      ok: false
      reason: 'unknown-setting' | 'duplicate' | 'value'
      key: string
    }

/**
 * Check the settings entered for `provider`. Names are lowercased, as
 * Headscale does on load; values are taken verbatim but may not hold a line
 * break or NUL, so each fits in a one-line file.
 */
export function checkSettings(
  provider: ChallengeProvider,
  pairs: [string, string][],
): SettingsResult {
  const allowed: readonly string[] = CHALLENGE_PROVIDERS[provider]
  const seen = new Set<string>()
  const entries: [string, string][] = []
  for (const [rawKey, value] of pairs) {
    const key = rawKey.trim().toLowerCase()
    if (!allowed.includes(key))
      return { ok: false, reason: 'unknown-setting', key }
    if (seen.has(key)) return { ok: false, reason: 'duplicate', key }
    if (value === '' || /[\r\n\0]/.test(value)) {
      return { ok: false, reason: 'value', key }
    }
    seen.add(key)
    entries.push([key, value])
  }
  return { ok: true, entries }
}
