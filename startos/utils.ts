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

/** `headscale -c <config> <args>`, as an exec command. */
export const headscale = (...args: string[]): [string, ...string[]] => [
  '/ko-app/headscale',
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
      const run = async (...args: string[]) => {
        const res = await sub.execFail(headscale(...args), {
          timeout: 30_000,
        })
        return String(res.stdout)
      }
      return fn({
        run,
        json: async <J>(...args: string[]) =>
          JSON.parse(await run(...args, '-o', 'json')) as J,
      })
    },
  )

export type HeadscaleCli = {
  /** Run a headscale subcommand; rejects on a non-zero exit. */
  run: (...args: string[]) => Promise<string>
  /** Run a headscale subcommand with `-o json` and parse the output. */
  json: <J>(...args: string[]) => Promise<J>
}

// The parts of Headscale's CLI JSON output the actions read (proto/headscale/v1).
export type HsUser = {
  id: string | number
  name: string
  display_name?: string
}
export type HsNode = {
  id: string | number
  name: string
  given_name?: string
  user?: HsUser
  ip_addresses?: string[]
  online?: boolean
  available_routes?: string[]
  approved_routes?: string[]
  tags?: string[]
}

/** A user's numeric id by name; the CLI's preauthkey and destroy flags need ids. */
export async function userIdByName(
  cli: HeadscaleCli,
  name: string,
): Promise<string | null> {
  const users = (await cli.json<HsUser[] | null>('users', 'list')) ?? []
  const u = users.find((x) => x.name === name)
  return u ? String(u.id) : null
}
