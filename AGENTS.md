# AGENTS.md

StartOS service-package repository: it builds a `.s9pk`. Develop it inside a StartOS packaging workspace (`start-cli s9pk init-workspace`), which provides the packaging guide and agent context one level up. Without a workspace, the guide is at <https://docs.start9.com/packaging>.

Rules (details in the linked file):

- **Checks and build:** [`CONTRIBUTING.md`](CONTRIBUTING.md#checks) (same as CI); `make x86` is the fast build.
- **Docs conventions:** README headings and no version numbers in README/instructions are test-enforced ([`CONTRIBUTING.md`](CONTRIBUTING.md#commits-and-pull-requests)). Doc map: [`CONTRIBUTING.md`](CONTRIBUTING.md#which-doc-is-for-whom).
- **The package owns `config.yaml`:** regenerated on every start, no raw-config escape hatch ([ADR 0004](docs/adr/0004-package-owned-config-and-policy.md)).
- **Digest pins** live in `images/*.Dockerfile`, not the manifest's `dockerTag` ([ADR 0006](docs/adr/0006-image-pinning.md)). Bump through [`UPDATING.md`](UPDATING.md), and keep `upstream.json` in step.
- **Never skip a Headscale minor version** ([ADR 0007](docs/adr/0007-upgrade-one-minor-at-a-time.md)).
- **i18n:** run `node scripts/i18n-extract.mjs` after changing an `i18n('…')` string ([`CONTRIBUTING.md`](CONTRIBUTING.md#tips)).
- **Never commit operator data or secrets**; use `example.com` ([ADR 0009](docs/adr/0009-no-operator-data-in-repo.md)). No notes, TODO or results files; findings go in commit messages.
- **Don't edit Start9's template workflows** ([ADR 0010](docs/adr/0010-ci-reusable-workflows-master.md)).
- **Why decisions were made:** [`docs/adr/`](docs/adr/).
