import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  CHALLENGE_PROVIDERS,
  checkSettings,
  isChallengeProvider,
} from '../startos/lib/dnsChallenge.ts'

test('providers: only the ones that take plain values', () => {
  assert.ok(isChallengeProvider('cloudflare'))
  assert.ok(isChallengeProvider('desec'))
  assert.ok(!isChallengeProvider('acmedns'))
  assert.ok(!isChallengeProvider('googleclouddns'))
  assert.ok(!isChallengeProvider('toString'))
  assert.deepEqual(CHALLENGE_PROVIDERS.porkbun, ['api_key', 'api_secret_key'])
})

test('settings: names lowercased, values kept verbatim', () => {
  assert.deepEqual(checkSettings('cloudflare', [[' API_Token ', 'a b$#\\']]), {
    ok: true,
    entries: [['api_token', 'a b$#\\']],
  })
})

test('settings: refused', () => {
  assert.deepEqual(checkSettings('hetzner', [['api_key', 'x']]), {
    ok: false,
    reason: 'unknown-setting',
    key: 'api_key',
  })
  assert.deepEqual(
    checkSettings('porkbun', [
      ['api_key', 'x'],
      ['API_KEY', 'y'],
    ]),
    { ok: false, reason: 'duplicate', key: 'api_key' },
  )
  for (const v of ['', 'a\nb', 'a\rb', 'a\0b']) {
    assert.equal(checkSettings('gigahost', [['api_key', v]]).ok, false, v)
  }
})
