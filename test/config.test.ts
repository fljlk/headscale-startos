import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  buildHeadplaneConfig,
  buildHeadscaleConfig,
  PATHS,
  type Settings,
} from '../startos/lib/config.ts'
import { DEFAULT_POLICY } from '../startos/lib/policy.ts'

const base: Settings = {
  serverUrl: 'https://hs.example.com',
  certMode: 'startos',
  baseDomain: 'tailnet.internal',
  overrideLocalDns: false,
  nameservers: ['9.9.9.9'],
  nodeExpiry: '0',
}

test('security-relevant keys are fixed (S2, S3, S4, S9)', () => {
  const c = buildHeadscaleConfig(base) as Record<string, any>
  assert.equal(c.metrics_listen_addr, '')
  assert.equal(c.grpc_listen_addr, '127.0.0.1:50443')
  assert.equal(c.grpc_allow_insecure, false)
  assert.equal(c.disable_check_updates, true)
  assert.equal(c.derp.server.enabled, false)
  assert.equal(c.logtail.enabled, false)
  assert.equal(c.tls_letsencrypt_hostname, '')
  assert.equal(c.listen_addr, '[::]:8080')
  assert.equal(c.unix_socket, PATHS.socket)
  assert.deepEqual(c.policy, { mode: 'file', path: PATHS.policy })
})

test('StartOS-certificate mode: Headscale serves plain HTTP behind StartOS', () => {
  const c = buildHeadscaleConfig(base) as Record<string, any>
  assert.equal(c.server_url, 'https://hs.example.com')
  assert.equal(c.tls_cert_path, '')
  assert.equal(c.tls_key_path, '')
})

test('wildcard mode: Headscale serves the lego certificate', () => {
  const c = buildHeadscaleConfig({ ...base, certMode: 'wildcard' }) as Record<
    string,
    any
  >
  assert.equal(c.tls_cert_path, PATHS.certFile)
  assert.equal(c.tls_key_path, PATHS.keyFile)
})

test('DNS: no forced resolvers unless override is on (S13)', () => {
  const off = buildHeadscaleConfig(base) as Record<string, any>
  assert.equal(off.dns.override_local_dns, false)
  assert.deepEqual(off.dns.nameservers.global, [])
  const on = buildHeadscaleConfig({
    ...base,
    overrideLocalDns: true,
  }) as Record<string, any>
  assert.equal(on.dns.override_local_dns, true)
  assert.deepEqual(on.dns.nameservers.global, ['9.9.9.9'])
})

test('node expiry passes through (S14)', () => {
  const c = buildHeadscaleConfig({ ...base, nodeExpiry: '180d' }) as Record<
    string,
    any
  >
  assert.equal(c.node.expiry, '180d')
})

test('no key removed or renamed by Headscale 0.29 is written', () => {
  const c = buildHeadscaleConfig(base) as Record<string, any>
  assert.ok(!('randomize_client_port' in c))
  assert.ok(!('ephemeral_node_inactivity_timeout' in c))
  assert.ok(!('oidc' in c))
})

test('Headplane talks to Headscale on loopback, or via the public URL in wildcard mode', () => {
  const a = buildHeadplaneConfig(base) as Record<string, any>
  assert.equal(a.headscale.url, 'http://127.0.0.1:8080')
  const b = buildHeadplaneConfig({ ...base, certMode: 'wildcard' }) as Record<
    string,
    any
  >
  assert.equal(b.headscale.url, 'https://hs.example.com')
  // Absent = no integrations; a disabled kubernetes block without pod_name
  // makes Headplane 0.8.2 refuse to start.
  assert.ok(!('integration' in a))
  assert.equal(a.server.cookie_secure, true)
})

test('seeded policy is not allow-all (S1)', () => {
  assert.match(DEFAULT_POLICY, /"dst": \["autogroup:self"\]/)
  assert.doesNotMatch(DEFAULT_POLICY, /"dst": \["\*"\]/)
})
