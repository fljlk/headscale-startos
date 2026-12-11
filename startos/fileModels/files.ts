import { FileHelper, z } from '@start9labs/start-sdk'
import { sdk } from '../sdk'

// Files the package writes on the `main` volume besides store.json. Paths are
// relative to the volume root; inside containers the volume is mounted at
// /data (see startos/lib/config.ts PATHS).

/** Headscale config, fully regenerated on every start (ADR 0004). */
export const headscaleConfig = FileHelper.yaml(
  { base: sdk.volumes.main, subpath: '/config/config.yaml' },
  z.looseObject({}),
)

/** Headplane config, fully regenerated on every start (ADR 0011). */
export const headplaneConfig = FileHelper.yaml(
  { base: sdk.volumes.main, subpath: '/headplane/config.yaml' },
  z.looseObject({}),
)

/** Access policy (HuJSON), seeded once, then owned by the user. */
export const policyFile = FileHelper.string({
  base: sdk.volumes.main,
  subpath: '/config/policy.hujson',
})

/** Candidate policy written by the action before it is validated. */
export const policyCandidate = FileHelper.string({
  base: sdk.volumes.main,
  subpath: '/config/policy.candidate.hujson',
})

/** DNS-provider credentials for lego (wildcard mode). Mode 0600 is enforced at start. */
export const providerEnv = FileHelper.string({
  base: sdk.volumes.main,
  subpath: '/acme/provider.env',
})

/**
 * One setting of the node-certificate DNS provider, read by Headscale as
 * `file:` (ADR 0013). Mode 0600 is enforced at start.
 */
export const dnsChallengeSetting = (name: string) =>
  FileHelper.string({
    base: sdk.volumes.main,
    subpath: `/dnschallenge/${name}`,
  })

/** Headplane session-encryption secret. Mode 0600 is enforced at start. */
export const cookieSecret = FileHelper.string({
  base: sdk.volumes.main,
  subpath: '/headplane/cookie_secret',
})

/** The wildcard certificate (bundle) lego maintains; read for expiry. */
export const wildcardCert = FileHelper.string({
  base: sdk.volumes.main,
  subpath: '/acme/lego/certificates/wildcard.crt',
})

/**
 * lego's certificate metadata, written after the .crt and .key (lego v5.6.0
 * write order: crt, issuer.crt, key, json). Watched to restart Headscale on
 * renewal without catching a new certificate paired with the old key.
 */
export const wildcardCertMeta = FileHelper.string({
  base: sdk.volumes.main,
  subpath: '/acme/lego/certificates/wildcard.json',
})
