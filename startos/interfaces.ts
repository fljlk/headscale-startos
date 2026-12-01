import { storeJson } from './fileModels/store.json'
import { i18n } from './i18n'
import { primaryUrl } from './primaryUrl'
import { sdk } from './sdk'
import {
  adminHostId,
  adminInterfaceId,
  CONTROL_PORT,
  controlHostId,
  controlInterfaceId,
  UI_GATE_USER,
  UI_PORT,
} from './utils'

export const setInterfaces = sdk.setupInterfaces(async ({ effects }) => {
  // Re-runs when the certificate mode or the admin UI settings change.
  const certMode = await storeJson.read((s) => s.certMode).const(effects)
  const ui = (await storeJson.read((s) => s.ui).const(effects)) ?? {
    enabled: false,
    password: null,
  }

  // Control server (ADR 0001, 0002). Clients speak Tailscale's control
  // protocol, an HTTP/1.1 upgrade, so StartOS must not parse HTTP:
  //  - StartOS certificate: StartOS terminates TLS and pipes raw TCP.
  //  - Wildcard: StartOS passes TLS through (SNI-routed); Headscale serves it.
  const controlMulti = sdk.MultiHost.of(effects, controlHostId)
  const controlOrigin =
    certMode === 'wildcard'
      ? await controlMulti.bindPort(CONTROL_PORT, {
          protocol: null,
          preferredExternalPort: 443,
          secure: { ssl: true },
          addSsl: null,
        })
      : await controlMulti.bindPort(CONTROL_PORT, {
          protocol: null,
          preferredExternalPort: CONTROL_PORT,
          secure: null,
          addSsl: { alpn: ['http/1.1'], preferredExternalPort: 443 },
        })

  const control = sdk.createInterface(effects, {
    name: i18n('Control Server'),
    id: controlInterfaceId,
    description: i18n(
      'The address your Tailscale devices log in to. Publish it on a public domain over HTTPS on port 443, then choose it with Set Primary URL.',
    ),
    type: 'api',
    masked: false,
    schemeOverride: { ssl: 'https', noSsl: null },
    username: null,
    path: '',
    query: {},
    preferredLauncherAddress: await primaryUrl.bestUsable(effects).const(),
  })
  const receipts = [await controlOrigin.export([control])]

  // Admin UI (ADR 0011), behind a StartOS basic-auth gate. Private use only.
  if (ui.enabled && ui.password) {
    const adminMulti = sdk.MultiHost.of(effects, adminHostId)
    const adminOrigin = await adminMulti.bindPort(UI_PORT, {
      protocol: 'http',
      proxy: {
        auth: {
          type: 'basic',
          credentials: [{ username: UI_GATE_USER, password: ui.password }],
          realm: 'Headscale admin',
        },
      },
    })
    const admin = sdk.createInterface(effects, {
      name: i18n('Admin UI'),
      id: adminInterfaceId,
      description: i18n(
        'Headplane web interface for managing users, devices and routes. Keep it private: do not publish it on a public domain.',
      ),
      type: 'ui',
      masked: false,
      schemeOverride: null,
      username: null,
      path: '/admin',
      query: {},
    })
    receipts.push(await adminOrigin.export([admin]))
  }

  return receipts
})
