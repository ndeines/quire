# Quire Experimental Fork (`ndeines/quire`) — Engineering & Research Papertrail

This directory is the **living papertrail** for the `ndeines/quire` experimental fork of [`thegetty/quire`](https://github.com/thegetty/quire). It records **why** each phase was undertaken, **what** empirical user testing and code audits uncovered, **which** architectural tradeoffs were chosen, and **how** every change was verified against regressions.

---

## Core Experimental Goals

1. **Make the "First Hour" Succeed for Non-Developers**: Lower onboarding friction for Quire's primary audience—museum curators, university press editors, digital humanities librarians, and art book designers—without sacrificing Quire's archival plain-text Markdown/YAML foundation.
2. **Protect Long-Term Version Compatibility & Safe Upgradeability**: Scholarly publications must remain buildable and maintainable for years, even when heavily customized. Upgrades (`quire update`) must never silently delete author work or break legacy `config.yaml` / Sass books.
3. **Eliminate Silent Failures, Security Debt, and Architectural Drift**: Keep `npm audit` clean, replace abandoned 0.x/alpha export wrappers, enforce permanent CLI ↔ 11ty schema parity, and build a future-proof CSS path beyond Bulma 0.9 / Dart Sass `@import`.

---

## Papertrail Documents

| Document | Contents |
| :--- | :--- |
| **[UX Research & Validation Studies](./ux-research-and-validation.md)** | Initial 4-persona non-developer cohort study, hypothesis scorecard, 11 baseline landmines, and the post-Phase-4 validation re-test (`0/4 → 4/4` smooth completion) + 5 P1 bugs discovered. |
| **[Architecture, Longevity Audit & Decisions (ADRs)](./architecture-and-decisions.md)** | Empirical legacy-book "time-machine" audit, silent-failure & coupling audit, and Architecture Decision Records (**ADR-001** through **ADR-010**) including tradeoffs for Escalations **E1–E4** and Phase 8A–8C. |
| **[Testing, Security & QA Regression Log](./testing-and-qa-log.md)** | Ongoing metrics across Phases 1–8C: unit/manifest test counts (`127/127`), `npm audit` CVE reduction (`29 → 0`), ESLint 10 flat-config status, and per-phase QA pass/fail logs. |

---

## Phase-by-Phase History & Rationale

| Phase | PR | Rationale | Headline Changes | Verification Summary |
| :--- | :---: | :--- | :--- | :--- |
| **Phase 1** | [#1](https://github.com/ndeines/quire/pull/1) | Eliminate the 11 reproducible first-hour product crashes and misleading guardrails uncovered by the baseline 4-persona study. | `ora` spinners & `boxen` next-steps in `quire new`; trustworthy `quire validate` (1-based line numbers, colon hints, exit `1`, frontmatter/image checks, relaxed `objects.schema.json`); fixed 5 `11ty` crashes (`object-filters` multi-year `localeCompare`, empty `image: ""`, ghost contributors, `presentation: grid` thumbnails, missing-image placeholders); unified `quire pdf`/`epub` auto-build & output paths; eliminated 200-line `ExecaError` dumps and `quire info` `ENOENT`. | Phase 1 QA PASS; 0 baseline landmines remaining in CLI/11ty unit checks. |
| **Phase 2** | [#2](https://github.com/ndeines/quire/pull/2) | Make onboarding opinionated and eliminate manual demo-stripping surgery & 4-file sync burden. | Interactive 4-question `quire new` wizard + 4 archetypes (`blank`, `monograph`, `catalogue`, `demo`); `quire doctor` preflight diagnostics; `quire server` built-in `_site/` preview server (replacing Python); `quire export` one-command multi-format pipeline (`web,epub,pdf`); `quire add page` & `quire add artwork` atomic helpers. | Phase 2 QA PASS across all 4 archetypes and new CLI commands. |
| **Phase 3** | [#3](https://github.com/ndeines/quire/pull/3) | Decouple developer plumbing from the author's book folder so customization never traps a book on an old engine version. | Hidden `.quire-engine/` isolation (4 visible root items instead of 21–23, with `--eject` escape hatch); `quire update` (safe engine upgrade + `--check` + `--migrate`); upgrade-safe `content/_data/theme.yaml` (colors, typography, layout, print trim/bleed/margins); centralized `content/_data/outline.yaml` page ordering/visibility. | Phase 3 QA PASS; legacy root-ejected & `.quire-engine/` books both verified. |
| **Phase 4** | [#4](https://github.com/ndeines/quire/pull/4) | Remove the institutional IT install cliff (`sudo chown`, Admin PowerShell) and provide a visual plain-text companion UI. | Zero-admin install scripts (`scripts/install-quire.sh`, `scripts/install-quire.ps1`); one-click `.devcontainer` / GitHub Codespaces sandbox; `quire deploy` GitHub Pages workflow generator; `quire studio` local browser companion UI backed 100% by Markdown/YAML files. | Phase 4 QA PASS + **Validation Re-Test Study** (4/4 personas completed core workflows, 0 in-app drop-offs) + 5 P1 validation bugs fixed before merge. |
| **Phase 5** | [#5](https://github.com/ndeines/quire/pull/5) | Close the Priority-2 authoring, print-design, and PDF browser gaps surfaced by the validation cohort. | `quire studio` image uploads, Figures/Catalogue/References CRUD, expanded Book Info (publisher, ISBN, copyright, license, co-authors) preserving YAML comments; system Chrome/Edge/Chromium auto-detection for `quire pdf` (`browser-detect.js`); self-hosted `.woff2` `local_fonts` & print typography/color depth in `theme.yaml`. | Phase 5 QA PASS across Studio CRUD, browser detection, and print CSS. |
| **Phase 6** | [#6](https://github.com/ndeines/quire/pull/6) | Remediate structural longevity, silent-failure, and schema-drift risks discovered by deep static analysis and legacy-book migration stress testing. | Safe `quire update --migrate` backup archiving (`.quire-migration-backup/<timestamp>/`) & customization detection; `DEFAULT_CONFIG` deep-merge in `11ty` for legacy `config.yaml` resilience; fixed `await clean()` build races, floating PDF writes, `process.exit()` in plugins/libs, swallowed YAML parse errors, `quire info` `.quire` clobber bug, and 3 undeclared CLI deps (`ajv-formats`, `pdf-lib`, `which`); reconciled all 7 YAML schemas; consolidated duplicated helpers & pruned dead modules. | Phase 6 QA **18/18 PASS**; 42 CLI + 45 11ty AVA + 5 IIIF manifest tests green. |
| **Phase 7** | [#7](https://github.com/ndeines/quire/pull/7) | Execute the 4 escalated strategic modernizations (**E3, E4, E1, E2**) and establish this repository's experimental README & ongoing papertrail. | **E3**: Replaced unmaintained `pagedjs-cli` & `epubjs-cli` with in-repo `puppeteer-core` + `pagedjs@0.4.3` PDF runner and native `fflate` EPUB 3.0 packager.<br>**E4**: Resolved all remaining `npm audit` CVEs (`29 → 0`), upgraded `@11ty/eleventy` to `^3.2.0` & `jsdom` to `^31.3.0`, migrated both workspaces to ESLint 10 flat config (`@eslint/js` + `neostandard`).<br>**E1**: Unified `loadProjectConfig()` (removing `pdf.js` reach-through into 11ty internals) and added permanent CLI ↔ 11ty contract parity CI tests.<br>**E2 (Option C)**: Pinned `sass >=1.77.0 <2.0.0` to protect legacy `@import`/Bulma 0.9 books AND added opt-in Bulma-free CSS-variables starter theme (`quire new --modern-css`, 97.8% smaller Web CSS, zero Sass deprecations). | Phase 7 QA **15/15 PASS**; `npm audit` **0 vulnerabilities**; 57 CLI + 48 11ty AVA + 5 IIIF manifest = **110 tests passing**, 0 ESLint 10 errors. |
| **Phase 8A** | [#8](https://github.com/ndeines/quire/pull/8) | Remediate all **P0 security, data-corruption, crash, and performance bugs** uncovered by the Post-Phase-7 Dual-Panel UX (Wave 3) & Experienced Developer DX (Wave 1) study. | Hardened `quire studio` (`resolveSafeImagePath`/`resolveSafeCatalogueEntryPath` traversal blocks, loopback `Host` + port-exact `Origin` checks, sandboxed SVG CSP, `Buffer.concat` UTF-8 decoding, `os.tmpdir()` isolated validation); eliminated 60s HTTP keep-alive hang in `paged.js` (`closeAllConnections`); rewrote `split.js` via `copyPages()` (cutting 11 split PDFs from ~51.2 MB → 3.96 MB); preserved `--modern-css` & auto-backed up custom `.quire-engine/` edits in `quire update`; fixed `__dirname` ESM crash + unquoted `execa` in `lib/quire/index.js` & tightened CLI ESLint to `globals.nodeBuiltin`; HTML-escaped `dublin-core.js` `<meta>` tags; aligned root `README.md` with zero-admin fork usage. | Phase 8A QA **7/7 PASS**; `npm audit` **0 vulnerabilities**; 64 CLI + 49 11ty AVA + 5 IIIF manifest = **118 tests passing**, 0 ESLint 10 errors. |
| **Phase 8B + 8C** | *(PR #9)* | Resolve all **P1 EPUBCheck/prepress & `--modern-css` cascade defects (8B)**, add **upgrade-safe developer extensibility in `.quire-engine/` + contributor CI/DX (8C)**, and make fork vs. upstream README/installer guidance unmistakable. | **8B**: Eliminated 6.6 MB `.eot`/unused starter font bloat in EPUBs (blank modern EPUB `14.5 KB`), fixed SVG `<symbol>` sprite wipe, stripped `<style>`/`<script>` & normalized `<objects-catalog>`, omitted missing OPF assets & synthesized fallback `nav.xhtml`, fixed PDF anchors/ampersands/UTF-8 `<meta charset>`/split covers; wrapped `modern.css` in `@layer quire-base`, deleted all nested `.scss` partials, wired `--quire-print-base-font-size` & `object-card.webc` CSS vars, added Studio `zoom`/`short`/`sort_as`, `quire server --no-open`, and `.devcontainer` `yaml.schemas`; updated `README.md`, `packages/cli/README.md`, and zero-admin installers to clearly distinguish `ndeines/quire` from upstream Getty releases.<br>**8C**: Added project-root `quire.config.js` hook, layered `_layouts/` & `_includes/` overrides, `content/_computed/` overlay (fixing the engine disconnect landmine), `custom.js` Vite import wiring, `quire eject` (`--dry-run`, `--force`), root `npm run lint` & `npm run test:unit`, `.github/workflows/ci.yml`, and `Command.js`/`main.js` `{ choices }` & `alias` fixes (removing dead `commands/version.js`). | Phase 8B+8C QA **15/15 PASS** *(14/15 initial + `pdf.liquid` UTF-8 meta fix re-verified)*; `npm audit` **0 vulnerabilities**; 70 CLI + 52 11ty AVA + 5 IIIF manifest = **127 tests passing**, 0 ESLint 10 errors. |

---

## Experimental CLI Commands Added in This Fork

In addition to upstream `new`, `preview`, `build`, `pdf`, `epub`, `clean`, `validate`, and `info`, this fork introduces:

| Command / Flag | Purpose |
| :--- | :--- |
| `quire new --template <blank\|monograph\|catalogue\|demo>` | Start from an opinionated book archetype instead of dissecting the full demo. |
| `quire new --modern-css` | Scaffold with the Bulma-free, zero-Sass CSS-variables theme (`modern.css`, `epub.css`, `q-lightbox.css`). |
| `quire studio` | Launch a local browser authoring companion backed 100% by plain-text Markdown and YAML (`--no-open`). |
| `quire doctor` | Check Node, Git, PDF browser availability, and current publication health in plain English. |
| `quire export` | Validate and build Web, EPUB, and PDF in one cohesive command without wiping prior formats. |
| `quire add page` / `quire add artwork` | Safely scaffold a new page or atomically sync image + `figures.yaml` + `objects.yaml` + entry page. |
| `quire update [--check\|--migrate\|--dry-run]` | Upgrade `.quire-engine/` safely while preserving `content/`, `theme.yaml`, `outline.yaml`, and archiving migrated legacy customizations. |
| `quire eject [--dry-run\|--force]` | Promote a decoupled `.quire-engine/` project to full project-root ownership while preserving existing project-root layout/include overrides. |
| `quire server` | Serve built `_site/` locally without needing Python or third-party HTTP servers (`--no-open`). |
| `quire deploy` | Generate a pre-wired GitHub Pages workflow matching the repository's active Git branch and `.devcontainer` with `yaml.schemas`. |

---

## How Future Developers Should Extend This Papertrail

When starting a new phase or experiment on this fork:
1. **Before coding**: Document the motivating hypothesis, user observation, or audit finding in a new section of `ux-research-and-validation.md` or `architecture-and-decisions.md` (add an ADR if changing conventions, schemas, dependencies, or topology).
2. **During implementation**: Prefer atomic commits per milestone (`feat(...)`, `fix(...)`, `chore(...)`) and keep backward compatibility for existing books as a first-class invariant.
3. **Before merging a PR**: Run a dedicated QA regression pass covering both legacy and modern projects, append the exact test/lint/audit counts and Pass/Fail table to `testing-and-qa-log.md`, and add a row to the Phase Ledger above.
