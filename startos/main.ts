import { createHash, X509Certificate } from 'node:crypto'
import { Daemons } from '@start9labs/start-sdk'
import type { HealthCheckResult } from '@start9labs/start-sdk/lib/health/checkFns'
import type { manifest } from './manifest'
import {
  headplaneConfig,
  headscaleConfig,
  wildcardCert,
} from './fileModels/files'
import { storeJson } from './fileModels/store.json'
import { i18n } from './i18n'
import { buildHeadplaneConfig, buildHeadscaleConfig } from './lib/config'
import {
  canonicalServerUrl,
  validateServerUrl,
  wildcardZoneOf,
  type UrlProblem,
} from './lib/validate'
import { primaryUrl } from './primaryUrl'
import { sdk } from './sdk'
import { headscale, mainVolumeMount, PATHS, RUN_UID, UI_PORT } from './utils'

const sha = (value: string) =>
  createHash('sha256').update(value).digest('hex').slice(0, 16)

export const urlProblemMessage = (p: UrlProblem): string =>
  ({
    'not-a-url': i18n('The primary URL is not a valid URL.'),
    'not-https': i18n('The primary URL must use https.'),
    'not-port-443': i18n(
      'The primary URL must use port 443: Tailscale clients expect it.',
    ),
    'has-path': i18n('The primary URL must not contain a path.'),
    'host-is-ip': i18n(
      'The primary URL must be a domain name, not an IP address.',
    ),
    'host-not-public': i18n(
      'The primary URL must be a public domain, not a .local, .onion or .internal name.',
    ),
    'base-domain-clash': i18n(
      'The MagicDNS base domain must not equal the primary URL host or be a parent of it. Change it with DNS Settings.',
    ),
    'outside-wildcard-zone': i18n(
      'In wildcard certificate mode the primary URL must be exactly one label under the certificate zone.',
    ),
  })[p]

/** lego `run` for *.<zone>; it obtains or renews only when due. */
export const legoRun = (
  acme: {
    provider: string
    email: string | null
    ca: 'staging' | 'production'
  },
  zone: string,
  opts: { randomSleep: boolean },
): [string, ...string[]] => [
  '/lego',
  'run',
  '--accept-tos',
  '--server',
  acme.ca === 'production'
    ? 'https://acme-v02.api.letsencrypt.org/directory'
    : 'https://acme-staging-v02.api.letsencrypt.org/directory',
  ...(acme.email ? ['--email', acme.email] : ['--account-id', 'headscale']),
  '--dns',
  acme.provider,
  '--env-file',
  PATHS.providerEnv,
  '--path',
  PATHS.legoPath,
  '--cert.name',
  'wildcard',
  '--key-type',
  'ec256',
  '--domains',
  `*.${zone}`,
  ...(opts.randomSleep ? [] : ['--no-random-sleep']),
]

export const main = sdk.setupMain(async ({ effects }) => {
  // Any change to the stored settings re-runs main.
  const store = await storeJson.read().const(effects)
  if (!store) throw new Error('store.json is missing')
  const selected = await primaryUrl.bestUsable(effects).const()
  const wildcard = store.certMode === 'wildcard'

  // A critical task blocks start until a URL is chosen; guard anyway.
  if (!selected) {
    throw new Error(i18n('Choose the primary URL before starting Headscale.'))
  }
  const zone = wildcard ? wildcardZoneOf(new URL(selected).hostname) : null
  const problem = validateServerUrl(selected, {
    baseDomain: store.dns.baseDomain,
    wildcardZone: wildcard ? zone : null,
  })

  // Ids are widened to string (Tailscale package pattern) because the set of
  // daemons depends on the certificate mode and the admin UI setting.
  const daemons: Daemons<typeof manifest, string> = sdk.Daemons.of(effects)

  // Invalid address: show why instead of starting a Headscale that would
  // fail or hand clients an unusable server_url.
  if (problem || (wildcard && !zone)) {
    return daemons.addHealthCheck('address' as never, {
      ready: {
        display: i18n('Address'),
        fn: () => ({
          result: 'failure',
          message: urlProblemMessage(problem ?? 'outside-wildcard-zone'),
        }),
      },
      requires: [],
    })
  }

  const serverUrl = canonicalServerUrl(selected)
  const settings = {
    serverUrl,
    certMode: store.certMode,
    baseDomain: store.dns.baseDomain,
    overrideLocalDns: store.dns.overrideLocalDns,
    nameservers: store.dns.nameservers,
    nodeExpiry: store.nodeExpiry,
  }
  const hsConfig = buildHeadscaleConfig(settings)
  await headscaleConfig.write(effects, hsConfig)

  // Wildcard mode: Headscale loads its certificate only at startup
  // (hscontrol/app.go), so a renewed certificate must restart it.
  const cert = wildcard ? await wildcardCert.read().const(effects) : null

  const mount = mainVolumeMount()
  const hsSub = sdk.SubContainer.of(
    effects,
    { imageId: 'headscale' },
    mount,
    'headscale',
  )
  // Least privilege: only the root ownership oneshot sees the whole volume.
  // lego sees /data/acme only; Headplane sees its own folder and a read-only
  // config.yaml, so neither can read the Noise key, database or each other's
  // secrets.
  const prepSub = sdk.SubContainer.of(
    effects,
    { imageId: 'lego' },
    mount,
    'prepare',
  )
  const acmeSub = sdk.SubContainer.of(
    effects,
    { imageId: 'lego' },
    sdk.Mounts.of().mountVolume({
      volumeId: 'main',
      subpath: 'acme',
      mountpoint: PATHS.acme,
      readonly: false,
    }),
    'lego',
  )

  // Ownership and modes on every start (StartOS mounts volumes root-owned).
  // Runs as root in the Alpine image; the distroless images have no shell.
  const prepare = [
    'set -e',
    `mkdir -p /data/config /data/headscale /data/run ${PATHS.legoPath} ${PATHS.headplaneData}`,
    `chown -R ${RUN_UID}:${RUN_UID} /data/headscale /data/run /data/acme /data/headplane`,
    'chmod 700 /data/headscale /data/acme /data/run',
    `for f in ${PATHS.providerEnv} ${PATHS.cookieSecret}; do [ -e "$f" ] && chmod 600 "$f" || true; done`,
    'chmod 755 /data/config && chmod 644 /data/config/*.yaml /data/config/*.hujson 2>/dev/null || true',
  ].join('\n')

  let d: Daemons<typeof manifest, string> = daemons
    .addOneshot('prepare' as never, {
      subcontainer: prepSub,
      exec: { command: ['sh', '-c', prepare], user: 'root' },
      requires: [],
    })
    .addHealthCheck('address' as never, {
      ready: {
        display: i18n('Address'),
        fn: () => ({
          result: 'success',
          message: i18n('Devices log in at ${url}', { url: serverUrl }),
        }),
      },
      requires: [],
    })

  if (wildcard && zone) {
    const acme = store.acme
    if (!acme.provider) {
      throw new Error(
        i18n('Complete Certificate Mode before starting in wildcard mode.'),
      )
    }
    const runArgs = { provider: acme.provider, email: acme.email, ca: acme.ca }
    d = d
      .addOneshot('acme-issue' as never, {
        subcontainer: acmeSub,
        exec: {
          command: legoRun(runArgs, zone, { randomSleep: false }),
          user: RUN_UID,
        },
        requires: ['prepare'],
      })
      .addDaemon('acme-renew' as never, {
        subcontainer: acmeSub,
        exec: {
          command: [
            'sh',
            '-c',
            `while :; do sleep 43200; ${legoRun(runArgs, zone, {
              randomSleep: true,
            })
              .map((a) => `'${a}'`)
              .join(' ')} || echo "lego renewal attempt failed" >&2; done`,
          ],
          user: RUN_UID,
        },
        ready: { display: null, fn: () => ({ result: 'success' }) },
        requires: ['acme-issue'],
      })
      .addHealthCheck('certificate' as never, {
        ready: {
          display: i18n('Certificate'),
          fn: async (): Promise<HealthCheckResult> => {
            const pem = await wildcardCert.read().once()
            if (!pem) {
              return {
                result: 'failure',
                message: i18n('No wildcard certificate yet. Check the logs.'),
              }
            }
            const days = Math.floor(
              (Date.parse(new X509Certificate(pem).validTo) - Date.now()) /
                86_400_000,
            )
            if (days < 0) {
              return {
                result: 'failure',
                message: i18n('The wildcard certificate has expired.'),
              }
            }
            const message = i18n(
              'Wildcard certificate valid for ${days} more days',
              { days: String(days) },
            )
            return days < 14
              ? { result: 'failure', message }
              : { result: 'success', message }
          },
        },
        requires: ['acme-issue'],
      })
  }

  d = d
    .addOneshot('configtest' as never, {
      subcontainer: hsSub,
      exec: { command: headscale('configtest'), user: RUN_UID },
      requires: wildcard ? ['prepare', 'acme-issue'] : ['prepare'],
    })
    .addDaemon('headscale' as never, {
      subcontainer: hsSub,
      exec: {
        command: headscale('serve'),
        user: RUN_UID,
        // Changes whenever the config or certificate does, so StartOS
        // restarts this daemon (it restarts only daemons whose spec changed).
        env: {
          HEADSCALE_STARTOS_REV: sha(JSON.stringify(hsConfig) + (cert ?? '')),
        },
      },
      ready: {
        display: i18n('Control Server'),
        gracePeriod: 30_000,
        fn: async (): Promise<HealthCheckResult> => {
          const res = await hsSub.exec(headscale('health'), { timeout: 5_000 })
          return res.exitCode === 0
            ? { result: 'success', message: i18n('Headscale is ready') }
            : {
                result: 'failure',
                message: i18n('Headscale is not responding. Check the logs.'),
              }
        },
      },
      requires: ['configtest'],
    })

  // Admin UI (ADR 0011).
  if (store.ui.enabled && store.ui.password) {
    const hpConfig = buildHeadplaneConfig({
      serverUrl,
      certMode: store.certMode,
    })
    await headplaneConfig.write(effects, hpConfig)
    const hpSub = sdk.SubContainer.of(
      effects,
      { imageId: 'headplane' },
      sdk.Mounts.of()
        .mountVolume({
          volumeId: 'main',
          subpath: 'headplane',
          mountpoint: '/data/headplane',
          readonly: false,
        })
        .mountVolume({
          volumeId: 'main',
          subpath: 'config/config.yaml',
          mountpoint: PATHS.config,
          readonly: true,
          type: 'file',
        }),
      'headplane',
    )
    d = d.addDaemon('headplane' as never, {
      subcontainer: hpSub,
      exec: {
        command: sdk.useEntrypoint(),
        user: RUN_UID,
        env: {
          HEADPLANE_CONFIG_PATH: PATHS.headplaneConfig,
          HEADSCALE_STARTOS_REV: sha(JSON.stringify(hpConfig)),
        },
      },
      ready: {
        display: i18n('Admin UI'),
        fn: () =>
          sdk.healthCheck.checkPortListening(effects, UI_PORT, {
            successMessage: i18n('The admin UI is ready'),
            errorMessage: i18n('The admin UI is not ready'),
          }),
      },
      requires: ['headscale'],
    })
  }

  return d
})
