import { i18n } from '../i18n'
import { sdk } from '../sdk'
import { HsUser, userIdByName, withHeadscaleCli } from '../utils'
import { group, result, single } from './results'

const USERNAME_RE = /^[a-z0-9][a-z0-9._-]{0,62}$/

export const createUser = sdk.Action.withInput(
  'create-user',
  {
    name: i18n('Create User'),
    description: i18n(
      'Add a Headscale user. Devices log in as a user, and by default can reach only that user’s own devices.',
    ),
    warning: null,
    allowedStatuses: 'only-running',
    group: i18n('Users'),
    visibility: 'enabled',
  },
  sdk.InputSpec.of({
    name: sdk.Value.text({
      name: i18n('User Name'),
      description: i18n(
        'Lower-case letters, digits, dots, dashes and underscores.',
      ),
      required: true,
      default: null,
      patterns: [
        {
          regex: USERNAME_RE.source,
          description: i18n(
            'Lower-case letters, digits, dots, dashes and underscores.',
          ),
        },
      ],
    }),
    displayName: sdk.Value.text({
      name: i18n('Display Name'),
      description: null,
      required: false,
      default: null,
    }),
  }),
  async () => null,
  async ({ effects, input }) => {
    const args = ['users', 'create', input.name]
    if (input.displayName) args.push('--display-name', input.displayName)
    await withHeadscaleCli(effects, (cli) => cli.run(...args))
    return result(
      i18n('User Created'),
      i18n('Create an auth key for this user to add a device.'),
      null,
    )
  },
)

export const deleteUser = sdk.Action.withInput(
  'delete-user',
  {
    name: i18n('Delete User'),
    description: i18n('Remove a Headscale user.'),
    warning: i18n(
      'Headscale refuses to delete a user that still has devices. Delete its devices first (List Devices, then Delete Device).',
    ),
    allowedStatuses: 'only-running',
    group: i18n('Users'),
    visibility: 'enabled',
  },
  sdk.InputSpec.of({
    name: sdk.Value.text({
      name: i18n('User Name'),
      description: null,
      required: true,
      default: null,
    }),
  }),
  async () => null,
  async ({ effects, input }) => {
    await withHeadscaleCli(effects, async (cli) => {
      const id = await userIdByName(cli, input.name)
      if (!id) throw new Error(i18n('No user with that name.'))
      await cli.run('users', 'destroy', '--identifier', id, '--force')
    })
    return null
  },
)

export const listUsers = sdk.Action.withoutInput(
  'list-users',
  {
    name: i18n('List Users'),
    description: i18n('Show the Headscale users.'),
    warning: null,
    allowedStatuses: 'only-running',
    group: i18n('Users'),
    visibility: 'enabled',
  },
  async ({ effects }) => {
    const users = await withHeadscaleCli(
      effects,
      async (cli) => (await cli.json<HsUser[] | null>('users', 'list')) ?? [],
    )
    return result(
      i18n('Users'),
      users.length ? null : i18n('No users yet. Run Create User.'),
      group(
        users.map((u) =>
          single(`#${u.id} ${u.name}`, u.display_name || u.name, {
            copyable: true,
          }),
        ),
      ),
    )
  },
)
