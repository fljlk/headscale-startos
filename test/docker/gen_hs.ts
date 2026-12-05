// Generate config.yaml + policy with the package's own code, for the Docker tests.
// Usage: node --experimental-strip-types gen_hs.ts <dataDir> <serverUrl> <startos|wildcard>
import { mkdirSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { buildHeadscaleConfig } from '../../startos/lib/config.ts'
import { DEFAULT_POLICY } from '../../startos/lib/policy.ts'
import {
  canonicalServerUrl,
  validateServerUrl,
  wildcardZoneOf,
} from '../../startos/lib/validate.ts'

const require = createRequire(
  new URL('../../package.json', import.meta.url),
)
const YAML = require('yaml')
const [, , out, url, mode] = process.argv
const certMode = mode as 'startos' | 'wildcard'
// The package forbids .internal/.local hosts; the test domain is .test, a
// reserved TLD that passes the public-domain rule like a real one would.
const problem = validateServerUrl(url, {
  baseDomain: 'tailnet.internal',
  wildcardZone:
    certMode === 'wildcard' ? wildcardZoneOf(new URL(url).hostname) : null,
})
if (problem) throw new Error(`package validation rejects ${url}: ${problem}`)
mkdirSync(`${out}/config`, { recursive: true })
writeFileSync(
  `${out}/config/config.yaml`,
  YAML.stringify(
    buildHeadscaleConfig({
      serverUrl: canonicalServerUrl(url),
      certMode,
      baseDomain: 'tailnet.internal',
      overrideLocalDns: false,
      nameservers: [],
      nodeExpiry: '0',
    }),
  ),
)
writeFileSync(`${out}/config/policy.hujson`, DEFAULT_POLICY)
console.log(`config for ${url} (${certMode})`)
