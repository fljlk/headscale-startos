import { T } from '@start9labs/start-sdk'
import { sdk } from './sdk'
import { CONTROL_PORT, PATHS, UI_PORT } from './lib/config'

export { CONTROL_PORT, PATHS, UI_PORT }

// Host ids (the `sdk.MultiHost.of` groups) and interface ids.
export const controlHostId = 'control'
export const controlInterfaceId = 'control'
export const adminHostId = 'admin'
export const adminInterfaceId = 'admin-ui'

/** distroless `nonroot`; Headscale, lego and Headplane run as this user (S8). */
export const RUN_UID = '65532'

/** User name of the StartOS password gate in front of the admin UI. */
export const UI_GATE_USER = 'admin'

export const mainVolumeMount = () =>
  sdk.Mounts.of().mountVolume({
    volumeId: 'main',
    subpath: null,
    mountpoint: PATHS.data,
    readonly: false,
  })

const HEADSCALE_BIN = '/ko-app/headscale'

/** `headscale -c <config> <args>`, as an exec command. */
export const headscale = (...args: string[]): [string, ...string[]] => [
  HEADSCALE_BIN,
  '-c',
  PATHS.config,
  ...args,
]

/**
 * Run `fn` against the running Headscale, from a temporary subcontainer that
 * mounts the volume holding its unix socket (Tailscale package pattern).
 * Commands run as root, which can always connect to the 0770 socket.
 */
export const withHeadscaleCli = <R>(
  effects: T.Effects,
  fn: (cli: HeadscaleCli) => Promise<R>,
) =>
  sdk.SubContainer.withTemp(
    effects,
    { imageId: 'headscale' },
    mainVolumeMount(),
    'headscale-cli',
    async (sub) => {
      const exec = async (command: [string, ...string[]]) => {
        const res = await sub.execFail(command, { timeout: 30_000 })
        return String(res.stdout)
      }
      const run = (...args: string[]) => exec(headscale(...args))
      return fn({
        run,
        // `check policy` refuses --config: it reads only the file it is given.
        runWithoutConfig: (...args: string[]) => exec([HEADSCALE_BIN, ...args]),
        json: async <J>(...args: string[]) =>
          JSON.parse(await run(...args, '-o', 'json')) as J,
      })
    },
  )

export type HeadscaleCli = {
  /** Run a headscale subcommand; rejects on a non-zero exit. */
  run: (...args: string[]) => Promise<string>
  /** Run a headscale subcommand that takes no --config. */
  runWithoutConfig: (...args: string[]) => Promise<string>
  /** Run a headscale subcommand with `-o json` and parse the output. */
  json: <J>(...args: string[]) => Promise<J>
}

// The parts of Headscale's CLI JSON output the actions read: the objects of
// API v0 (/api/headscale/v0), camelCase keys, every id a string.
export type HsUser = {
  id: string
  name: string
  displayName?: string
}
export type HsNode = {
  id: string
  name: string
  /** A user or tags, never both. */
  owner?: { user?: { loginName: string } | null; tags?: string[] | null } | null
  addresses?: string[]
  connectedToControl?: boolean
  advertisedRoutes?: string[]
  enabledRoutes?: string[]
}

/**
 * A user's id by name. The CLI also takes names, but an id cannot be mistaken
 * for another user whose name is a number.
 */
export async function userIdByName(
  cli: HeadscaleCli,
  name: string,
): Promise<string | null> {
  const users = (await cli.json<HsUser[] | null>('users', 'list')) ?? []
  const u = users.find((x) => x.name === name)
  return u ? String(u.id) : null
}
