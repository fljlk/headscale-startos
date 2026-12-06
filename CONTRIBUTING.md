# Contributing

This repository is a StartOS package. Start9's [packaging guide](https://docs.start9.com/packaging) is the authority on how packages are built. This page takes you from a clone to a built and tested `.s9pk`.

## Which doc is for whom

| Reader | Read |
|---|---|
| Operators | [`instructions.md`](instructions.md) (shown in StartOS), [`docs/wildcard-certificate.md`](docs/wildcard-certificate.md) |
| Everyone | [`README.md`](README.md) (technical reference), [`SECURITY.md`](SECURITY.md) |
| Contributors | this file, [`UPDATING.md`](UPDATING.md), [`docs/adr/`](docs/adr/) (why things are the way they are) |
| Coding agents | [`AGENTS.md`](AGENTS.md) |

## Prerequisites

Start9's [environment setup](https://docs.start9.com/packaging/environment-setup.html) covers most of these.

- **Node** at the version in `.nvmrc`, through [nvm](https://github.com/nvm-sh/nvm).
- **Docker**, running, with Buildx. The images are built from `images/*.Dockerfile`.
- **`start-cli`**, and a packaging workspace. Packages build only inside one:

  ```sh
  start-cli s9pk init-workspace ~/startos-ws
  cd ~/startos-ws && git clone <this repo> && cd headscale-startos
  ```

- **`jq` and `make`.** The Makefile checks for `start-cli`, `npm`, `git` and `jq`.
- **[gitleaks](https://github.com/gitleaks/gitleaks) and [pre-commit](https://pre-commit.com/).** Use the gitleaks version pinned as `GL_VER` in `.github/workflows/ci.yml`.
- **QEMU binfmt**, for the arm build on an x86 host. Docker Desktop has it. On plain Linux, run `docker run --privileged --rm tonistiigi/binfmt --install arm64` once.

Then:

```sh
nvm use          # reads .nvmrc
npm ci           # the lockfile is authoritative
pre-commit install
```

## Build

| Command | Result |
|---|---|
| `make x86` | `headscale_x86_64.s9pk` only. The fast path while developing. |
| `make arm` | `headscale_aarch64.s9pk` only. |
| `make` | Both (`ARCHES` in the `Makefile` is `x86 arm`). |
| `make install` | Builds for the arch of your StartOS device and sideloads it. Needs `start-cli` pointed at your server; `HOST=<url>` picks one. |
| `make format` | Runs prettier on `startos/`. |
| `make clean` | Deletes the `.s9pk` files, `javascript/` and `node_modules/`. |

A build runs `tsc`, the SDK linter, prettier (it rewrites `startos/`) and the bundler, then packs.

## Checks

CI (`.github/workflows/ci.yml`) runs exactly these. Run them locally before you push:

```sh
npm ci --ignore-scripts
npm run check          # tsc --noEmit
npm run lint           # eslint startos
npm run format:check   # prettier, startos/ only (not Markdown, scripts or tests)
npm run check:i18n     # i18n dictionary is up to date
npm test               # node --test, test/*.test.ts
gitleaks git --no-banner --redact --config .gitleaks.toml .   # full history
```

CI does not build the package. Start9's `Build` workflow does that on pull requests to `master`.

`test/docker/` holds optional scripts that run the real images, outside CI and StartOS: see [`test/docker/README.md`](test/docker/README.md).

## Tips

- **Same-version sideload keeps data.** `make install` over the same version keeps the service's data. Uninstall first to test a fresh install.
- **i18n.** User-facing strings go through `i18n('…')` in `startos/`.
  - After you add or change one, run `node scripts/i18n-extract.mjs`. It rewrites `startos/i18n/dictionaries/default.ts` from every `i18n('…')` call.
  - Translations are keyed by **index**, not by text. Existing strings keep their index, new ones are appended, and unused ones are dropped.
  - Add the new index to each locale in `startos/i18n/dictionaries/translations.ts` yourself. Changing the English text of an existing string makes a new index, so its translations need redoing.
  - `npm run check:i18n` is the CI gate: it fails when the dictionary is stale.
- **Gitleaks.** The pre-commit hook scans staged changes. Maintainers keep a rule for their own domain in a gitignored `.gitleaks.local.toml`, which the hook then uses ([ADR 0009](docs/adr/0009-no-operator-data-in-repo.md)).
- **Workflows.** Don't edit Start9's template copies (`build`, `pr-retarget`, `release`, `tagAndRelease`, `syncNext`, in both `.github/workflows/` and `.forgejo/workflows/`). This repo's own are `ci.yml` and `upstream-watch.yml`. The release workflows need Start9's secrets, so they run only in the Start9-Community fork ([ADR 0010](docs/adr/0010-ci-reusable-workflows-master.md)).

## Commits and pull requests

- **Commits:** small [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`, `docs:`, `chore:`, `build:`, `ci:`, `test:`), one concern per commit. Commits are signed.
- **Branches:** pull requests target `master`. `next` is the long-lived iteration branch, kept in sync by the `Sync next` workflow.
- **Docs:** keep `README.md` and `instructions.md` in step with the code. `test/repo-conventions.test.ts` enforces README's fixed `##` headings in order and no version numbers in either file.
- **Notes and results:** don't commit notes, TODO lists or test-result files. Put findings in the commit message.
- **Secrets and operator data:** never commit auth keys, API keys, Noise keys, DNS credentials, or your own domains, hostnames and IP addresses. Use `example.com`. Keep private notes in `docs/private/`, which is gitignored ([ADR 0009](docs/adr/0009-no-operator-data-in-repo.md)).

## Updating upstream

Follow [`UPDATING.md`](UPDATING.md).
