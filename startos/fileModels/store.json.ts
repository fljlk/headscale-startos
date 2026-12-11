import { FileHelper, z } from '@start9labs/start-sdk'
import { access, copyFile, rm } from 'node:fs/promises'
import { sdk } from '../sdk'

// StartOS-side package state (README: File Models). Every key has a .catch()
// default, so `merge(effects, {})` seeds and repairs it. It lives on the
// `startos` volume, which no container mounts. Secrets other than the admin UI
// gate password (which StartOS itself must know) live in separate 0600 files.
const acme = z.looseObject({
  provider: z.string().nullable().catch(null),
  email: z.string().nullable().catch(null),
  ca: z.enum(['staging', 'production']).catch('staging'),
})
const dns = z.looseObject({
  baseDomain: z.string().catch('tailnet.internal'),
  overrideLocalDns: z.boolean().catch(false),
  nameservers: z.array(z.string()).catch([]),
})
// Node certificates (ADR 0013). Only setting names live here; their values are
// files under PATHS.dnsChallenge.
const nodeCerts = z.looseObject({
  enabled: z.boolean().catch(false),
  provider: z.string().nullable().catch(null),
  settings: z.array(z.string()).catch([]),
  zone: z.string().nullable().catch(null),
  /** Bumped on every save, so Headscale rereads rotated credentials. */
  rev: z.number().catch(0),
})
const ui = z.looseObject({
  enabled: z.boolean().catch(true),
  password: z.string().nullable().catch(null),
})

const shape = z.looseObject({
  primaryUrl: z.string().nullable().catch(null),
  certMode: z.enum(['startos', 'wildcard']).catch('startos'),
  acme: acme.catch(() => acme.parse({})),
  dns: dns.catch(() => dns.parse({})),
  nodeExpiry: z.string().catch('0'),
  nodeCerts: nodeCerts.catch(() => nodeCerts.parse({})),
  ui: ui.catch(() => ui.parse({})),
})

export const storeJson = FileHelper.json(
  { base: sdk.volumes.startos, subpath: '/store.json' },
  shape,
)

/**
 * Early builds kept store.json on the `main` volume, which containers mount.
 * Move it to the `startos` volume once; this also covers restoring an old backup.
 */
export async function moveLegacyStore(): Promise<void> {
  const legacy = sdk.volumes.main.subpath('/store.json')
  const current = sdk.volumes.startos.subpath('/store.json')
  const exists = (p: string) =>
    access(p).then(
      () => true,
      () => false,
    )
  if (!(await exists(legacy))) return
  if (!(await exists(current))) await copyFile(legacy, current)
  await rm(legacy, { force: true })
}
