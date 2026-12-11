import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  baseDomainClashes,
  canonicalServerUrl,
  isDomain,
  isDuration,
  isPublicBaseDomain,
  zoneContains,
  validateBaseDomain,
  validateServerUrl,
  wildcardZoneOf,
} from '../startos/lib/validate.ts'

const ok = { baseDomain: 'tailnet.internal', wildcardZone: null }

test('accepts a public https domain on 443', () => {
  assert.equal(validateServerUrl('https://hs.example.com', ok), null)
  assert.equal(validateServerUrl('https://hs.example.com:443/', ok), null)
  assert.equal(validateServerUrl('https://HS.Example.com', ok), null)
})

test('rejects anything but a public https domain on 443 (S5)', () => {
  const cases: [string, string][] = [
    ['not a url', 'not-a-url'],
    ['http://hs.example.com', 'not-https'],
    ['https://hs.example.com:8443', 'not-port-443'],
    ['https://hs.example.com/headscale', 'has-path'],
    ['https://203.0.113.7', 'host-is-ip'],
    ['https://[2001:db8::1]', 'host-is-ip'],
    ['https://server.local', 'host-not-public'],
    ['https://abcdefghijklmnop.onion', 'host-not-public'],
    ['https://hs.internal', 'host-not-public'],
    ['https://localhost', 'host-not-public'],
  ]
  for (const [url, problem] of cases) {
    assert.equal(validateServerUrl(url, ok), problem, url)
  }
})

test('rejects a server_url host equal to or under the MagicDNS base domain', () => {
  const opts = { baseDomain: 'example.com', wildcardZone: null }
  assert.equal(
    validateServerUrl('https://example.com', opts),
    'base-domain-clash',
  )
  assert.equal(
    validateServerUrl('https://hs.example.com', opts),
    'base-domain-clash',
  )
  // A sibling name that merely shares a suffix string is fine.
  assert.equal(validateServerUrl('https://hs.notexample.com', opts), null)
})

test('wildcard mode: host must be exactly one label under the zone', () => {
  const opts = { baseDomain: 'tailnet.internal', wildcardZone: 'example.com' }
  assert.equal(validateServerUrl('https://hs.example.com', opts), null)
  assert.equal(
    validateServerUrl('https://a.hs.example.com', opts),
    'outside-wildcard-zone',
  )
  assert.equal(
    validateServerUrl('https://hs.example.org', opts),
    'outside-wildcard-zone',
  )
})

test('wildcardZoneOf drops the first label', () => {
  assert.equal(wildcardZoneOf('hs.example.com'), 'example.com')
  assert.equal(wildcardZoneOf('a.b.example.co.uk'), 'b.example.co.uk')
  assert.equal(wildcardZoneOf('example.com'), null)
  assert.equal(wildcardZoneOf('localhost'), null)
})

test('canonicalServerUrl keeps scheme and host only', () => {
  assert.equal(
    canonicalServerUrl('https://HS.example.com:443/'),
    'https://hs.example.com',
  )
})

test('domain and base-domain checks', () => {
  assert.ok(isDomain('tailnet.internal'))
  assert.ok(!isDomain('Tailnet.internal'))
  assert.ok(!isDomain('-bad.example.com'))
  assert.ok(!isDomain('example.com.'))
  assert.ok(validateBaseDomain('Tailnet.Internal'))
  assert.ok(!validateBaseDomain('not a domain'))
})

test('durations', () => {
  for (const d of ['30m', '1h', '24h', '90d']) assert.ok(isDuration(d), d)
  for (const d of ['0', '', '1', '1w', '01h', '-1h', '1.5h']) {
    assert.ok(!isDuration(d), d)
  }
  assert.ok(isDuration('0', true))
})

test('baseDomainClashes guards the DNS settings action', () => {
  assert.ok(baseDomainClashes('https://hs.example.com', 'example.com'))
  assert.ok(baseDomainClashes('https://hs.example.com', 'hs.example.com'))
  assert.ok(!baseDomainClashes('https://hs.example.com', 'tailnet.internal'))
  assert.ok(!baseDomainClashes('https://hs.notexample.com', 'example.com'))
  assert.ok(!baseDomainClashes('not a url', 'example.com'))
})

test('isPublicBaseDomain: node certificates need a public, lowercase domain', () => {
  assert.ok(isPublicBaseDomain('ts.example.com'))
  assert.ok(!isPublicBaseDomain('tailnet.internal'))
  assert.ok(!isPublicBaseDomain('home.lan'))
  assert.ok(!isPublicBaseDomain('box.local'))
  assert.ok(!isPublicBaseDomain('Ts.Example.com'))
  assert.ok(!isPublicBaseDomain('example'))
})

test('zoneContains: the zone is the base domain or a parent of it', () => {
  assert.ok(zoneContains('example.com', 'ts.example.com'))
  assert.ok(zoneContains('ts.example.com', 'ts.example.com'))
  assert.ok(!zoneContains('other.com', 'ts.example.com'))
  assert.ok(!zoneContains('ample.com', 'ts.example.com'))
  assert.ok(!zoneContains('a.ts.example.com', 'ts.example.com'))
})
