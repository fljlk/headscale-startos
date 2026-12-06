import { X509Certificate } from 'node:crypto'
import { providerEnv, wildcardCert } from '../fileModels/files'
import { storeJson } from '../fileModels/store.json'
import { i18n } from '../i18n'
import { accountUrlFrom, ACME_DIRECTORIES, isEmail } from '../lib/lego'
import {
  isProviderCode,
  parseProviderEnv,
  renderProviderEnv,
} from '../lib/providerEnv'
import { wildcardZoneOf } from '../lib/validate'
import { sdk } from '../sdk'
import { PATHS } from '../utils'
import { group, result, single } from './results'

const credPair = (n: number) => ({
  [`name${n}`]: sdk.Value.text({
    name: i18n('Credential ${n} Name', { n: String(n) }),
    description: i18n('Environment variable name, e.g. DESEC_TOKEN.'),
    required: false,
    default: null,
  }),
  [`value${n}`]: sdk.Value.text({
    name: i18n('Credential ${n} Value', { n: String(n) }),
    description: null,
    required: false,
    default: null,
    masked: true,
  }),
})

export const certificateMode = sdk.Action.withInput(
  'certificate-mode',
  {
    name: i18n('Certificate Mode'),
    description: i18n(
      'Use the StartOS certificate (default), or a wildcard certificate that keeps the server’s hostname out of public Certificate Transparency logs.',
    ),
    warning: i18n(
      'Wildcard mode stores DNS-provider credentials on this server. Use a token limited to one TXT record if your provider allows it (see the wildcard certificate guide).',
    ),
    allowedStatuses: 'any',
    group: i18n('Settings'),
    visibility: 'enabled',
  },
  sdk.InputSpec.of({
    mode: sdk.Value.select({
      name: i18n('Mode'),
      description: null,
      default: 'startos',
      values: {
        startos: i18n('StartOS certificate'),
        wildcard: i18n('Wildcard (DNS-01)'),
      },
    }),
    provider: sdk.Value.text({
      name: i18n('DNS Provider'),
      description: i18n(
        'lego provider code, e.g. desec, cloudflare, acme-dns. Wildcard mode only.',
      ),
      required: false,
      default: null,
    }),
    email: sdk.Value.text({
      name: i18n('Contact Email'),
      description: i18n('Optional, for Let’s Encrypt expiry notices.'),
      required: false,
      default: null,
    }),
    ca: sdk.Value.select({
      name: i18n('Certificate Authority'),
      description: i18n(
        'Start with staging; switch to production once it works.',
      ),
      default: 'staging',
      values: {
        staging: i18n('Let’s Encrypt staging (testing)'),
        production: i18n('Let’s Encrypt production'),
      },
    }),
    ...credPair(1),
    ...credPair(2),
    ...credPair(3),
  }),
  async () => {
    const s = await storeJson.read().once()
    return s
      ? {
          mode: s.certMode,
          provider: s.acme.provider,
          email: s.acme.email,
          ca: s.acme.ca,
        }
      : null
  },
  async ({ effects, input }) => {
    const raw = input as Record<string, string | null | undefined>
    if (input.mode === 'startos') {
      // Don't keep DNS credentials (on disk and in backups) once they are unused.
      await providerEnv.write(effects, '')
      await storeJson.merge(effects, { certMode: 'startos' })
      return null
    }
    const provider = (input.provider ?? '').trim()
    if (!isProviderCode(provider)) {
      throw new Error(i18n('Enter a lego DNS provider code.'))
    }
    const email = input.email?.trim() || null
    if (email && !isEmail(email)) {
      throw new Error(i18n('Enter a valid email address, or leave it empty.'))
    }
    const lines = [1, 2, 3]
      .map((n) => [raw[`name${n}`]?.trim(), raw[`value${n}`]?.trim()])
      .filter(([k, v]) => k || v)
      .map(([k, v]) => `${k ?? ''}=${v ?? ''}`)
      .join('\n')
    if (lines) {
      const parsed = parseProviderEnv(lines)
      if (!parsed.ok) {
        throw new Error(
          i18n('Credential ${n} is incomplete or invalid.', {
            n: String(parsed.line),
          }),
        )
      }
      await providerEnv.write(effects, renderProviderEnv(parsed.entries))
    } else if (!(await providerEnv.read().once())) {
      throw new Error(i18n('Enter the DNS provider credentials.'))
    }
    await storeJson.merge(effects, {
      certMode: 'wildcard',
      acme: {
        provider,
        email,
        ca: input.ca,
      },
    })
    return null
  },
)

export const certificateStatus = sdk.Action.withoutInput(
  'certificate-status',
  {
    name: i18n('Certificate Status'),
    description: i18n(
      'Wildcard mode: certificate expiry, the ACME account URL and a suggested CAA record.',
    ),
    warning: null,
    allowedStatuses: 'any',
    group: i18n('Settings'),
    visibility: 'enabled',
  },
  async ({ effects }) => {
    const store = await storeJson.read().once()
    const pem = await wildcardCert.read().once()
    const zone = store?.primaryUrl
      ? wildcardZoneOf(new URL(store.primaryUrl).hostname)
      : null
    // The account of the CA currently configured. Staging and production
    // accounts live side by side, and a CAA record naming the staging account
    // would block production renewals.
    const ca = store?.acme.ca ?? 'staging'
    const caHost = new URL(ACME_DIRECTORIES[ca]).host
    const accountUrl = await sdk.SubContainer.withTemp(
      effects,
      { imageId: 'lego' },
      sdk.Mounts.of().mountVolume({
        volumeId: 'main',
        subpath: 'acme',
        mountpoint: PATHS.acme,
        readonly: true,
      }),
      'lego-status',
      async (sub) => {
        const res = await sub.exec(
          [
            'sh',
            '-c',
            // Paths come in as positional parameters, not spliced into the script.
            // One account file only, so the output stays one JSON document.
            'f=$(find "$1" -path "*/$2/*" -name account.json 2>/dev/null | head -n 1); [ -n "$f" ] && head -c 65536 "$f"',
            'lego-status',
            `${PATHS.legoPath}/accounts`,
            caHost,
          ],
          { timeout: 10_000 },
        )
        return accountUrlFrom(String(res.stdout))
      },
    )
    const expiry = pem ? new X509Certificate(pem).validTo : i18n('None')
    const caa =
      ca !== 'production'
        ? i18n('Switch to Let’s Encrypt production first.')
        : accountUrl && zone
          ? `${zone}. CAA 0 issuewild "letsencrypt.org; accounturi=${accountUrl}; validationmethods=dns-01"`
          : i18n('Available after the first certificate is issued.')
    return result(
      i18n('Certificate Status'),
      i18n(
        'The CAA record lets only this server’s Let’s Encrypt account issue wildcard certificates for your domain. Add it at your DNS host after production issuance works.',
      ),
      group([
        single(
          i18n('Mode'),
          store?.certMode === 'wildcard'
            ? i18n('Wildcard')
            : i18n('StartOS certificate'),
        ),
        single(
          i18n('Certificate Authority'),
          store?.certMode !== 'wildcard'
            ? i18n('Not used')
            : ca === 'production'
              ? i18n('Let’s Encrypt production')
              : i18n('Let’s Encrypt staging'),
        ),
        single(i18n('Wildcard Certificate Expires'), expiry),
        single(i18n('ACME Account URL'), accountUrl ?? i18n('None'), {
          copyable: true,
        }),
        single(i18n('Suggested CAA Record'), caa, {
          copyable: ca === 'production' && !!(accountUrl && zone),
        }),
      ]),
    )
  },
)
