// Lint config for `npm run lint`. It extends the SDK's shared config, which
// `make` already runs through the SDK's lint runner, and adds type-aware rules
// for unawaited or misused promises, a common source of silent bugs in
// actions and init code.
import tseslint from 'typescript-eslint'
import sdkBase from './node_modules/@start9labs/start-sdk/eslint.config.base.mjs'

export default tseslint.config(...sdkBase, {
  files: ['startos/**/*.ts'],
  rules: {
    '@typescript-eslint/no-floating-promises': 'error',
    '@typescript-eslint/no-misused-promises': 'error',
    '@typescript-eslint/await-thenable': 'error',
  },
})
