import { X509Certificate } from 'node:crypto'
import { Daemons } from '@start9labs/start-sdk'
import type { HealthCheckResult } from '@start9labs/start-sdk/lib/health/checkFns'
import type { manifest } from './manifest'
import {
  headplaneConfig,
  headscaleConfig,
  wildcardCert,
  wildcardCertMeta,
} from './fileModels/files'
import { storeJson } from './fileModels/store.json'
import { i18n } from './i18n'
import { buildHeadplaneConfig, buildHeadscaleConfig } from './lib/config'
import { isChallengeProvider } from './lib/dnsChallenge'
import {
  ACME_DIRECTORIES,
  certIsStale,
  legoRunArgs,
  renewLoop,
  withCertReset,
} from './lib/lego'
import {
  canonicalServerUrl,
  isPublicBaseDomain,
  validateServerUrl,
  wildcardZoneOf,
  type UrlProblem,
} from './lib/validate'
import { primaryUrl } from './primaryUrl'
import { sdk } from './sdk'
import { headscale, mainVolumeMount, PATHS, RUN_UID, UI_PORT } from './utils'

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

const volume = (subpath: string, mountpoint: string, readonly: boolean) => ({
  volumeId: 'main' as const,
  subpath,
  mountpoint,
  readonly,
})

// Daemons.dynamic reconciles in place: when a watched value changes, only the
// daemons whose definition or `uses` changed are restarted (with their
// dependents). A static Daemons.of chain would restart everything, so even
// rotating the admin UI password would disconnect every client.
export const main = sdk.setupMain(async ({ effects }) =>
  sdk.Daemons.dynamic(effects, async ({ effects }) => {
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

    // Ids are widened to string (Tailscale package pattern) because the set
    // of daemons depends on the certificate mode and the admin UI setting.
    const daemons: Daemons<typeof manifest, string> = sdk.Daemons.of(effects)

    // Invalid address: show why instead of starting a Headscale that would
    // fail or hand clients an unusable server_url.
    if (problem || (wildcard && !zone)) {
      return daemons.addHealthCheck('address' as never, {
        ready: {
          display: i18n('Address'),
          gracePeriod: 0,
          trigger: sdk.trigger.onceTrigger,
          fn: () => ({
            result: 'failure',
            message: urlProblemMessage(problem ?? 'outside-wildcard-zone'),
          }),
        },
        requires: [],
      })
    }

    const serverUrl = canonicalServerUrl(selected)
    const nc = store.nodeCerts
    const nodeCerts =
      nc.enabled && nc.provider && isChallengeProvider(nc.provider)
        ? { provider: nc.provider, settings: nc.settings, zone: nc.zone }
        : null
    if (nodeCerts && !isPublicBaseDomain(store.dns.baseDomain)) {
      throw new Error(
        i18n(
          'Node certificates need a public MagicDNS base domain. Change it with DNS Settings, or turn Node Certificates off.',
        ),
      )
    }
    const hsConfig = buildHeadscaleConfig({
      serverUrl,
      certMode: store.certMode,
      baseDomain: store.dns.baseDomain,
      overrideLocalDns: store.dns.overrideLocalDns,
      nameservers: store.dns.nameservers,
      nodeExpiry: store.nodeExpiry,
      nodeCerts,
    })
    await headscaleConfig.write(effects, hsConfig)

    // Wildcard mode: Headscale loads its certificate only at startup
    // (hscontrol/app.go), so a renewal must restart it. lego writes
    // wildcard.json last (after .crt and .key), so watching it never catches
    // a new certificate with the old key.
    const certRev = wildcard
      ? ((await wildcardCertMeta.read().const(effects)) ?? null)
      : null

    // Least privilege. Only the root ownership oneshot sees the whole volume.
    // Headscale sees its config (read-only), database, socket and, in wildcard
    // mode, the certificate folder (read-only). lego sees /data/acme only.
    // Headplane sees its own folder and a read-only config.yaml.
    let hsMounts = sdk.Mounts.of()
      .mountVolume(volume('config', '/data/config', true))
      .mountVolume(volume('headscale', '/data/headscale', false))
      .mountVolume(volume('run', '/data/run', false))
    if (nodeCerts) {
      hsMounts = hsMounts.mountVolume(
        volume('dnschallenge', PATHS.dnsChallenge, true),
      )
    }
    if (wildcard) {
      hsMounts = hsMounts.mountVolume(
        volume(
          'acme/lego/certificates',
          `${PATHS.legoPath}/certificates`,
          true,
        ),
      )
    }
    const hsSub = sdk.SubContainer.of(
      effects,
      { imageId: 'headscale' },
      hsMounts,
      'headscale',
    )
    const prepSub = sdk.SubContainer.of(
      effects,
      { imageId: 'lego' },
      mainVolumeMount(),
      'prepare',
    )
    const acmeSub = sdk.SubContainer.of(
      effects,
      { imageId: 'lego' },
      sdk.Mounts.of().mountVolume(volume('acme', PATHS.acme, false)),
      'lego',
    )

    // Ownership and modes on every start (StartOS mounts volumes root-owned).
    // Runs as root in the Alpine image; the distroless images have no shell.
    const prepare = [
      'set -e',
      `mkdir -p /data/config /data/headscale /data/run ${PATHS.legoPath} ${PATHS.headplaneData} ${PATHS.dnsChallenge}`,
      // -h: never follow a symlink a service could have planted.
      `chown -hR ${RUN_UID}:${RUN_UID} /data/headscale /data/run /data/acme /data/headplane ${PATHS.dnsChallenge}`,
      `chmod 700 /data/headscale /data/acme /data/run ${PATHS.dnsChallenge}`,
      `for f in ${PATHS.providerEnv} ${PATHS.cookieSecret} ${PATHS.dnsChallenge}/*; do [ -f "$f" ] && chmod 600 "$f" || true; done`,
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
          // Read at check time: closures are not part of the reconciler's hash,
          // so a captured URL would go stale after a change.
          fn: async () => {
            const url = await storeJson.read((s) => s.primaryUrl).once()
            return {
              result: 'success',
              message: i18n('Devices log in at ${url}', {
                url: url ? canonicalServerUrl(url) : serverUrl,
              }),
            }
          },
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
      const runArgs = {
        provider: acme.provider,
        email: acme.email,
        ca: acme.ca,
      }
      // After a CA or domain change, the current certificate is replaced
      // rather than kept until it is due.
      const issueArgs = legoRunArgs(
        runArgs,
        zone,
        { randomSleep: false },
        PATHS,
      )
      const stale = certIsStale(certRev, ACME_DIRECTORIES[acme.ca], zone)
      d = d
        .addOneshot('acme-issue' as never, {
          subcontainer: acmeSub,
          exec: {
            command: stale
              ? withCertReset(issueArgs, PATHS.legoPath)
              : issueArgs,
            user: RUN_UID,
          },
          requires: ['prepare'],
        })
        .addDaemon('acme-renew' as never, {
          subcontainer: acmeSub,
          exec: {
            // Arguments go in as positional parameters, never into the shell string.
            command: renewLoop(
              legoRunArgs(runArgs, zone, { randomSleep: true }, PATHS),
            ),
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
              // Read at check time, like the address check above.
              const [meta, now] = await Promise.all([
                wildcardCertMeta.read().once(),
                storeJson
                  .read((s) => ({ ca: s.acme.ca, url: s.primaryUrl }))
                  .once(),
              ])
              const nowZone = now?.url
                ? wildcardZoneOf(new URL(now.url).hostname)
                : null
              if (
                now &&
                nowZone &&
                certIsStale(meta ?? null, ACME_DIRECTORIES[now.ca], nowZone)
              ) {
                return {
                  result: 'failure',
                  message: i18n(
                    'The certificate is from another certificate authority or domain. Restart Headscale to replace it.',
                  ),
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

    // configtest re-runs when the config or certificate changes; Headscale,
    // which requires it, then restarts as its dependent.
    // nodeCertsRev: new provider credentials, with the same setting names,
    // leave the config unchanged but must still restart Headscale.
    const hsUses = { hsConfig, certRev, nodeCertsRev: nc.rev }
    d = d
      .addOneshot('configtest' as never, {
        subcontainer: hsSub,
        exec: { command: headscale('check', 'config'), user: RUN_UID },
        requires: wildcard ? ['prepare', 'acme-issue'] : ['prepare'],
        uses: hsUses,
      })
      .addDaemon('headscale' as never, {
        subcontainer: hsSub,
        exec: { command: headscale('serve'), user: RUN_UID },
        uses: hsUses,
        ready: {
          display: i18n('Control Server'),
          gracePeriod: 30_000,
          fn: async (): Promise<HealthCheckResult> => {
            const res = await hsSub.exec(headscale('debug', 'health'), {
              timeout: 5_000,
            })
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
          .mountVolume(volume('headplane', '/data/headplane', false))
          .mountVolume({
            ...volume('config/config.yaml', PATHS.config, true),
            type: 'file',
          }),
        'headplane',
      )
      d = d.addDaemon('headplane' as never, {
        subcontainer: hpSub,
        exec: {
          command: sdk.useEntrypoint(),
          user: RUN_UID,
          env: { HEADPLANE_CONFIG_PATH: PATHS.headplaneConfig },
        },
        uses: hpConfig,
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
  }),
)
