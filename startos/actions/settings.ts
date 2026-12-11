import { isIP } from 'node:net'
import { policyCandidate, policyFile } from '../fileModels/files'
import { storeJson } from '../fileModels/store.json'
import { i18n } from '../i18n'
import {
  baseDomainClashes,
  isDuration,
  isPublicBaseDomain,
  validateBaseDomain,
} from '../lib/validate'
import { DEFAULT_POLICY } from '../lib/policy'
import { sdk } from '../sdk'
import { PATHS, withHeadscaleCli } from '../utils'

export const editPolicy = sdk.Action.withInput(
  'edit-policy',
  {
    name: i18n('Edit Access Policy'),
    description: i18n(
      'Change who can reach what. The policy is checked by Headscale before it replaces the current one.',
    ),
    warning: i18n(
      'A policy that allows everything (for example "dst": ["*"]) lets every device reach every other device, across users.',
    ),
    allowedStatuses: 'only-running',
    group: i18n('Settings'),
    visibility: 'enabled',
  },
  sdk.InputSpec.of({
    policy: sdk.Value.textarea({
      name: i18n('Policy (HuJSON)'),
      description: i18n(
        'Headscale access policy. See the Headscale policy reference.',
      ),
      required: true,
      default: DEFAULT_POLICY,
      minRows: 12,
      maxRows: 40,
    }),
  }),
  async () => ({ policy: (await policyFile.read().once()) ?? DEFAULT_POLICY }),
  async ({ effects, input }) => {
    // Validate against the live server (users, tags) before replacing the file.
    await policyCandidate.write(effects, input.policy)
    try {
      await withHeadscaleCli(effects, (cli) =>
        cli.runWithoutConfig(
          'check',
          'policy',
          `${PATHS.data}/config/policy.candidate.hujson`,
        ),
      )
    } catch (e) {
      throw new Error(
        i18n(
          'Headscale rejected the policy; the current one is unchanged. ${error}',
          {
            error: e instanceof Error ? e.message : String(e),
          },
        ),
      )
    }
    await policyFile.write(effects, input.policy)
    await sdk.restart(effects)
    return null
  },
)

export const dnsSettings = sdk.Action.withInput(
  'dns-settings',
  {
    name: i18n('DNS Settings'),
    description: i18n(
      'MagicDNS domain, and whether to force DNS resolvers on every device.',
    ),
    warning: null,
    allowedStatuses: 'any',
    group: i18n('Settings'),
    visibility: 'enabled',
  },
  sdk.InputSpec.of({
    baseDomain: sdk.Value.text({
      name: i18n('MagicDNS Base Domain'),
      description: i18n(
        'Devices get names like laptop.<base domain>. Must differ from your server’s public domain and not be a parent of it.',
      ),
      required: true,
      default: 'tailnet.internal',
    }),
    overrideLocalDns: sdk.Value.toggle({
      name: i18n('Force DNS Resolvers'),
      description: i18n(
        'Send all DNS queries from every device to the resolvers below. Off: devices keep their own DNS.',
      ),
      default: false,
    }),
    nameservers: sdk.Value.text({
      name: i18n('Resolvers'),
      description: i18n('Comma-separated IP addresses. Used only when forced.'),
      required: false,
      default: null,
    }),
  }),
  async () => {
    const dns = (await storeJson.read((s) => s.dns).once()) ?? null
    return dns
      ? {
          baseDomain: dns.baseDomain,
          overrideLocalDns: dns.overrideLocalDns,
          nameservers: dns.nameservers.join(', ') || null,
        }
      : null
  },
  async ({ effects, input }) => {
    const baseDomain = input.baseDomain.trim().toLowerCase()
    if (!validateBaseDomain(baseDomain)) {
      throw new Error(i18n('The base domain is not a valid domain name.'))
    }
    // Refuse up front what would otherwise stop Headscale at the next start.
    const primary = await storeJson.read((s) => s.primaryUrl).once()
    if (primary && baseDomainClashes(primary, baseDomain)) {
      throw new Error(
        i18n(
          'The base domain must not equal the primary URL host or be a parent of it.',
        ),
      )
    }
    const certs = await storeJson.read((s) => s.nodeCerts.enabled).once()
    if (certs && !isPublicBaseDomain(baseDomain)) {
      throw new Error(
        i18n(
          'Node certificates need a public base domain. Turn Node Certificates off first to use a private one.',
        ),
      )
    }
    const nameservers = (input.nameservers ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
    for (const ns of nameservers) {
      if (!isIP(ns))
        throw new Error(i18n('Not an IP address: ${ip}', { ip: ns }))
    }
    if (input.overrideLocalDns && nameservers.length === 0) {
      throw new Error(i18n('Forcing resolvers requires at least one resolver.'))
    }
    await storeJson.merge(effects, {
      dns: {
        baseDomain,
        overrideLocalDns: input.overrideLocalDns,
        nameservers,
      },
    })
    return null
  },
)

export const nodeExpiry = sdk.Action.withInput(
  'node-expiry',
  {
    name: i18n('Device Key Expiry'),
    description: i18n(
      'How long a device stays logged in before it must log in again. Tagged devices never expire.',
    ),
    warning: i18n(
      'Headless devices, such as a server’s Tailscale service, drop off the tailnet when their key expires, until someone logs them in again.',
    ),
    allowedStatuses: 'any',
    group: i18n('Settings'),
    visibility: 'enabled',
  },
  sdk.InputSpec.of({
    expiry: sdk.Value.select({
      name: i18n('Expiry'),
      description: null,
      default: '0',
      values: {
        '0': i18n('Never (default)'),
        '30d': i18n('30 days'),
        '90d': i18n('90 days'),
        '180d': i18n('180 days'),
        '365d': i18n('365 days'),
      },
    }),
  }),
  async () => {
    const e = (await storeJson.read((s) => s.nodeExpiry).once()) ?? '0'
    const known = ['0', '30d', '90d', '180d', '365d'] as const
    return { expiry: known.find((k) => k === e) ?? '0' }
  },
  async ({ effects, input }) => {
    if (!isDuration(input.expiry, true))
      throw new Error(i18n('Choose one of the listed expiry values.'))
    await storeJson.merge(effects, { nodeExpiry: input.expiry })
    return null
  },
)
