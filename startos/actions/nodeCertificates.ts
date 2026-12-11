import { rm } from 'node:fs/promises'
import { dnsChallengeSetting } from '../fileModels/files'
import { storeJson } from '../fileModels/store.json'
import { i18n } from '../i18n'
import {
  CHALLENGE_PROVIDERS,
  checkSettings,
  isChallengeProvider,
} from '../lib/dnsChallenge'
import { isPublicBaseDomain, zoneContains } from '../lib/validate'
import { sdk } from '../sdk'

const SLOTS = [1, 2, 3, 4] as const

const settingPair = (n: number) => ({
  [`name${n}`]: sdk.Value.text({
    name: i18n('Setting ${n} Name', { n: String(n) }),
    description: i18n('e.g. api_token. See the list in the provider field.'),
    required: false,
    default: null,
  }),
  [`value${n}`]: sdk.Value.text({
    name: i18n('Setting ${n} Value', { n: String(n) }),
    description: null,
    required: false,
    default: null,
    masked: true,
  }),
})

const providerList = Object.entries(CHALLENGE_PROVIDERS)
  .map(([p, s]) => `${p}: ${s.join(', ')}`)
  .join('; ')

/** Remove the stored setting files, so unused credentials leave disk and backups. */
async function clearSettings(names: readonly string[]) {
  for (const n of names) {
    await rm(sdk.volumes.main.subpath(`/dnschallenge/${n}`), { force: true })
  }
}

export const nodeCertificates = sdk.Action.withInput(
  'node-certificates',
  {
    name: i18n('Node Certificates'),
    description: i18n(
      'Let devices get TLS certificates for their MagicDNS names, for `tailscale cert` and HTTPS with `tailscale serve`. Headscale writes the DNS-01 challenge records through your DNS provider.',
    ),
    warning: i18n(
      'This stores DNS-provider credentials on this server. Use a token limited to the MagicDNS base domain’s zone if your provider allows it. The base domain must be a public domain you control.',
    ),
    allowedStatuses: 'any',
    group: i18n('Settings'),
    visibility: 'enabled',
  },
  sdk.InputSpec.of({
    enabled: sdk.Value.toggle({
      name: i18n('Enabled'),
      description: null,
      default: false,
    }),
    provider: sdk.Value.select({
      name: i18n('DNS Provider'),
      description: i18n('Settings per provider: ${list}', {
        list: providerList,
      }),
      default: 'cloudflare',
      values: Object.fromEntries(
        Object.keys(CHALLENGE_PROVIDERS).map((p) => [p, p]),
      ) as Record<keyof typeof CHALLENGE_PROVIDERS, string>,
    }),
    zone: sdk.Value.text({
      name: i18n('DNS Zone'),
      description: i18n(
        'The domain as your DNS provider knows it, when the MagicDNS base domain is below it, e.g. example.com for ts.example.com. Empty: the base domain.',
      ),
      required: false,
      default: null,
    }),
    ...settingPair(1),
    ...settingPair(2),
    ...settingPair(3),
    ...settingPair(4),
  }),
  async () => {
    const nc = await storeJson.read((s) => s.nodeCerts).once()
    if (!nc) return null
    const names: Record<string, string> = {}
    nc.settings.forEach((s, i) => (names[`name${i + 1}`] = s))
    return {
      enabled: nc.enabled,
      zone: nc.zone,
      ...(nc.provider && isChallengeProvider(nc.provider)
        ? { provider: nc.provider }
        : {}),
      ...names,
    }
  },
  async ({ effects, input }) => {
    const raw = input as unknown as Record<string, string | null | undefined>
    const current = await storeJson.read((s) => s.nodeCerts).once()
    const rev = (current?.rev ?? 0) + 1
    if (!input.enabled) {
      await clearSettings(current?.settings ?? [])
      await storeJson.merge(effects, {
        nodeCerts: {
          enabled: false,
          provider: null,
          settings: [],
          zone: null,
          rev,
        },
      })
      return null
    }
    const baseDomain = await storeJson.read((s) => s.dns.baseDomain).once()
    if (!baseDomain || !isPublicBaseDomain(baseDomain)) {
      throw new Error(
        i18n(
          'Set a public MagicDNS base domain with DNS Settings first, e.g. ts.example.com.',
        ),
      )
    }
    const zone = input.zone?.trim().toLowerCase() || null
    if (zone && !zoneContains(zone, baseDomain)) {
      throw new Error(
        i18n(
          'The DNS zone must be the MagicDNS base domain or a parent of it, e.g. example.com for ts.example.com.',
        ),
      )
    }
    const pairs = SLOTS.map(
      (n) =>
        [raw[`name${n}`]?.trim() ?? '', raw[`value${n}`]?.trim() ?? ''] as [
          string,
          string,
        ],
    ).filter(([k, v]) => k || v)
    let names = current?.settings ?? []
    // No value entered: keep the stored settings, as long as the provider is the same.
    if (pairs.every(([, v]) => !v)) {
      if (current?.provider !== input.provider || names.length === 0) {
        throw new Error(i18n('Enter the DNS provider settings.'))
      }
    } else {
      const checked = checkSettings(input.provider, pairs)
      if (!checked.ok) {
        throw new Error(
          checked.reason === 'unknown-setting'
            ? i18n('${provider} has no setting ${key}.', {
                provider: input.provider,
                key: checked.key,
              })
            : checked.reason === 'duplicate'
              ? i18n('${key} is entered twice.', { key: checked.key })
              : i18n('Enter a one-line value for ${key}.', {
                  key: checked.key,
                }),
        )
      }
      await clearSettings(names)
      for (const [k, v] of checked.entries) {
        await dnsChallengeSetting(k).write(effects, v)
      }
      names = checked.entries.map(([k]) => k)
    }
    await storeJson.merge(effects, {
      nodeCerts: {
        enabled: true,
        provider: input.provider,
        settings: names,
        zone,
        rev,
      },
    })
    return null
  },
)
