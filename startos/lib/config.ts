import type { ChallengeProvider } from './dnsChallenge'

// Pure generation of Headscale's and Headplane's config files (no SDK imports),
// unit-tested in test/config.test.ts. Security-relevant keys are fixed here and
// re-asserted on every start (ADR 0004, 0005); only the `Settings` fields are
// user-controllable, through actions.

export const PATHS = {
  data: '/data',
  config: '/data/config/config.yaml',
  policy: '/data/config/policy.hujson',
  db: '/data/headscale/db.sqlite',
  noiseKey: '/data/headscale/noise_private.key',
  socket: '/data/run/headscale.sock',
  acme: '/data/acme',
  legoPath: '/data/acme/lego',
  providerEnv: '/data/acme/provider.env',
  dnsChallenge: '/data/dnschallenge',
  certFile: '/data/acme/lego/certificates/wildcard.crt',
  keyFile: '/data/acme/lego/certificates/wildcard.key',
  headplaneConfig: '/data/headplane/config.yaml',
  headplaneData: '/data/headplane/data',
  cookieSecret: '/data/headplane/cookie_secret',
} as const

export const CONTROL_PORT = 8080
export const UI_PORT = 3000

export type CertMode = 'startos' | 'wildcard'

export type NodeCerts = {
  provider: ChallengeProvider
  /** Names of the settings stored under PATHS.dnsChallenge, never values. */
  settings: string[]
  /** The zone at the DNS provider, when the base domain is below its apex. */
  zone: string | null
}

export type Settings = {
  serverUrl: string
  certMode: CertMode
  baseDomain: string
  overrideLocalDns: boolean
  nameservers: string[]
  nodeExpiry: string
  /** Node certificates (`tailscale cert`, HTTPS for `tailscale serve`); null when off. */
  nodeCerts: NodeCerts | null
}

/** The `dns.challenge.provider` map: each setting read from its own file. */
export function providerConfig(
  c: NodeCerts,
  dir: string = PATHS.dnsChallenge,
): Record<string, string> {
  const out: Record<string, string> = { name: c.provider }
  for (const s of c.settings) out[s] = `file:${dir}/${s}`
  return out
}

export function buildHeadscaleConfig(s: Settings): Record<string, unknown> {
  const wildcard = s.certMode === 'wildcard'
  return {
    server_url: s.serverUrl,
    // All interfaces, IPv6 and IPv4: the SDK requires IPv6 listening for
    // bindings StartOS does not HTTP-proxy.
    listen_addr: `[::]:${CONTROL_PORT}`,
    // S3: /metrics is unauthenticated and /debug admits RFC1918 clients.
    metrics_listen_addr: '',
    noise: { private_key_path: PATHS.noiseKey },
    prefixes: {
      v4: '100.64.0.0/10',
      v6: 'fd7a:115c:a1e0::/48',
      allocation: 'sequential',
    },
    // S9: no embedded relay; Tailscale's public DERP map (upstream default).
    derp: {
      server: { enabled: false },
      urls: ['https://controlplane.tailscale.com/derpmap/default'],
      paths: [],
      refresh_interval: '3h',
    },
    // S4: updates arrive as StartOS package updates.
    check_updates: false,
    node: { expiry: s.nodeExpiry },
    database: {
      type: 'sqlite',
      sqlite: { path: PATHS.db, write_ahead_log: true },
    },
    // Headscale's built-in ACME stays off (no tls.acme.hostname): StartOS or
    // lego obtains its certificate.
    tls: {
      cert_path: wildcard ? PATHS.certFile : '',
      key_path: wildcard ? PATHS.keyFile : '',
      acme: { hostname: '' },
    },
    log: { level: 'info', format: 'text' },
    // S1: file mode; the package seeds a non-allow-all policy.
    policy: { mode: 'file', path: PATHS.policy },
    dns: {
      magic_dns: true,
      base_domain: s.baseDomain,
      // S13: clients keep their own resolvers unless the operator opts in.
      override_local_dns: s.overrideLocalDns,
      nameservers: {
        global: s.overrideLocalDns ? s.nameservers : [],
        split: {},
      },
      search_domains: [],
      extra_records: [],
      // Nodes run ACME themselves; Headscale only writes their DNS-01 TXT
      // records, in the zone of base_domain.
      certificates: {
        enabled: s.nodeCerts !== null,
        zone: s.nodeCerts?.zone ?? '',
      },
      challenge: {
        // The container cannot query outside nameservers, so Headscale's
        // propagation check could never pass; skip it (as lego waits instead).
        propagation_timeout: '0s',
        provider: s.nodeCerts ? providerConfig(s.nodeCerts) : {},
      },
    },
    unix_socket: PATHS.socket,
    unix_socket_permission: '0770',
    logtail: { enabled: false },
    taildrop: { enabled: true },
    // Upstream default: don't push auto-update as the default to clients.
    auto_update: { enabled: false },
  }
}

/**
 * Headplane's config. In StartOS-certificate mode Headscale speaks plain HTTP
 * inside the service, so Headplane calls it on loopback. In wildcard mode
 * Headscale serves TLS with a certificate valid only for the public name, so
 * Headplane calls the public URL (needs NAT loopback or StartTunnel).
 */
export function buildHeadplaneConfig(s: {
  serverUrl: string
  certMode: CertMode
}): Record<string, unknown> {
  return {
    server: {
      host: '0.0.0.0',
      port: UI_PORT,
      cookie_secret_path: PATHS.cookieSecret,
      cookie_secure: true,
      data_path: PATHS.headplaneData,
    },
    headscale: {
      url:
        s.certMode === 'wildcard'
          ? s.serverUrl
          : `http://127.0.0.1:${CONTROL_PORT}`,
      public_url: s.serverUrl,
      config_path: PATHS.config,
    },
    // No `integration` section: absent means none enabled. Listing disabled
    // blocks is not equivalent: Headplane 0.8.2 then requires their fields
    // (e.g. kubernetes.pod_name) and refuses to start (found in the Docker tests).
  }
}
