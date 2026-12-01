#!/bin/bash
# headscale-startos — Phase P step 3, USER part (no root).
# Run from PowerShell:  wsl -d Ubuntu --exec bash /home/<user>/setup/user-install.sh
#
#   nvm      v0.41.0  "Git Install" from https://github.com/nvm-sh/nvm (no install.sh is executed)
#   Node     22.x     via nvm; nvm checks the tarball against nodejs.org SHASUMS256.txt
#   gitleaks v8.30.1  GitHub release tarball, SHA-256 pinned (GitHub API asset digest) and
#                     cross-checked against the release's checksums file; installed to ~/.local/bin
# Safe to re-run.
set -euo pipefail

[ "$(id -u)" -ne 0 ] || { echo "Run as your normal user, not root" >&2; exit 1; }
[ "$(uname -m)" = x86_64 ] || { echo "Expected x86_64" >&2; exit 1; }

NVM_TAG=v0.41.0
NODE_MAJOR=22
GL_VER=8.30.1
GL_TGZ=gitleaks_${GL_VER}_linux_x64.tar.gz
GL_TGZ_SHA256=551f6fc83ea457d62a0d98237cbad105af8d557003051f41f3e7ca7b3f2470eb
GL_SUMS=gitleaks_${GL_VER}_checksums.txt
GL_SUMS_SHA256=061476c21adaf5441516f96f185c1a4706a83cd6329b9b38762271b3d4a52fae

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

echo "== 1/3 nvm $NVM_TAG"
export NVM_DIR="$HOME/.nvm"
if [ -d "$NVM_DIR/.git" ]; then
  git -C "$NVM_DIR" fetch --quiet --depth 1 origin tag "$NVM_TAG"
  git -C "$NVM_DIR" -c advice.detachedHead=false checkout --quiet "$NVM_TAG"
else
  git -c advice.detachedHead=false clone --quiet --depth 1 --branch "$NVM_TAG" https://github.com/nvm-sh/nvm.git "$NVM_DIR"
fi
echo "  nvm at $(git -C "$NVM_DIR" describe --tags) (commit $(git -C "$NVM_DIR" rev-parse HEAD))"
if ! grep -q 'NVM_DIR/nvm.sh' "$HOME/.bashrc"; then
  cat >> "$HOME/.bashrc" <<'EOF'

# nvm (git install, pinned tag; see ~/src/headscale-startos/docs/ENV.md)
export NVM_DIR="$HOME/.nvm"
[ -s "$NVM_DIR/nvm.sh" ] && \. "$NVM_DIR/nvm.sh"  # This loads nvm
[ -s "$NVM_DIR/bash_completion" ] && \. "$NVM_DIR/bash_completion"  # This loads nvm bash_completion
EOF
  echo "  added nvm lines to ~/.bashrc"
fi

echo "== 2/3 Node $NODE_MAJOR"
set +eu   # nvm.sh is not compatible with 'set -eu'
\. "$NVM_DIR/nvm.sh"
nvm install "$NODE_MAJOR" || { echo "nvm install failed" >&2; exit 1; }
nvm alias default "$NODE_MAJOR" >/dev/null
set -eu
echo "  node $(node --version), npm $(npm --version)"

echo "== 3/3 gitleaks v$GL_VER"
base=https://github.com/gitleaks/gitleaks/releases/download/v$GL_VER
curl -fsSL -o "$tmp/$GL_TGZ" "$base/$GL_TGZ"
curl -fsSL -o "$tmp/$GL_SUMS" "$base/$GL_SUMS"
( cd "$tmp"
  echo "$GL_SUMS_SHA256  $GL_SUMS" | sha256sum -c --quiet -
  echo "$GL_TGZ_SHA256  $GL_TGZ" | sha256sum -c --quiet -
  grep "  $GL_TGZ\$" "$GL_SUMS" | sha256sum -c --quiet -
)
echo "  checksums OK"
tar -xzf "$tmp/$GL_TGZ" -C "$tmp" gitleaks
install -D -m 0755 "$tmp/gitleaks" "$HOME/.local/bin/gitleaks"
echo "  gitleaks $("$HOME/.local/bin/gitleaks" version)"

echo "== Done (user part). Open a new WSL shell (or restart your WSL session) so PATH picks up node."
