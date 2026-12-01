import { FileHelper, z } from '@start9labs/start-sdk'
import { sdk } from '../sdk'

// StartOS-side package state (README: File Models). Every key has a .catch()
// default, so `merge(effects, {})` seeds and repairs it. Secrets other than the
// admin UI gate password (which StartOS itself must know) live in separate
// 0600 files, never here.
const shape = z.looseObject({
  primaryUrl: z.string().nullable().catch(null),
  certMode: z.enum(['startos', 'wildcard']).catch('startos'),
  acme: z
    .object({
      provider: z.string().nullable().catch(null),
      email: z.string().nullable().catch(null),
      ca: z.enum(['staging', 'production']).catch('staging'),
    })
    .catch({ provider: null, email: null, ca: 'staging' }),
  dns: z
    .object({
      baseDomain: z.string().catch('tailnet.internal'),
      overrideLocalDns: z.boolean().catch(false),
      nameservers: z.array(z.string()).catch([]),
    })
    .catch({
      baseDomain: 'tailnet.internal',
      overrideLocalDns: false,
      nameservers: [],
    }),
  nodeExpiry: z.string().catch('0'),
  ui: z
    .object({
      enabled: z.boolean().catch(true),
      password: z.string().nullable().catch(null),
    })
    .catch({ enabled: true, password: null }),
})

export const storeJson = FileHelper.json(
  { base: sdk.volumes.main, subpath: '/store.json' },
  shape,
)
