// Pure parsing of DNS-provider credentials entered as KEY=VALUE lines
// (no SDK imports), unit-tested in test/providerEnv.test.ts.

export type ProviderEnvResult =
  | { ok: true; entries: [string, string][] }
  | {
      ok: false
      line: number
      reason: 'syntax' | 'key' | 'duplicate' | 'empty'
    }

const KEY_RE = /^[A-Z][A-Z0-9_]{1,63}$/

/**
 * Parse `KEY=VALUE` lines. Blank lines and `#` comments are ignored. Keys must
 * be upper-case environment-variable names; values are taken verbatim after
 * the first `=` (no quoting, no interpolation), so secrets are never mangled.
 */
export function parseProviderEnv(text: string): ProviderEnvResult {
  const entries: [string, string][] = []
  const seen = new Set<string>()
  const lines = text.replace(/\r\n?/g, '\n').split('\n')
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i]
    const line = raw.trim()
    if (line === '' || line.startsWith('#')) continue
    const eq = line.indexOf('=')
    if (eq <= 0) return { ok: false, line: i + 1, reason: 'syntax' }
    const key = line.slice(0, eq).trim()
    const value = line.slice(eq + 1).trim()
    if (!KEY_RE.test(key)) return { ok: false, line: i + 1, reason: 'key' }
    if (seen.has(key)) return { ok: false, line: i + 1, reason: 'duplicate' }
    if (value === '') return { ok: false, line: i + 1, reason: 'empty' }
    // lego reads single-quoted values literally, with no escapes, so a value
    // containing a single quote cannot be represented. Rejected, not mangled.
    if (/[\n\0']/.test(value))
      return { ok: false, line: i + 1, reason: 'syntax' }
    seen.add(key)
    entries.push([key, value])
  }
  if (entries.length === 0) return { ok: false, line: 0, reason: 'empty' }
  return { ok: true, entries }
}

/**
 * Render entries as a dotenv file for `lego --env-file`. Values are wrapped in
 * single quotes verbatim: lego's parser takes single-quoted values literally
 * (verified in the Phase 4 Docker test), so `$`, spaces, `#` and `\` survive
 * unchanged. Values containing `'` are rejected by parseProviderEnv.
 */
export function renderProviderEnv(entries: [string, string][]): string {
  for (const [, v] of entries) {
    if (/[\n\0']/.test(v)) throw new Error('unrepresentable credential value')
  }
  return entries.map(([k, v]) => `${k}='${v}'`).join('\n') + '\n'
}

/** lego provider codes are lower-case words, e.g. "cloudflare", "desec". */
export function isProviderCode(value: string): boolean {
  return /^[a-z][a-z0-9.-]{1,40}$/.test(value)
}
