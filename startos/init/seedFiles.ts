import { utils } from '@start9labs/start-sdk'
import { newUiPassword } from '../actions/adminUi'
import { cookieSecret, policyFile } from '../fileModels/files'
import { moveLegacyStore, storeJson } from '../fileModels/store.json'
import { DEFAULT_POLICY } from '../lib/policy'
import { sdk } from '../sdk'

// Seed and repair package state on every init. Nothing here overwrites a value
// the user owns: the policy and secrets are only created when missing.
export const seedFiles = sdk.setupOnInit(async (effects) => {
  await moveLegacyStore()
  await storeJson.merge(effects, {})

  // S1: a non-allow-all policy from the start (ADR 0004).
  if (!(await policyFile.read().once())) {
    await policyFile.write(effects, DEFAULT_POLICY)
  }

  // Admin UI gate password (ADR 0011). StartOS enforces it at the proxy.
  const ui = await storeJson.read((s) => s.ui).once()
  if (!ui?.password) {
    await storeJson.merge(effects, { ui: { password: newUiPassword() } })
  }

  // Headplane needs exactly 32 characters for its session cookie secret.
  if ((await cookieSecret.read().once())?.length !== 32) {
    await cookieSecret.write(
      effects,
      utils.getDefaultString({ charset: 'a-z,A-Z,0-9', len: 32 }),
    )
  }
})
