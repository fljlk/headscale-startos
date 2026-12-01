#!/bin/bash
# headscale-startos — Phase P step 3, ROOT part.
# Run from PowerShell:  wsl -d Ubuntu -u root --exec bash /home/<user>/setup/root-install.sh
#
# Installs from signed apt repositories only:
#   Ubuntu archive : build-essential jq unzip squashfs-tools pre-commit (+ curl gnupg ca-certificates)
#   GitHub CLI repo: gh          key checked against the SHA-256 and fingerprints published in
#                                https://github.com/cli/cli/blob/trunk/docs/install_linux.md
#   Start9 repo    : start-cli   same repo/paths as https://start9.com/start-cli/install.sh.
#                                Start9 publishes no fingerprint: the key below is pinned on first use
#                                (2026-11-25); start9.com/start9.gpg and the GitHub copy
#                                Start9Labs/start-technologies/apt/start9.gpg were byte-identical.
# Aborts if any key does not match. Safe to re-run.
set -euo pipefail

[ "$(id -u)" -eq 0 ] || { echo "Run as root: wsl -d Ubuntu -u root --exec bash $0" >&2; exit 1; }
[ "$(dpkg --print-architecture)" = amd64 ] || { echo "Expected amd64" >&2; exit 1; }
export DEBIAN_FRONTEND=noninteractive

GH_KEY_URL=https://cli.github.com/packages/githubcli-archive-keyring.gpg
GH_KEY_SHA256=6084d5d7bd8e288441e0e94fc6275570895da18e6751f70f057485dc2d1a811b  # gitleaks:allow (SHA-256 of a public keyring file, not a secret)
GH_FPRS="2C6106201985B60E6C7AC87323F3D4EA75716059 7F38BBB59D064DBCB3D84D725612B36462313325"

S9_KEY_URL=https://start9.com/start9.gpg
S9_KEY_SHA256=a0e78d2ad2dbf2ccf56286bd673773fe630d0837b7753fe2a6b5f596c68f7cac  # gitleaks:allow (SHA-256 of a public keyring file, not a secret)
S9_FPR=5456DBFF1B9DF905041FA7765259ADFC2D63C217
S9_REPO=https://start9-debs.nyc3.cdn.digitaloceanspaces.com

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
mkdir -m 700 "$tmp/gnupg"

check_key() { # <file> <sha256> <fingerprint>...
  local f=$1 want=$2 fprs
  shift 2
  echo "$want  $f" | sha256sum -c --quiet - || { echo "SHA-256 mismatch for $f" >&2; exit 1; }
  fprs=$(gpg --homedir "$tmp/gnupg" --show-keys --with-colons "$f" 2>/dev/null | awk -F: '$1=="fpr"{print $10}')
  for fp in "$@"; do
    grep -qx "$fp" <<<"$fprs" || { echo "Fingerprint $fp not found in $f" >&2; exit 1; }
  done
  echo "  key OK: $f"
}

echo "== 1/4 Ubuntu archive packages"
apt-get update
apt-get install -y ca-certificates curl gnupg build-essential jq unzip squashfs-tools pre-commit

echo "== 2/4 GitHub CLI apt repo"
curl -fsSL "$GH_KEY_URL" -o "$tmp/gh.gpg"
check_key "$tmp/gh.gpg" "$GH_KEY_SHA256" $GH_FPRS
install -d -m 0755 /etc/apt/keyrings
install -m 0644 "$tmp/gh.gpg" /etc/apt/keyrings/githubcli-archive-keyring.gpg
echo "deb [arch=amd64 signed-by=/etc/apt/keyrings/githubcli-archive-keyring.gpg] https://cli.github.com/packages stable main" \
  > /etc/apt/sources.list.d/github-cli.list

echo "== 3/4 Start9 apt repo"
curl -fsSL "$S9_KEY_URL" -o "$tmp/start9.gpg"
check_key "$tmp/start9.gpg" "$S9_KEY_SHA256" "$S9_FPR"
install -D -m 0644 "$tmp/start9.gpg" /usr/share/keyrings/start9.gpg
echo "deb [arch=amd64 signed-by=/usr/share/keyrings/start9.gpg] $S9_REPO stable main" \
  > /etc/apt/sources.list.d/start9.list

echo "== 4/4 gh + start-cli"
apt-get update
apt-get install -y gh start-cli

echo
echo "== Installed versions"
for p in gh start-cli jq make build-essential unzip squashfs-tools pre-commit; do
  printf '%-16s %s\n' "$p" "$(dpkg-query -W -f='${Version}' "$p" 2>/dev/null || echo MISSING)"
done
echo "== Done (root part). Next: the user part, not as root."
