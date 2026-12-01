// The access policy seeded at install (ADR 0004, S1): every user's devices can
// reach that user's own devices, and nothing else. Upstream treats a missing
// policy as allow-all; this replaces that default.
export const DEFAULT_POLICY = `// Headscale access policy (HuJSON). Edit it with the "Edit access policy" action.
// Reference: https://headscale.net/stable/ref/policy/
//
// Default: each user's devices can reach only that user's own devices.
// Tagged devices are not covered by autogroup:self; grant them explicitly.
{
  "grants": [
    {
      "src": ["autogroup:member"],
      "dst": ["autogroup:self"],
      "ip": ["*"]
    }
  ]
}
`
