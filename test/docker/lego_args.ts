// Print the package's lego arguments (JSON) and render provider.env, for the Docker test.
import { writeFileSync } from 'node:fs'
import { legoRunArgs } from '../../startos/lib/lego.ts'
import { renderProviderEnv } from '../../startos/lib/providerEnv.ts'
import { PATHS } from '../../startos/lib/config.ts'

const [, , envOut, secret] = process.argv
writeFileSync(
  envOut,
  renderProviderEnv([
    ['EXEC_PATH', '/data/acme/hook.sh'],
    ['EXEC_PROPAGATION_TIMEOUT', '60'],
    ['EXEC_POLLING_INTERVAL', '2'],
    ['TEST_SECRET', secret],
  ]),
)
const args = legoRunArgs(
  { provider: 'exec', email: null, ca: 'staging' },
  'example.test',
  { randomSleep: false, server: 'https://pebble:14000/dir' },
  PATHS,
)
process.stdout.write(JSON.stringify(args))
