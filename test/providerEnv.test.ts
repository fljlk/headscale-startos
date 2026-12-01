import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  isProviderCode,
  parseProviderEnv,
  renderProviderEnv,
} from '../startos/lib/providerEnv.ts'

test('parses KEY=VALUE lines, ignoring blanks and comments', () => {
  const r = parseProviderEnv(
    '# token for the challenge zone\nDESEC_TOKEN=abc$def=ghi\r\n\nDESEC_TTL = 3600\n',
  )
  assert.deepEqual(r, {
    ok: true,
    entries: [
      ['DESEC_TOKEN', 'abc$def=ghi'],
      ['DESEC_TTL', '3600'],
    ],
  })
})

test('rejects malformed input with the offending line', () => {
  assert.deepEqual(parseProviderEnv('NOEQUALS'), {
    ok: false,
    line: 1,
    reason: 'syntax',
  })
  assert.deepEqual(parseProviderEnv('lower=1'), {
    ok: false,
    line: 1,
    reason: 'key',
  })
  assert.deepEqual(parseProviderEnv('A_B=1\nA_B=2'), {
    ok: false,
    line: 2,
    reason: 'duplicate',
  })
  assert.deepEqual(parseProviderEnv('A_B='), {
    ok: false,
    line: 1,
    reason: 'empty',
  })
  assert.deepEqual(parseProviderEnv('\n# only a comment\n'), {
    ok: false,
    line: 0,
    reason: 'empty',
  })
})

test('renders single-quoted values that survive $, spaces, # and quotes', () => {
  assert.equal(
    renderProviderEnv([
      ['A_TOKEN', "x$y z#'q"],
      ['B_URL', 'https://example.com/a?b=c'],
    ]),
    "A_TOKEN='x$y z#\\'q'\nB_URL='https://example.com/a?b=c'\n",
  )
})

test('provider codes', () => {
  for (const c of ['cloudflare', 'desec', 'acme-dns', 'route53']) {
    assert.ok(isProviderCode(c), c)
  }
  for (const c of ['', 'Cloudflare', 'a b', '../x', 'x;rm']) {
    assert.ok(!isProviderCode(c), c)
  }
})
