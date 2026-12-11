import { i18n } from '../i18n'
import { sdk } from '../sdk'
import { HsNode, userIdByName, withHeadscaleCli } from '../utils'
import { group, result, secretResult, single } from './results'

const TAG_RE = /^tag:[a-z0-9][a-z0-9-]{0,62}$/
const ID_RE = '^[0-9]{1,10}$'

export const createAuthKey = sdk.Action.withInput(
  'create-auth-key',
  {
    name: i18n('Create Auth Key'),
    description: i18n(
      'Create a pre-authentication key to log a device in to this server. The key is shown once.',
    ),
    warning: null,
    allowedStatuses: 'only-running',
    group: i18n('Devices'),
    visibility: 'enabled',
  },
  sdk.InputSpec.of({
    user: sdk.Value.text({
      name: i18n('User Name'),
      description: i18n('The user the new device will belong to.'),
      required: true,
      default: null,
    }),
    expiration: sdk.Value.select({
      name: i18n('Valid For'),
      description: i18n('How long the key can be used to log in.'),
      default: '1h',
      values: {
        '1h': i18n('1 hour'),
        '24h': i18n('24 hours'),
        '7d': i18n('7 days'),
        '30d': i18n('30 days'),
      },
    }),
    reusable: sdk.Value.toggle({
      name: i18n('Reusable'),
      description: i18n(
        'Allow the key to log in more than one device. Leave off unless you are enrolling many devices at once.',
      ),
      default: false,
    }),
    ephemeral: sdk.Value.toggle({
      name: i18n('Ephemeral'),
      description: i18n(
        'Devices logged in with this key are removed when they go offline.',
      ),
      default: false,
    }),
    tags: sdk.Value.text({
      name: i18n('Tags'),
      description: i18n(
        'Optional, comma-separated, e.g. tag:server. Tags must be defined in the access policy. A tagged device belongs to its tags, not to the user.',
      ),
      required: false,
      default: null,
    }),
  }),
  async () => null,
  async ({ effects, input }) => {
    const tags = (input.tags ?? '')
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean)
    for (const t of tags) {
      if (!TAG_RE.test(t))
        throw new Error(i18n('Invalid tag: ${tag}', { tag: t }))
    }
    const key = await withHeadscaleCli(effects, async (cli) => {
      // A key, and the devices that join with it, belong to a user or to tags,
      // never both: with tags, the user only has to exist.
      const id = await userIdByName(cli, input.user)
      if (!id) throw new Error(i18n('No user with that name.'))
      const owner = tags.length ? tags.join(',') : id
      const args = [
        'auth',
        'keys',
        'create',
        owner,
        '--expiry',
        input.expiration,
      ]
      if (input.reusable) args.push('--reusable')
      if (input.ephemeral) args.push('--ephemeral')
      const out = await cli.json<{ key?: string }>(...args)
      if (!out.key) throw new Error(i18n('Headscale returned no key.'))
      return out.key
    })
    return secretResult(
      i18n('Auth Key'),
      i18n(
        'Enter it on the new device as the auth key, with your server address as the login server. It is not stored and cannot be shown again.',
      ),
      key,
    )
  },
)

export const registerDevice = sdk.Action.withInput(
  'register-device',
  {
    name: i18n('Register Device'),
    description: i18n(
      'Finish logging in a device that used interactive login. Its login page shows an auth ID.',
    ),
    warning: null,
    allowedStatuses: 'only-running',
    group: i18n('Devices'),
    visibility: 'enabled',
  },
  sdk.InputSpec.of({
    authId: sdk.Value.text({
      name: i18n('Auth ID'),
      description: i18n('The auth ID shown on the device’s login page.'),
      required: true,
      default: null,
    }),
    user: sdk.Value.text({
      name: i18n('User Name'),
      description: null,
      required: true,
      default: null,
    }),
  }),
  async () => null,
  async ({ effects, input }) => {
    await withHeadscaleCli(effects, (cli) =>
      cli.run('auth', 'register', input.authId.trim(), input.user),
    )
    return null
  },
)

export const listNodes = sdk.Action.withoutInput(
  'list-nodes',
  {
    name: i18n('List Devices'),
    description: i18n(
      'Show every device, its ID, owner, addresses, status and routes.',
    ),
    warning: null,
    allowedStatuses: 'only-running',
    group: i18n('Devices'),
    visibility: 'enabled',
  },
  async ({ effects }) => {
    const nodes = await withHeadscaleCli(
      effects,
      async (cli) => (await cli.json<HsNode[] | null>('nodes', 'list')) ?? [],
    )
    return result(
      i18n('Devices'),
      nodes.length ? null : i18n('No devices yet.'),
      group(
        nodes.map((n) =>
          single(
            `#${n.id} ${n.name}`,
            [
              n.owner?.user?.loginName ?? n.owner?.tags?.join(', '),
              (n.addresses ?? []).join(', '),
              n.connectedToControl ? i18n('online') : i18n('offline'),
              n.advertisedRoutes?.length
                ? i18n('routes: ${routes}', {
                    routes: n.advertisedRoutes
                      .map((r) =>
                        n.enabledRoutes?.includes(r)
                          ? r
                          : i18n('${route} (pending)', { route: r }),
                      )
                      .join(', '),
                  })
                : '',
            ]
              .filter(Boolean)
              .join(' · '),
          ),
        ),
      ),
    )
  },
)

const nodeIdField = () =>
  sdk.Value.text({
    name: i18n('Device ID'),
    description: i18n('The number shown by List Devices.'),
    required: true,
    default: null,
    patterns: [{ regex: ID_RE, description: i18n('A number.') }],
  })

export const renameNode = sdk.Action.withInput(
  'rename-node',
  {
    name: i18n('Rename Device'),
    description: i18n(
      'Change a device’s name, which is also its MagicDNS name.',
    ),
    warning: null,
    allowedStatuses: 'only-running',
    group: i18n('Devices'),
    visibility: 'enabled',
  },
  sdk.InputSpec.of({
    id: nodeIdField(),
    name: sdk.Value.text({
      name: i18n('New Name'),
      description: null,
      required: true,
      default: null,
      patterns: [
        {
          regex: '^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$',
          description: i18n('Lower-case letters, digits and dashes.'),
        },
      ],
    }),
  }),
  async () => null,
  async ({ effects, input }) => {
    await withHeadscaleCli(effects, (cli) =>
      cli.run('nodes', 'set', input.id, '--name', input.name),
    )
    return null
  },
)

export const expireNode = sdk.Action.withInput(
  'expire-node',
  {
    name: i18n('Expire Device'),
    description: i18n(
      'Log a device out immediately, for example when it is lost or stolen. It must log in again to rejoin.',
    ),
    warning: null,
    allowedStatuses: 'only-running',
    group: i18n('Devices'),
    visibility: 'enabled',
  },
  sdk.InputSpec.of({ id: nodeIdField() }),
  async () => null,
  async ({ effects, input }) => {
    await withHeadscaleCli(effects, (cli) =>
      cli.run('nodes', 'expire', input.id),
    )
    return null
  },
)

export const deleteNode = sdk.Action.withInput(
  'delete-node',
  {
    name: i18n('Delete Device'),
    description: i18n('Remove a device from this server.'),
    warning: i18n(
      'The device is removed and must be logged in again from scratch to rejoin.',
    ),
    allowedStatuses: 'only-running',
    group: i18n('Devices'),
    visibility: 'enabled',
  },
  sdk.InputSpec.of({ id: nodeIdField() }),
  async () => null,
  async ({ effects, input }) => {
    await withHeadscaleCli(effects, (cli) =>
      cli.run('nodes', 'delete', input.id, '--force'),
    )
    return null
  },
)

export const approveRoutes = sdk.Action.withInput(
  'approve-routes',
  {
    name: i18n('Approve Routes'),
    description: i18n(
      'Approve subnet routes or an exit node that a device advertises. Nothing is approved automatically.',
    ),
    warning: i18n(
      'The list replaces the device’s approved routes. Leave it empty to remove all approvals.',
    ),
    allowedStatuses: 'only-running',
    group: i18n('Devices'),
    visibility: 'enabled',
  },
  sdk.InputSpec.of({
    id: nodeIdField(),
    routes: sdk.Value.text({
      name: i18n('Routes'),
      description: i18n(
        'Comma-separated CIDRs, e.g. 192.168.1.0/24. For an exit node: 0.0.0.0/0,::/0',
      ),
      required: false,
      default: null,
    }),
  }),
  async () => null,
  async ({ effects, input }) => {
    const routes = (input.routes ?? '')
      .split(',')
      .map((r) => r.trim())
      .filter(Boolean)
    for (const r of routes) {
      if (!/^[0-9a-fA-F:.]+\/\d{1,3}$/.test(r)) {
        throw new Error(i18n('Invalid route: ${route}', { route: r }))
      }
    }
    await withHeadscaleCli(effects, (cli) =>
      routes.length
        ? cli.run('nodes', 'routes', 'set', input.id, routes.join(','))
        : cli.run('nodes', 'routes', 'clear', input.id),
    )
    return null
  },
)
