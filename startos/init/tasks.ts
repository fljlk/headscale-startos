import { certificateMode } from '../actions/certificate'
import { providerEnv } from '../fileModels/files'
import { storeJson } from '../fileModels/store.json'
import { i18n } from '../i18n'
import { primaryUrl } from '../primaryUrl'
import { sdk } from '../sdk'

/** Critical: no public HTTPS address chosen yet (ADR 0003). */
export const primaryUrlTask = primaryUrl.setupTask('critical', {
  reason: i18n(
    'Choose the public HTTPS address your Tailscale devices will log in to.',
  ),
})

/** Critical in wildcard mode while the DNS provider or its credentials are missing. */
export const certificateTask = sdk.setupOnInit(async (effects) => {
  const store = await storeJson.read().const(effects)
  const hasEnv = !!(await providerEnv.read().const(effects))
  if (store?.certMode === 'wildcard' && (!store.acme.provider || !hasEnv)) {
    await sdk.action.createOwnTask(effects, certificateMode, 'critical', {
      reason: i18n('Finish the wildcard certificate settings.'),
    })
  } else {
    await sdk.action.clearTask(effects, 'headscale:certificate-mode')
  }
})
