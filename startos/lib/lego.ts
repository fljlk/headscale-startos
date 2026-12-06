// Pure construction of lego commands (no SDK imports), unit-tested in
// test/lego.test.ts and reused by the Docker tests in Phase 4.
export const ACME_DIRECTORIES = {
  production: 'https://acme-v02.api.letsencrypt.org/directory',
  staging: 'https://acme-staging-v02.api.letsencrypt.org/directory',
} as const

export type AcmeSettings = {
  provider: string
  email: string | null
  ca: keyof typeof ACME_DIRECTORIES
}

/** Fixed wait between publishing the TXT record and asking for validation. */
export const LEGO_PROPAGATION_WAIT_SECONDS = 180

/** A conservative e-mail check; the value only ever reaches lego as one argv entry. */
export function isEmail(value: string): boolean {
  return /^[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9.-]{1,253}\.[A-Za-z]{2,63}$/.test(
    value,
  )
}

/**
 * `lego run` for `*.<zone>`; it obtains the certificate, or renews it only when
 * due. `server` overrides the CA directory (tests use Pebble).
 */
export function legoRunArgs(
  acme: AcmeSettings,
  zone: string,
  opts: { randomSleep: boolean; server?: string },
  paths: { providerEnv: string; legoPath: string },
): [string, ...string[]] {
  return [
    '/lego',
    'run',
    '--accept-tos',
    '--server',
    opts.server ?? ACME_DIRECTORIES[acme.ca],
    ...(acme.email ? ['--email', acme.email] : ['--account-id', 'headscale']),
    '--dns',
    acme.provider,
    '--env-file',
    paths.providerEnv,
    '--path',
    paths.legoPath,
    '--cert.name',
    'wildcard',
    '--key-type',
    'ec256',
    '--domains',
    `*.${zone}`,
    // lego's propagation checks can't work on StartOS (F16, Phase 5 Stage 2):
    // - containers can't query outside nameservers directly (UDP 53 to them
    //   times out), so the authoritative-server check never passes;
    // - the system resolver caches the TXT record for its TTL (an hour at
    //   some providers), so after a retry it returns the previous value.
    // Wait a fixed time instead; Let's Encrypt then queries the zone's
    // authoritative servers itself.
    '--dns.propagation.wait',
    `${LEGO_PROPAGATION_WAIT_SECONDS}s`,
    ...(opts.randomSleep ? [] : ['--no-random-sleep']),
  ]
}

/**
 * Renewal loop. The lego arguments are passed as positional parameters
 * (`"$@"`), never spliced into the shell string, so no stored value can be
 * interpreted by the shell.
 */
export function renewLoop(
  args: [string, ...string[]],
  intervalSeconds = 43_200,
): [string, ...string[]] {
  return [
    'sh',
    '-c',
    `while :; do sleep ${Math.floor(intervalSeconds)}; "$@" || echo "lego renewal attempt failed" >&2; done`,
    'lego-renew',
    ...args,
  ]
}
