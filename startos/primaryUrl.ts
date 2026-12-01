import { storeJson } from './fileModels/store.json'
import { i18n } from './i18n'
import { sdk } from './sdk'
import { controlHostId, controlInterfaceId } from './utils'

// server_url comes from the control interface's primary URL (ADR 0003).
// TLS addresses only, and no fallback: until the operator picks one,
// bestUsable() is null, a critical task is raised, and main won't start.
export const primaryUrl = sdk.setupPrimaryUrl({
  id: 'set-primary-url',
  hostId: controlHostId,
  interfaceId: controlInterfaceId,
  metadata: {
    name: i18n('Set Primary URL'),
    description: i18n(
      'Choose the public HTTPS address your Tailscale devices use to reach this server. It must be a public domain on port 443.',
    ),
    warning: i18n(
      'Every device pins this address. Changing it later logs every device out until it signs in again.',
    ),
    allowedStatuses: 'any',
    group: null,
    visibility: 'enabled',
  },
  field: { name: i18n('Primary URL'), description: null },
  // Public domains only: LAN IPs, .local and onion addresses are useless to
  // Tailscale clients off the LAN.
  filter: { visibility: 'public', kind: 'domain' },
  ssl: true,
  fallback: false,
  get: storeJson.read((s) => s.primaryUrl),
  set: (effects, url) => storeJson.merge(effects, { primaryUrl: url }),
})
