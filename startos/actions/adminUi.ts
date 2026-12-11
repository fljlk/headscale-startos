import { T, utils } from '@start9labs/start-sdk'
import { storeJson } from '../fileModels/store.json'
import { i18n } from '../i18n'
import { sdk } from '../sdk'
import { UI_GATE_USER, withHeadscaleCli } from '../utils'
import { group, result, secretResult, single } from './results'

export const newUiPassword = () =>
  utils.getDefaultString({ charset: 'a-z,A-Z,0-9', len: 24 })

const uiEnabled = async (effects: T.Effects) =>
  !!(await storeJson.read((s) => s.ui.enabled).const(effects))

export const toggleAdminUi = sdk.Action.withoutInput(
  'toggle-admin-ui',
  async ({ effects }) => {
    const enabled = await uiEnabled(effects)
    return {
      name: enabled ? i18n('Disable Admin UI') : i18n('Enable Admin UI'),
      description: enabled
        ? i18n('The admin web UI is on. Run this to turn it off.')
        : i18n('The admin web UI is off. Run this to turn it on.'),
      warning: enabled
        ? i18n(
            'Turns the admin web UI off. Its address stops answering until you turn it on again.',
          )
        : i18n(
            'Turns the admin web UI on, behind its password. Keep its address private.',
          ),
      allowedStatuses: 'any',
      group: i18n('Admin UI'),
      visibility: 'enabled',
    }
  },
  async ({ effects }) => {
    const ui = await storeJson.read((s) => s.ui).once()
    await storeJson.merge(effects, {
      ui: {
        enabled: !ui?.enabled,
        password: ui?.password || newUiPassword(),
      },
    })
    return null
  },
)

export const showUiPassword = sdk.Action.withoutInput(
  'show-ui-password',
  async ({ effects }) => ({
    name: i18n('Show Admin UI Password'),
    description: i18n(
      'The password StartOS asks for before opening the admin UI.',
    ),
    warning: null,
    allowedStatuses: 'any',
    group: i18n('Admin UI'),
    visibility: (await uiEnabled(effects)) ? 'enabled' : 'hidden',
  }),
  async () => {
    const ui = await storeJson.read((s) => s.ui).once()
    if (!ui?.password) throw new Error(i18n('The admin UI is off.'))
    return result(
      i18n('Admin UI Password'),
      null,
      group([
        single(i18n('User Name'), UI_GATE_USER, { copyable: true }),
        single(i18n('Password'), ui.password, { masked: true, copyable: true }),
      ]),
    )
  },
)

export const rotateUiPassword = sdk.Action.withoutInput(
  'rotate-ui-password',
  async ({ effects }) => ({
    name: i18n('Rotate Admin UI Password'),
    description: i18n(
      'Replace the admin UI password. The new one is shown once.',
    ),
    warning: i18n('The old password stops working immediately.'),
    allowedStatuses: 'any',
    group: i18n('Admin UI'),
    visibility: (await uiEnabled(effects)) ? 'enabled' : 'hidden',
  }),
  async ({ effects }) => {
    const password = newUiPassword()
    await storeJson.merge(effects, { ui: { password } })
    return secretResult(
      i18n('Admin UI Password'),
      i18n('User name: ${user}', { user: UI_GATE_USER }),
      password,
    )
  },
)

export const createUiLoginKey = sdk.Action.withoutInput(
  'create-ui-login-key',
  async ({ effects }) => ({
    name: i18n('Create Admin UI Login Key'),
    description: i18n(
      'Create a Headscale API key to sign in to the admin UI. It expires after 30 days and is shown once.',
    ),
    warning: i18n(
      'This key has full admin rights over Headscale, also through the public control-server address. Treat it like a root password.',
    ),
    allowedStatuses: 'only-running',
    group: i18n('Admin UI'),
    visibility: (await uiEnabled(effects)) ? 'enabled' : 'hidden',
  }),
  async ({ effects }) => {
    const key = (
      await withHeadscaleCli(effects, (cli) =>
        cli.run('api', 'keys', 'create', '--expiry', '30d'),
      )
    ).trim()
    if (!key) throw new Error(i18n('Headscale returned no key.'))
    return secretResult(
      i18n('Admin UI Login Key'),
      i18n('Paste it into the admin UI login page. It cannot be shown again.'),
      key,
    )
  },
)

export const expireUiKeys = sdk.Action.withoutInput(
  'expire-ui-keys',
  {
    name: i18n('Expire All API Keys'),
    description: i18n(
      'Revoke every Headscale API key, signing out every admin UI session.',
    ),
    warning: i18n(
      'Revokes every Headscale API key. Every admin UI session is signed out, and any other tool using an API key stops working.',
    ),
    allowedStatuses: 'only-running',
    group: i18n('Admin UI'),
    visibility: 'enabled',
  },
  async ({ effects }) => {
    const count = await withHeadscaleCli(effects, async (cli) => {
      const keys =
        (await cli.json<{ prefix: string }[] | null>('api', 'keys', 'list')) ??
        []
      // Deleting an API key revokes it; the list holds no revoked key.
      for (const k of keys)
        await cli.run('api', 'keys', 'delete', k.prefix, '--force')
      return keys.length
    })
    return result(
      i18n('API Keys Expired'),
      i18n('${count} key(s) expired.', { count: String(count) }),
      null,
    )
  },
)
