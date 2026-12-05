// Headplane config + cookie secret with the package's own code.
// Usage: node --experimental-strip-types gen_hp.ts <dataDir> <serverUrl> <startos|wildcard>
import { mkdirSync, writeFileSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { createRequire } from 'node:module'
import { buildHeadplaneConfig } from '../../startos/lib/config.ts'

const require = createRequire(
  new URL('../../package.json', import.meta.url),
)
const YAML = require('yaml')
const [, , out, serverUrl, mode] = process.argv
mkdirSync(`${out}/headplane/data`, { recursive: true })
writeFileSync(
  `${out}/headplane/config.yaml`,
  YAML.stringify(
    buildHeadplaneConfig({
      serverUrl,
      certMode: mode as 'startos' | 'wildcard',
    }),
  ),
)
writeFileSync(
  `${out}/headplane/cookie_secret`,
  randomBytes(24).toString('base64url').slice(0, 32),
)
console.log('headplane config written')
