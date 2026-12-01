# ENV — build environment

> Phase P deliverable, finished 2026-11-25. The first two sections are the summary; everything below them is the evidence.

## Verified versions (2026-11-25)

| Layer | Component | Version / pin | Source |
|---|---|---|---|
| Host | Windows 11 Pro | 10.0.26200 | — |
| Host | WSL | 2.7.12.0, kernel 6.18.33.2-2 | Microsoft Store WSL |
| Host | `.wslconfig` | `memory=12GB`, `processors=8`, `swap=8GB`, `[experimental] sparseVhd=true`, NAT networking | user profile |
| Distro | Ubuntu | 26.04 LTS (Resolute), systemd on | WSL distro |
| Containers | Docker Desktop (factory-reset 2026-11-25) | engine 29.5.3, buildx v0.34.1-desktop.1, BuildKit v0.30.0, containerd image store | docker.com, WSL integration for Ubuntu |
| Containers | QEMU binfmt (arm64) | `tonistiigi/binfmt@sha256:400a4873b838d1b89194d982c45e5fb3cda4593fbfd7e08a02e76b03b21166f0 --install arm64` | Docker multi-platform docs |
| JS | Node.js / npm | **22.23.5** (`.nvmrc`) / 10.9.9 | nvm v0.41.0 (git tag, commit `4e8758a8`) |
| Start9 | start-cli (standalone) | 2.8.0 (commit `0a28a7b6`) | Start9 apt repo, key `5456DBFF1B9DF905041FA7765259ADFC2D63C217` (TOFU) |
| Start9 | Start SDK (template) | 3.0.3 in `hello-world-startos`; latest release is 4.1.0 → **open question for RECON** | npm |
| Start9 | Target server | StartOS 0.4.2.1, x86_64 | `start-cli server device-info` |
| GitHub | gh | 2.105.0, account `fljlk` | cli.github.com apt repo |
| Quality | pre-commit / gitleaks | 4.5.1 (Ubuntu) / 8.30.1 (release, SHA-256 pinned) | — |
| Build | jq / make / build-essential / squashfs-tools / unzip | 1.8.1 / 4.4.1 / 12.12ubuntu2.26.04.2 / 4.7.5 / 6.0 | Ubuntu archive |
| Smoke test | `hello-world-startos` @ `333f135f` | `make x86 arm` → `hello-world_x86_64.s9pk` (4.3 MB, `baa9b98c…307f`), `hello-world_aarch64.s9pk` (4.7 MB, `a27b8bf0…0cf6`) | see §Smoke test |

## Rebuild this environment from scratch

Every command is PowerShell on the Windows host. The scripts are in `scripts/env/` of this repo; copy them to the new machine first.

1. **WSL + Ubuntu** (elevated PowerShell, reboot if asked): `wsl --install`. Use `wsl --list --online` to choose the Ubuntu 26.04 entry, then `wsl --install -d <name>`. Create `%USERPROFILE%\.wslconfig` with the values in the table above, as plain ASCII INI.
2. **Docker Desktop:** install it from docker.com. Under Settings → Resources → WSL integration, turn on Ubuntu. Docker Model Runner is optional; turn it off. **Before any `wsl --shutdown`, quit Docker Desktop from the tray.**
3. **Name resolution for the server** (needs the DHCP reservation `<server-lan-ip>`):
   `wsl -d Ubuntu -u root --exec bash /home/<user>/src/headscale-startos/scripts/env/wsl-etc-setup.sh`
   Then quit Docker Desktop, run `wsl --shutdown`, and start Docker Desktop again.
4. **Root toolchain:** `wsl -d Ubuntu -u root --exec bash /home/<user>/src/headscale-startos/scripts/env/root-install.sh`
5. **User toolchain:** `wsl -d Ubuntu --exec bash /home/<user>/src/headscale-startos/scripts/env/user-install.sh`
6. **GitHub (interactive):** `wsl -d Ubuntu --exec bash -l /home/<user>/src/headscale-startos/scripts/env/step4-github.sh`. Add the two printed public keys on GitHub (Authentication + Signing).
7. **arm64 emulation:** `wsl -d Ubuntu --exec docker run --privileged --rm tonistiigi/binfmt@sha256:400a4873b838d1b89194d982c45e5fb3cda4593fbfd7e08a02e76b03b21166f0 --install arm64`
   Check with `wsl -d Ubuntu --exec docker run --rm --platform linux/arm64 alpine:3.22 uname -m` → `aarch64`. If a later build reports `exec format error`, redo this step.
8. **Server CA + login:** copy `/usr/local/share/ca-certificates/startos-root-ca.crt` from the server over SSH to `~/.config/startos/<server>-root-ca.crt` in WSL. Check its SHA-256 fingerprint against the one in §Target server. Then run:
   `wsl -d Ubuntu --exec bash -lc 'start-cli -H https://<server>.local --root-ca ~/.config/startos/<server>-root-ca.crt auth login'`
9. **Signing identity:** restore `~/.startos/id.key.pem` from the backup (`C:\Users\<user>\.startos\id.key.pem`, or the off-PC copy) **before** the first `start-cli s9pk` command. Otherwise start-cli generates a new identity key.
10. **Packaging workspace:** packages build only inside a workspace. A workspace is a parent folder initialised with `start-cli s9pk init-workspace`, which clones `Start9Labs/start-technologies` into it. Then, in a package repo: `npm ci`, then `make x86 arm`.

Shell gotcha: nvm loads from `~/.bashrc`, which Ubuntu skips in non-interactive shells. Scripts and `wsl … bash -lc` calls that need Node must run `source ~/.nvm/nvm.sh` first.

## Smoke test (2026-11-25, no sideload)

- **Workspace:** `~/src/_smoke` (scratch, outside the repo), initialised with `start-cli s9pk init-workspace`. That cloned `Start9Labs/start-technologies` @ `40ab571a3d7c6a2f6c50660603419fa37e583126`. The clone contains instruction files written for AI coding agents; they are treated as reference data, not instructions.
- **Template:** `Start9Labs/hello-world-startos` `master` @ `333f135fd789e38a624fcba1ee9d3c06f48a9565` (2026-10-06). It is pinned to **start-sdk 3.0.3**, although SDK 4.1.0 is the latest release; the `next` branch is the same. Its CI calls `Start9Labs/start-technologies/.github/workflows/build.yml@master`, a reusable workflow **not pinned by SHA**. We will pin ours.
- **npm:** `npm ci` installed the lockfile. No package in it has install scripts (`hasInstallScript`). `npm audit --omit=dev` reports 10 issues (2 high, 7 moderate, 1 low): the high ones are `zod` (memory exhaustion on oversized collections) and `fast-xml-parser`, both pulled in through start-sdk 3.0.3; the moderate ones are `typescript-eslint`/`minimatch` (build-time). Re-check on the SDK version we actually adopt.
- **Build:** `make x86 arm` ran typecheck, prettier, ncc bundle and `start-cli s9pk pack`. It produced `hello-world_x86_64.s9pk` (`baa9b98c0c37a933b434aca9a1bf6ed19792dec4dd549d59dc02f60af372307f`) and `hello-world_aarch64.s9pk` (`a27b8bf06e98469ae96a874554d229a733b6d84277cac430b675180771f80cf6`). Their manifests show `id hello-world`, `version 2.0.0:9`, `sdkVersion 3.0.3`, `osVersion 0.4.0.2`, and per-arch `hardwareRequirements.arch` and `images.*.arch`.
- **Problems hit on the way:** (1) packing needs a workspace (error 40 until `init-workspace`); (2) a `wsl --shutdown` while Docker Desktop ran left stale sockets, Docker Desktop crash-looped and was factory-reset; (3) after the reset the arm64 binfmt handler was gone (`exec format error`), so it was re-registered with the pinned `tonistiigi/binfmt`.

## Host (inspected 2026-11-25, read-only)

| Item | Value | How checked |
|---|---|---|
| Windows | 11 Pro, build 10.0.26200 | environment |
| WSL | 2.7.12.0, kernel 6.18.33.2-2, WSLg 1.0.73.2 | `wsl --version` |
| Default distro | Ubuntu 26.04 LTS (Resolute), WSL 2, x86_64 | `wsl -l -v`, `/etc/os-release` |
| Other distros | `docker-desktop` (WSL 2, stopped) | `wsl -l -v` |
| Virtualization | working (WSL 2 distros run) | implied by WSL 2 |
| systemd in Ubuntu | enabled (`/etc/wsl.conf`: `[boot] systemd=true`; PID 1 = systemd) | `/etc/wsl.conf`, `ps -p 1` |
| WSL resources | 12 logical CPUs, ~15 GB RAM (default = 50 % of host), ~955 GB free on the distro VHD | `nproc`, `free -g`, `df -h ~` |
| `.wslconfig` | none (all defaults; NAT networking) | `%USERPROFILE%\.wslconfig` |
| Docker Desktop | installed, client 29.5.3, engine **not running**, WSL integration **not enabled** for Ubuntu | `docker version`, the WSL shim message |
| In Ubuntu | git present; node, gh, jq, make, pre-commit, gitleaks, start-cli **absent** | `command -v` |
| Server name resolution | Windows resolves `<server>.local` → <server-lan-ip> (and IPv6 link-local); **WSL does not** | `ping -4`, `getent hosts` |

## Docker (verified from WSL, 2026-11-25)

| Item | Value | How checked |
|---|---|---|
| Variant | Docker Desktop with WSL integration for Ubuntu (`/usr/bin/docker` → `/mnt/wsl/docker-desktop/cli-tools/...`) | `ls -l /usr/bin/docker` |
| Client / server | 29.5.3 / 29.5.3 (linux/amd64) | `docker version` |
| buildx | v0.34.1-desktop.1 | `docker buildx version` |
| BuildKit (default builder) | v0.30.0, platforms linux/amd64 (+3), linux/arm64, linux/arm (+2), ppc64le, … | `docker buildx ls` |
| Image store | containerd snapshotter (`overlayfs`, `io.containerd.snapshotter.v1`) | `docker info` |
| Daemon resources | 8 CPUs, ~12.5 GB | `docker info` |
| QEMU / binfmt | `aarch64` handler enabled (`/usr/bin/qemu-aarch64`, flags `POCF`), registered in the WSL kernel; `tonistiigi/binfmt` (digest `sha256:400a4873b838d1b89194d982c45e5fb3cda4593fbfd7e08a02e76b03b21166f0`) lists linux/arm64 as supported. Read-only status query, nothing installed. | `/proc/sys/fs/binfmt_misc/aarch64`, `docker run --rm --privileged tonistiigi/binfmt` |
| Multi-arch test build | `alpine:3.22` + `apk add curl`, built with `docker buildx build --platform linux/amd64` and `linux/arm64`. Both pass. The arm64 `RUN` executed as `aarch64` under QEMU. | scratch Dockerfile (not in the repo) |

Gotchas found:
- **Docker group in running sessions.** Docker Desktop's integration creates `/var/run/docker.sock` as `root:docker`. `<user>` is in `docker` (gid 1001), but a session started before the group existed does not carry it, so `docker` returns `permission denied` on the socket. A fresh WSL process does (`wsl.exe -d Ubuntu -- id`). Fix: restart the WSL session, or use `wsl.exe -d Ubuntu -- docker ...`. `sg`/`newgrp` are not installed. Do not chmod the socket.
- **`desktop-linux` context / builder.** It points at a Windows named pipe and shows `protocol not available` from WSL. Ignore it and use the `default` context/builder.
- **`.wslconfig` was not clean INI** (it contained the PowerShell here-string wrapper). Fixed 2026-11-25: rewritten as clean INI, and the old file is kept as `.wslconfig.bak-20261125`.

## Start9 packaging toolchain (read from the official pages, 2026-11-25)

Gathered by a web-fetch subagent from verbatim pages; re-verify anything load-bearing before pinning.

| Item | Finding | Source |
|---|---|---|
| Node.js | "Node.js v22 (Latest LTS)", "must be v22 or newer"; install via nvm v0.40.1. `hello-world-startos` has no `.nvmrc` and no `engines` field, so the repo's own `.nvmrc` (= `22`) is our pin. Tighten to an exact 22.x.y once installed. | https://docs.start9.com/packaging/environment-setup.html, start-sdk `AGENTS.md` |
| start-cli install | `curl -fsSL https://start9.com/start-cli/install.sh \| sh`. On Debian/Ubuntu it adds the apt repo `start9-debs.nyc3.cdn.digitaloceanspaces.com` (suite `stable`, key `https://start9.com/start9.gpg`, `signed-by`) and installs to `/usr/bin`. Elsewhere it downloads a GitHub release binary with **no checksum/signature check**. Prefer the signed apt route. Not confirmed: a current `start-cli/` release tag. | install script, environment-setup page |
| Docker | Engine API 1.48+ (ours: 1.54). User must be in the `docker` group. buildx is only needed for custom `dockerBuild`. | environment-setup page |
| Other prerequisites | curl, git, jq, GNU make (`build-essential`), npm. `squashfs-tools` is not listed. No page says WSL is required or supported; the installer accepts `uname` = Linux, which WSL2 reports (inference). | environment-setup page |
| Make targets | `make` (all arches), `make x86`, `make arm`, `make riscv`, `make universal`, `make install`, `make sign`, `make clean`. `ARCHES ?= x86 arm riscv` in `s9pk.mk`. The template sets `ARCHES := x86 arm` (no riscv). A packaging workspace/signing key is required. | https://docs.start9.com/packaging/makefile.html, `s9pk.mk` |
| Versions | StartOS stable **v0.4.2.1** (2026-11-12); prereleases v0.4.3-rc.1 to rc.3 exist. Start SDK latest release **v4.1.0** (2026-11-10, requires StartOS ≥ 0.4.2). Master is 5.0.0 (unreleased). | releases pages on `Start9Labs/start-technologies` |
| Repo layout | `Start9Labs/start-os` now serves the `start-technologies` monorepo; the SDK lives in `projects/start-sdk` (`Start9Labs/start-sdk` is a 404). | repo pages |

Ubuntu 26.04 archive: `universe` is enabled in `/etc/apt/sources.list.d/ubuntu.sources`. The earlier "no candidate" result for `pre-commit`/`gitleaks`/`pipx`/`nodejs` came from apt lists not refreshed since the image was built (April 2026). Archive versions per packages.ubuntu.com: pipx 1.8.0, pre-commit 4.5.1, gitleaks 8.16.0, nodejs 22.22.1, all in universe.

## Toolchain (installed 2026-11-25 by the user, verified from the Windows side)

Installed by `scripts/env/root-install.sh` (run as root) and `scripts/env/user-install.sh` (run as the normal user). The user ran them, because the organisation's managed policy blocks downloads from the development session.

| Tool | Version | Source | Integrity check |
|---|---|---|---|
| Node.js | **22.23.5** (`.nvmrc`), npm 10.9.9 | nodejs.org via nvm | nvm checks the tarball against `SHASUMS256.txt` |
| nvm | v0.41.0, commit `4e8758a801eea9479b32a904f31093e410ddaba4` | `git clone --branch v0.41.0` of https://github.com/nvm-sh/nvm ("Git Install"; no `install.sh` executed) | pinned tag |
| gh | 2.105.0 | apt https://cli.github.com/packages `stable main` | keyring SHA-256 `6084d5d7…a811b` + fingerprints `2C6106201985B60E6C7AC87323F3D4EA75716059`, `7F38BBB59D064DBCB3D84D725612B36462313325`, as published in cli/cli `docs/install_linux.md`; apt verifies packages |
| start-cli | 2.8.0 | apt https://start9-debs.nyc3.cdn.digitaloceanspaces.com `stable main` (same repo/paths as https://start9.com/start-cli/install.sh) | **TOFU:** Start9 publishes no fingerprint. Key `5456DBFF1B9DF905041FA7765259ADFC2D63C217` (ed25519, "Start9 <security@start9.com>", "Start9 <dev@start9.com>"), file SHA-256 `a0e78d2a…f7cac`. The start9.com and GitHub `Start9Labs/start-technologies/apt/start9.gpg` copies were byte-identical on 2026-11-25. |
| gitleaks | 8.30.1, at `~/.local/bin/gitleaks` | GitHub release `gitleaks_8.30.1_linux_x64.tar.gz` | tarball SHA-256 pinned to the GitHub API asset digest `551f6fc8…470eb` and checked against `gitleaks_8.30.1_checksums.txt` |
| pre-commit | 4.5.1 | Ubuntu archive (universe) | apt (Ubuntu-signed); PyPI has 4.7.0, but the archive version is enough for running the framework |
| jq / make / build-essential | 1.8.1-4ubuntu2 / 4.4.1-3 / 12.12ubuntu2.26.04.2 | Ubuntu archive | apt |
| unzip / squashfs-tools | 6.0-29ubuntu1 / 1:4.7.5-1 | Ubuntu archive | apt |
| git | 2.53.0 | Ubuntu archive (preinstalled) | apt |

## GitHub access and signing (set up 2026-11-25 by `scripts/env/step4-github.sh`)

| Item | Value |
|---|---|
| gh account | `fljlk`, git protocol `ssh`, scopes `repo, read:org, gist` (gh's minimum), expiring token with automatic refresh, stored in `~/.config/gh/hosts.yml` (600) |
| Auth key | `~/.ssh/id_ed25519_github`, `SHA256:0eUcG2qktZ5O35XnrHqGshxM3IfWdTfCZby829sBpdo`, GitHub "Authentication Key" |
| Signing key | `~/.ssh/id_ed25519_signing`, `SHA256:UuHgoT35V2HtwZsTReWKtU6tMoOUM15f6qaTqoGuaII`, GitHub "Signing Key" |
| Host keys | `~/.ssh/known_hosts` filled from `gh api meta` (`.ssh_keys`); `StrictHostKeyChecking yes` for github.com |
| Agent | systemd user `ssh-agent.socket` → `$XDG_RUNTIME_DIR/openssh_agent`, `SSH_AUTH_SOCK` exported in `~/.profile`; keys added with `ssh-add` once per WSL boot |
| git identity | `user.email` = `36533657+fljlk@users.noreply.github.com`; `gpg.format=ssh`, `commit.gpgsign=true`, `tag.gpgsign=true`, `gpg.ssh.allowedSignersFile=~/.ssh/allowed_signers` |

## Target server (read-only checks, 2026-11-25)

| Item | Value | How checked |
|---|---|---|
| Host | `<server>.local` → <server-lan-ip> (WSL `/etc/hosts`; DHCP reservation on the router) | `getent hosts` |
| StartOS | **0.4.2.1** (OS compat `>=0.3.0:0 <=0.4.2.1:0`), git `44a6f80b9dd048b04f156c8159592c15cccf7079`, platform `x86_64-nonfree` | SSH `/usr/lib/startos/*.txt`, `start-cli server device-info` |
| Hardware | x86_64, Intel Core Ultra 9 285H, 62.4 GiB RAM | `start-cli server device-info` |
| Root CA | `CN=<server> Local Root CA, O=Start9, OU=StartOS`, valid until 2036-09-20, SHA-256 `<recorded in docs/private>`. No name constraints, so it is **not** added to WSL's system trust store; it is passed per command with `--root-ca`. | copied over SSH (server host key already trusted) from `/usr/local/share/ca-certificates/startos-root-ca.crt` to `~/.config/startos/<server>-root-ca.crt` |
| SSH | `start9@<server>.local` with the user's **Windows** key (`C:\Users\<user>\.ssh`); host key already in Windows `known_hosts` | `ssh -o BatchMode=yes -o StrictHostKeyChecking=yes` |
| start-cli session | user logged in 2026-11-25. Read-only commands work: `server device-info`, `server time`, `package list` (42 services installed). Where the session is stored was not identified. | see command below |
| On-server start-cli | `3.0.0`, which is `/usr/bin/start-cli → startbox` built from the OS commit. This is **not** the standalone CLI: the newest standalone `start-cli` release and apt package is 2.8.0 (commit `0a28a7b6`). No Start9 page states a start-cli↔StartOS compatibility matrix (open question for RECON). | SSH `start-cli git-info`; GitHub `start-cli/*` tags; apt `Packages` index |

The read-only command pattern (no `--insecure`, ever):
```bash
start-cli -H https://<server>.local --root-ca ~/.config/startos/<server>-root-ca.crt server device-info
```

**Secret created by start-cli:** `~/.startos/id.key.pem` (PKCS#8 private key, mode 640), created on first use on 2026-11-25. It is the developer identity key `start-cli` signs s9pk files with (`--id-key-path`). It is ED25519; the public key from `start-cli pubkey` is `MCowBQYDK2VwAyEA913DL3H3f+op7RaUOpfAkSnR7xBlvCZpfpkmsuVK+a0=`. Keep it out of git.
- **Windows copy (2026-11-25):** `C:\Users\<user>\.startos\id.key.pem`. Its ACL grants full control to `<PC>\<user>` only, with inheritance removed. SHA-256 `453095b0…735d911f`, identical to the WSL copy.
- This copy only survives losing the WSL distro: the WSL disk image is on the same C: drive. An off-PC copy (for example a Vaultwarden attachment, or encrypted removable media) is still recommended.

Notes:
- `~/.local/bin` (gitleaks) is on `PATH` only in **login** shells (`~/.profile`), and nvm loads from `~/.bashrc` in **interactive** shells. `wsl -d Ubuntu -- bash -lc '…'` and normal WSL terminals get both. A non-interactive, non-login shell gets neither.
- start-cli 2.8.0 is the CLI package version; it is unrelated to the StartOS (0.4.2.1) or SDK (4.1.0) version numbers.

Sources consulted (2026-11-25):
- https://learn.microsoft.com/en-us/windows/wsl/wsl-config: `.wslconfig` keys. `memory`/`processors`/`swap`/`networkingMode` are in `[wsl2]`; `autoMemoryReclaim`/`sparseVhd`/`hostAddressLoopback` are in `[experimental]`.
- https://learn.microsoft.com/en-us/windows/wsl/networking: mirrored mode lists IPv6, multicast, VPN compatibility and LAN→WSL access. It needs a Hyper-V firewall rule for inbound traffic and does not mention mDNS.
- https://docs.docker.com/engine/install/ubuntu/: Ubuntu 26.04 "Resolute" is supported. Uses the deb822 `docker.sources` file and `docker-buildx-plugin`.
- https://docs.docker.com/build/building/multi-platform/: BuildKit bundles QEMU. Manual setup is `docker run --privileged --rm tonistiigi/binfmt --install all`. Engine 29+ uses the containerd image store by default.
