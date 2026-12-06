import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  ACME_DIRECTORIES,
  isEmail,
  legoRunArgs,
  renewLoop,
} from '../startos/lib/lego.ts'

const acme = { provider: 'desec', email: null, ca: 'staging' as const }
const paths = {
  providerEnv: '/data/acme/provider.env',
  legoPath: '/data/acme/lego',
}

test('lego run targets *.zone with the staging CA by default', () => {
  const a = legoRunArgs(acme, 'example.com', { randomSleep: false }, paths)
  assert.equal(a[0], '/lego')
  assert.equal(a[1], 'run')
  assert.equal(a[a.indexOf('--server') + 1], ACME_DIRECTORIES.staging)
  assert.equal(a[a.indexOf('--domains') + 1], '*.example.com')
  assert.equal(a[a.indexOf('--cert.name') + 1], 'wildcard')
  assert.equal(a[a.indexOf('--dns') + 1], 'desec')
  assert.equal(a[a.indexOf('--env-file') + 1], paths.providerEnv)
  assert.equal(a[a.indexOf('--path') + 1], paths.legoPath)
  assert.ok(a.includes('--no-random-sleep'))
  // lego's propagation checks can't work on StartOS: fixed wait instead (F16).
  assert.equal(a[a.indexOf('--dns.propagation.wait') + 1], '180s')
  // lego rejects the wait together with either check switch.
  assert.ok(!a.includes('--dns.propagation.disable-ans'))
  assert.ok(!a.includes('--dns.propagation.disable-rns'))
  assert.ok(a.includes('--account-id'))
  assert.ok(!a.includes('--email'))
})

test('production CA, email, random sleep and server override', () => {
  const a = legoRunArgs(
    { ...acme, ca: 'production', email: 'ops@example.com' },
    'example.com',
    { randomSleep: true },
    paths,
  )
  assert.equal(a[a.indexOf('--server') + 1], ACME_DIRECTORIES.production)
  assert.equal(a[a.indexOf('--email') + 1], 'ops@example.com')
  assert.ok(!a.includes('--no-random-sleep'))
  const b = legoRunArgs(
    acme,
    'example.com',
    { randomSleep: false, server: 'https://pebble:14000/dir' },
    paths,
  )
  assert.equal(b[b.indexOf('--server') + 1], 'https://pebble:14000/dir')
})

test('renewal loop never splices arguments into the shell string', () => {
  const evil = "x'; touch /tmp/pwned; echo '"
  const cmd = renewLoop(
    legoRunArgs(
      { ...acme, email: evil },
      'example.com',
      { randomSleep: true },
      paths,
    ),
  )
  assert.equal(cmd[0], 'sh')
  assert.equal(cmd[1], '-c')
  assert.ok(!cmd[2].includes(evil), 'script must not contain argument text')
  assert.match(cmd[2], /"\$@"/)
  assert.ok(cmd.slice(4).includes(evil), 'argument passed positionally')
})

test('email check', () => {
  assert.ok(isEmail('ops@example.com'))
  assert.ok(isEmail('a.b+c@sub.example.co.uk'))
  for (const e of [
    '',
    'no-at',
    "x'@e.com",
    'a@b',
    'a b@example.com',
    'a@ex ample.com',
  ]) {
    assert.ok(!isEmail(e), e)
  }
})
