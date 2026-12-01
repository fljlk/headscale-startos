// Run with: npm test  (node --experimental-strip-types --test)
// Repository-level checks for conventions that tsc and the build cannot see.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = (path: string): string =>
  readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

test('manifest license matches the LICENSE file (S11)', () => {
  const manifest = read('startos/manifest/index.ts')
  const match = manifest.match(/license:\s*'([^']+)'/)
  assert.ok(match, 'manifest has a license field')
  assert.equal(match[1], 'BSD-3-Clause')
  assert.match(read('LICENSE'), /^BSD 3-Clause License\n/)
})

// Start9's README guide: fixed headings, verbatim and in order.
const REQUIRED_HEADINGS = [
  'Table of Contents',
  'Image and Container Runtime',
  'Volume and Data Layout',
  'File Models',
  'Dependencies',
  'Network Access and Interfaces',
  'Installation and First-Run Flow',
  'Actions',
  'Tasks',
  'Health Checks',
  'Backups and Restore',
  'Limitations and Differences',
  'Quick Reference for AI Consumers',
]

test('README uses the required heading set, in order', () => {
  const headings = [...read('README.md').matchAll(/^## (.+)$/gm)].map(
    (m) => m[1],
  )
  assert.deepEqual(headings, REQUIRED_HEADINGS)
})

// Start9's README and instructions guides: no version numbers anywhere.
for (const file of ['README.md', 'instructions.md']) {
  test(`${file} contains no version numbers`, () => {
    const versions = read(file).match(/\bv?\d+\.\d+\.\d+\b/g) ?? []
    assert.deepEqual(versions, [])
  })
}
