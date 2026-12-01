# Contributing

Thanks for helping. This repository is a StartOS package; Start9's [packaging guide](https://docs.start9.com/packaging) is the authority on how packages are built.

## Setup

1. **Create a packaging workspace and clone this repo inside it.** Packages only build inside one:

   ```sh
   start-cli s9pk init-workspace ~/startos-ws
   cd ~/startos-ws && git clone <this repo> && cd headscale-startos
   ```

2. **Install the pinned Node and the dependencies.** The lockfile is authoritative:

   ```sh
   nvm use        # reads .nvmrc
   npm ci
   ```

3. **Install the git hooks:**

   ```sh
   pre-commit install
   ```

   The hooks run gitleaks, so you need [gitleaks](https://github.com/gitleaks/gitleaks) on your `PATH`.

## Checks

The same checks run in CI:

```sh
npm run check      # tsc --noEmit
npm run lint       # eslint
npm test           # node --test unit tests
make               # build the .s9pk for x86_64 and aarch64
```

## Commits and pull requests

- **Commits:** small [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`, `docs:`, `chore:`, `build:`, `ci:`, `test:`), one concern per commit.
- **Signing:** commits are signed.
- **Branches:** PRs target `master`. `next` is the long-lived iteration branch, kept in sync by the `Sync next` workflow.
- **Docs:** keep `README.md` and `instructions.md` in step with the code. Neither may contain version numbers.

## Secrets and operator data

- **Never commit secrets:** auth keys, API keys, Noise keys, DNS credentials.
- **Never commit operator-specific data:** domains, hostnames, IP addresses.
- **Where to keep local notes:** `docs/private/` and `.gitleaks.local.toml` are gitignored for exactly that.

## Updating upstream

Follow [`UPDATING.md`](UPDATING.md). The **Upstream watch** workflow opens an issue when a new release appears.

## Release workflows

`Tag and Release` and `Release` publish to Start9's registries and need Start9's secrets. They are disabled in this repository and run only in the Start9-Community fork.
