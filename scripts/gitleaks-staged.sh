#!/usr/bin/env bash
# Pre-commit hook: scan staged changes with gitleaks. Uses the untracked
# .gitleaks.local.toml (which extends .gitleaks.toml) when present, so
# operator-specific rules apply locally without being committed (ADR 0009).
set -euo pipefail

command -v gitleaks >/dev/null || {
  echo "gitleaks not found on PATH; install it (see CONTRIBUTING.md)" >&2
  exit 1
}

config=.gitleaks.toml
[ -f .gitleaks.local.toml ] && config=.gitleaks.local.toml

exec gitleaks git --pre-commit --staged --redact --no-banner --config "$config" .
