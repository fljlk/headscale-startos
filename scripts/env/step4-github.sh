#!/bin/bash
# headscale-startos — Phase P step 4: GitHub login, SSH keys, signed commits. INTERACTIVE, run as your user:
#   wsl -d Ubuntu --exec bash -l /home/<user>/setup/step4-github.sh
#
# You will be asked for:
#   1. the GitHub device-login code in your browser (https://github.com/login/device);
#   2. a passphrase for each of the two new SSH keys (recommended; the same one for both is fine);
#   3. those passphrases again, once, to load the keys into the ssh-agent.
# No token is ever printed, typed on a command line or written to the repo. gh stores its token in
# ~/.config/gh/hosts.yml (mode 600), because WSL has no system keyring.
# Safe to re-run: steps already done are skipped.
set -euo pipefail
[ "$(id -u)" -ne 0 ] || { echo "Run as your normal user, not root" >&2; exit 1; }

AUTH_KEY=$HOME/.ssh/id_ed25519_github     # git push/pull over SSH
SIGN_KEY=$HOME/.ssh/id_ed25519_signing    # commit/tag signing only
AGENT_SOCK=${XDG_RUNTIME_DIR:-/run/user/$(id -u)}/openssh_agent   # systemd user unit ssh-agent.socket

echo "== 1/6 GitHub CLI login (browser device flow, default minimum scopes: repo, read:org, gist)"
if gh auth status --hostname github.com >/dev/null 2>&1; then
  echo "  already logged in"
else
  echo "  If no browser opens, go to https://github.com/login/device and enter the code shown below."
  gh auth login --hostname github.com --git-protocol ssh --web --skip-ssh-key --expiring
fi
gh auth status --hostname github.com

echo "== 2/6 SSH keys (ed25519)"
install -d -m 700 "$HOME/.ssh"
host=$(hostname)
[ -f "$AUTH_KEY" ] || ssh-keygen -t ed25519 -a 100 -C "github-auth@$host-wsl" -f "$AUTH_KEY"
[ -f "$SIGN_KEY" ] || ssh-keygen -t ed25519 -a 100 -C "git-signing@$host-wsl" -f "$SIGN_KEY"

echo "== 3/6 github.com host keys (from GitHub's authenticated API, not trust-on-first-use)"
gh api meta --jq '.ssh_keys[]' | sed 's/^/github.com /' > "$HOME/.ssh/known_hosts.github.tmp"
[ -s "$HOME/.ssh/known_hosts.github.tmp" ] || { echo "Empty host key list" >&2; exit 1; }
touch "$HOME/.ssh/known_hosts"
grep -v '^github\.com ' "$HOME/.ssh/known_hosts" > "$HOME/.ssh/known_hosts.new" || true
cat "$HOME/.ssh/known_hosts.github.tmp" >> "$HOME/.ssh/known_hosts.new"
mv "$HOME/.ssh/known_hosts.new" "$HOME/.ssh/known_hosts"; rm -f "$HOME/.ssh/known_hosts.github.tmp"
chmod 600 "$HOME/.ssh/known_hosts"
ssh-keygen -l -f "$HOME/.ssh/known_hosts" | sed 's/^/  /'

echo "== 4/6 ~/.ssh/config and ssh-agent"
if ! grep -q '^Host github.com' "$HOME/.ssh/config" 2>/dev/null; then
  cat >> "$HOME/.ssh/config" <<EOF

Host github.com
  User git
  IdentityFile $AUTH_KEY
  IdentitiesOnly yes
  AddKeysToAgent yes
  StrictHostKeyChecking yes
EOF
fi
chmod 600 "$HOME/.ssh/config"
if ! grep -q 'openssh_agent' "$HOME/.profile"; then
  cat >> "$HOME/.profile" <<'EOF'

# systemd user ssh-agent (ssh-agent.socket) — keys are added once per WSL boot with ssh-add
[ -z "${SSH_AUTH_SOCK:-}" ] && export SSH_AUTH_SOCK="${XDG_RUNTIME_DIR:-/run/user/$(id -u)}/openssh_agent"
EOF
fi
export SSH_AUTH_SOCK=${SSH_AUTH_SOCK:-$AGENT_SOCK}
ssh-add "$AUTH_KEY" "$SIGN_KEY"

echo "== 5/6 git identity and SSH commit signing"
login=$(gh api user --jq .login)
uid=$(gh api user --jq .id)
name=$(gh api user --jq '.name // .login')
email="$uid+$login@users.noreply.github.com"   # keeps your real email out of commits
git config --global user.name "$name"
git config --global user.email "$email"
git config --global gpg.format ssh
git config --global user.signingkey "$SIGN_KEY.pub"
git config --global commit.gpgsign true
git config --global tag.gpgsign true
echo "$email namespaces=\"git\" $(cut -d' ' -f1,2 "$SIGN_KEY.pub")" > "$HOME/.ssh/allowed_signers"
git config --global gpg.ssh.allowedSignersFile "$HOME/.ssh/allowed_signers"
# local self-test: sign and verify a throwaway message
printf 'test\n' > "${TMPDIR:-/tmp}/sigtest.$$"
ssh-keygen -Y sign -n git -f "$SIGN_KEY.pub" "${TMPDIR:-/tmp}/sigtest.$$" >/dev/null 2>&1
ssh-keygen -Y verify -f "$HOME/.ssh/allowed_signers" -I "$email" -n git \
  -s "${TMPDIR:-/tmp}/sigtest.$$.sig" < "${TMPDIR:-/tmp}/sigtest.$$"
rm -f "${TMPDIR:-/tmp}/sigtest.$$" "${TMPDIR:-/tmp}/sigtest.$$.sig"
echo "  git user: $name <$email>"

echo "== 6/6 Add these two PUBLIC keys on https://github.com/settings/ssh/new"
echo
echo "--- Key type: Authentication Key   Title: $host WSL (auth)"
cat "$AUTH_KEY.pub"
echo
echo "--- Key type: Signing Key          Title: $host WSL (signing)"
cat "$SIGN_KEY.pub"
echo
echo "Then test with:  wsl -d Ubuntu --exec bash -lc 'ssh -T git@github.com'"
