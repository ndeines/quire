# Architecture, Longevity Audit & Decision Records (ADRs)

This document captures the technical architecture decisions made across Phases 3–7 of `ndeines/quire`, the Phase 6 longevity and silent-failure code audit findings, and the explicit tradeoff analyses behind Strategic Escalations **E1–E4**.

---

## Part 1: Phase 6 Longevity & Silent-Failure Audit Summary

Following Phase 5, we ran two targeted analyses across the full repository (`packages/cli`, `packages/11ty`, `quire-starter-default`, and `npm audit`):
1. **Longevity & Version-Compatibility Analysis** (including an empirical "time-machine" test upgrading an authentic pre-`1.0.0-rc.8` root-ejected book with customized `_layouts/`, `_includes/`, `content/_computed/`, and an older `config.yaml`).
2. **Architectural & Silent-Failure Code Audit** (mapping async races, swallowed errors, `process.exit()` traps, schema drift, duplication, and dead code).

### Key Empirical Findings & Phase 6 Remediations (PR #6 `c7bd948`)

| Finding | Risk Before Phase 6 | Remediation Shipped in Phase 6 |
| :--- | :--- | :--- |
| **`quire update --migrate` customization loss** | `fs.removeSync()` permanently deleted author-customized legacy `_layouts/`, `_includes/`, `_plugins/`, `content/_computed/`, and root `package.json` with exit `0`. | Added automatic timestamped archiving (`.quire-migration-backup/<timestamp>/`), customization detection warnings, and `--dry-run` preview. |
| **Legacy `config.yaml` crashes on upgrade** | Upgrading `.quire-engine/` on an older `config.yaml` missing `epub:` or `pdf:` crashed Eleventy at plugin load. | Added `DEFAULT_CONFIG` + `mergeConfigDefaults()` in `packages/11ty/_plugins/globalData/defaults.js` so legacy books safely inherit new sections. |
| **5 unawaited `clean()` build races** | `build`, `pdf`, `epub`, `server`, and `export` called async `clean()` without `await` right before `cli.build()`, racing `del` against Eleventy writes. | Awaited `clean()` across all 5 commands and removed no-op `process.cwd(projectRoot)` calls. |
| **Floating async PDF writes & `process.exit()` in plugins** | `pdf/transform.js` invoked `writeOutput()` unawaited; `globalData` and `epub` plugins called `process.exit(1)`, killing `quire preview` and test runners; `parser.js` swallowed YAML syntax errors. | Awaited PDF output writes, propagated write/parse errors cleanly, replaced library/plugin `process.exit()` with typed errors caught at command boundaries, fixed `validator.js` error message formatting and `image/transformer.js` WriteStream completion. |
| **Destructive `quire info` error handler** | Read-only `quire info` overwrote `.quire` with `{"cli":"<=1.0.0.rc-7"}` on any read/parse error and printed `starter undefined`. | Made `quire info` strictly read-only, supporting both JSON and legacy plain-text `.quire` files. |
| **3 undeclared CLI runtime deps & tight Node pin** | `ajv-formats`, `pdf-lib`, and `which` were imported in `packages/cli/src/` without being listed in `packages/cli/package.json`; `engines.node` pinned patch `>=22.23.4`. | Declared all 3 dependencies explicitly in `packages/cli/package.json` and relaxed `engines.node` to `>=22.0.0`. |
| **7-file CLI ↔ 11ty schema drift & Studio data loss** | CLI schemas rejected valid 11ty features (`video`/`vimeo`, `object_filters: false`, `bio`/`initials` bylines, `full_name`) while Studio stripped `short`/`sort_as` on references and `full_name`/`role` on contributors; `archetypes.js` wrote `"keywords"` instead of `"keyword"`. | Reconciled all 7 CLI schemas with 11ty runtime behavior, preserved all fields in Studio CRUD, extracted shared helpers (`_lib/sass`, `validators/project.js`, `lib/http/static.js`, `project-info.js`), and pruned dead modules (`lib/i18n/`, `lib/reporter/`, unused deps). |

---

## Part 2: Architecture Decision Records (ADRs)

### ADR-001: Engine Decoupling via `.quire-engine/` (Phase 3)
- **Context**: Upstream Quire copies ~20 Eleventy/Vite engineering files and `node_modules` directly into every publication root, intimidating non-developers and making updates require manual 20-file copy-paste.
- **Decision**: Install `@thegetty/quire-11ty` inside a hidden `.quire-engine/` folder by default while keeping `content/` clean at project root. Preserve `--eject` and legacy root-ejected auto-detection in `paths.js` so existing upstream books remain 100% compatible.
- **Consequences**: Book roots drop from 21–23 items to 4; `quire update` becomes a single safe command. Legacy books can stay root-ejected indefinitely or migrate safely with backup archiving.

### ADR-002: Declarative `theme.yaml` & `outline.yaml` Layers (Phases 3–5)
- **Context**: Re-skinning a book required editing 35 SCSS files with `!default` / `@if` logic, and reordering pages required editing `order:` integers across every Markdown file.
- **Decision**: Introduce optional, upgrade-safe `content/_data/theme.yaml` (emitted via `theme-styles.js` into both web `<style>` and `pdf.css`, including self-hosted `.woff2` `local_fonts` and `@page` print trim/bleed/margins) and optional `content/_data/outline.yaml`.
- **Consequences**: Zero breaking changes for books using traditional `order:` frontmatter or custom SCSS; non-developers can customize visual design and book order in flat YAML or visually in `quire studio`.

### ADR-003: File-Backed Local `quire studio` Companion (Phases 4–5)
- **Context**: Non-developers wanted visual forms for metadata, artworks, figures, references, theme swatches, and live preview without abandoning plain-text archival longevity.
- **Decision**: Build a zero-database local HTTP server (`packages/cli/src/lib/studio/server.js`) that reads and writes standard Quire Markdown/YAML files directly on disk while preserving YAML comments and running `quire validate` / `quire export` underneath.
- **Consequences**: No proprietary database or cloud lock-in; authors can switch freely between `quire studio`, VS Code, and Git at any time.

### ADR-004 (E3): Replace `pagedjs-cli` & `epubjs-cli` with In-Repo Pipelines (Phase 7)
- **Context**: `pagedjs-cli@0.4.3` pinned Puppeteer 20 / Chrome 115 (2023) and `epubjs-cli@0.2.4` pulled `epubjs@0.5.0-alpha.3` + `jsdom@24`, together driving the majority of High/Critical `npm audit` CVEs and broken browser downloads.
- **Decision**:
  - Replace `pagedjs-cli` with an in-repo runner (`packages/cli/src/lib/pdf/paged.js`) using `puppeteer-core@^26.3.0`, pinned `pagedjs@0.4.3` browser polyfill, an ephemeral loopback HTTP server (`createStaticServer` — eliminating `file://` CORS issues), and our existing `detectPdfBrowser()` system Chrome/Edge/Chromium auto-detection. *(Note: `pagedjs@0.5.0` was tested and rejected due to an upstream `Layout.addOverflowNodes` TypeError on Quire's print CSS; `0.4.3` is exact-pinned and pure browser JS with zero Node CVEs.)*
  - Replace `epubjs-cli` with a native standards-compliant EPUB 3.0 packager (`packages/cli/src/lib/epub/packager.js`) powered by zero-dependency `fflate@^0.8.4`, writing `mimetype` as an uncompressed (`level: 0`) first ZIP entry per OCF 3.2 alongside valid `META-INF/container.xml` and `ops/package.opf`.
- **Tradeoffs**: We maintain ~340 lines of EPUB packaging and ~190 lines of Paged.js orchestration in-repo, but eliminated **287 transitive packages** and the entire abandoned Puppeteer 20 / alpha `epubjs` vulnerability cluster with zero author-facing breaking changes.

### ADR-005 (E4): Security CVE Resolution & ESLint 10 Flat Config (Phase 7)
- **Context**: Even after E3, 19 `npm audit` vulnerabilities remained (including Critical `tar`, High `posthtml`/`domutils` from `@11ty/eleventy <=3.1.2`, High `parse5`/`nanoid`/`picomatch`/`underscore`), and both workspaces ran EOL `eslint@^8.57.1`.
- **Decision**:
  - Lift `@11ty/eleventy` to `^3.2.0` (which replaces vulnerable `posthtml` with `@11ty/posthtml-core` + `htmlparser2@^11`), remove unused `@11ty/eleventy-upgrade-help`, and upgrade `jsdom` to `^31.3.0`.
  - Upgrade both workspaces to **ESLint 10 (`^10.0.0`) flat config**: migrate `packages/cli/.eslintrc.cjs` → `packages/cli/eslint.config.js` (`@eslint/js` + `globals`) and migrate `packages/11ty/eslint.config.js` from `FlatCompat`/`eslint-config-standard` → pure flat-config `neostandard` (removing `@eslint/eslintrc` and vulnerable `ajv@6`).
  - Add narrow, version-scoped root `overrides` (`tar`, `underscore`, `picomatch`, `nanoid`, `parse5`, `i18next`) for transitive dependencies whose upstream parents had not yet bumped, while deferring breaking major upgrades (`@iiif/*` v4, `@11ty/eleventy-plugin-vite` v8) for a future focused phase.
- **Consequences**: `npm audit` dropped from **29 vulnerabilities (2 Critical, 22 High) → 0 vulnerabilities** across 949 packages, with ESLint 10 passing with 0 errors and all 110 automated tests green.

### ADR-006 (E1): Permanent CLI ↔ 11ty Schema & Contract Parity (Phase 7)
- **Context**: `packages/cli` and `packages/11ty` previously maintained unverified duplicate schemas/defaults, and `commands/pdf.js` dynamically imported `eleventyRoot/_plugins/globalData/validator.js` across package boundaries.
- **Options Considered**:
  - *Option A*: Add a 3rd workspace package (`packages/core` / `@thegetty/quire-schemas`). Cleanest import graph, but changes npm release/publish topology to 3 packages and complicates upstream comparison.
  - *Option B (Selected)*: Preserve the 2-package monorepo topology, unify CLI config loading + validation + PDF defaults in `packages/cli/src/lib/quire/project-info.js` (`loadProjectConfig()` + `DEFAULT_PDF_CONFIG`, used by both `quire pdf` and `quire export`), remove the dynamic `_plugins/globalData/validator.js` import from `commands/pdf.js`, and lock in permanent automated cross-package contract parity via `packages/cli/_tests/phase7-e1-schema-parity.test.js`.
- **Consequences**: Zero publishing topology churn, offline CLI operation preserved, and any future schema/default/enum/engine-dir drift between `packages/cli` and `packages/11ty` immediately fails CI.

### ADR-007 (E2 Option C): Dual-Era Styling — Legacy Sass `<2.0.0` Pin + Bulma-Free CSS-Variables Theme (Phase 7)
- **Context**: `quire-starter-default` contains 75+ legacy Sass `@import`, Bulma 0.9, and `darken()`/`lighten()` usages that Dart Sass 2.0/3.0 will break. A big-bang upgrade to Bulma 1.0 / `@use` would break every existing Quire book's custom stylesheets, while doing nothing leaves Quire permanently trapped on a 2021 Bulma 0.9 stack.
- **Decision (Option C — Dual-Era Strategy)**:
  1. Explicitly pin `"sass": ">=1.77.0 <2.0.0"` in `packages/11ty/package.json` so all legacy `@import` / Bulma 0.9 books keep building cleanly for years.
  2. Add native plain-CSS (zero-Sass) detection across `packages/11ty` (`pdf/write.js` checks `styles/modern.css`; `epub/index.js` checks `styles/epub.css`; `lightbox/styles.js` checks `components/q-lightbox.css`), falling back seamlessly to `.scss` for legacy books.
  3. Ship an opt-in modern, Bulma-free, zero-Sass CSS-variables starter theme via `quire new --modern-css` (`packages/cli/src/lib/quire/modern-theme.js`), aligned 1:1 with `theme.yaml` `--quire-*` custom properties across Web, EPUB, and Paged.js PDF.
- **Consequences**: 100% backward compatibility for existing books, while `--modern-css` projects compile with **zero Sass invocation**, **zero deprecation warnings**, and a **97.8% smaller Web CSS bundle** (6.73 kB vs. 308.21 kB Bulma).

### ADR-008: Phase 8A Security Hardening, PDF Keep-Alive & Split-PDF Deduplication
- **Context**: The Post-Phase-7 Experienced Developer DX Panel empirically reproduced six P0 defects: Studio path-traversal file copy/delete & chunked UTF-8 corruption, a 60-second HTTP/1.1 keep-alive socket stall during Paged.js server shutdown, 98.3% full-book XObject bloat in split chapter PDFs, `quire update` overwriting `--modern-css` `application/index.js` imports (and silently discarding edits inside `.quire-engine/`), an ESM `ReferenceError: __dirname is not defined` crash on relative local starters, and unescaped `<meta content>` attributes in `dublin-core.js`.
- **Decision**:
  1. Enforce strict path containment (`resolveSafeImagePath`, `resolveSafeCatalogueEntryPath`), loopback `Host` & port-exact `Origin` guards, sandboxed SVG CSP (`default-src 'none'; sandbox`), raw-byte `Buffer.concat()` UTF-8 JSON body decoding, and per-request `os.tmpdir()` validation in `packages/cli/src/lib/studio/server.js`.
  2. Set `server.keepAliveTimeout = 0` and call `server.closeAllConnections?.()` in `packages/cli/src/lib/pdf/paged.js`, and rewrite `packages/cli/src/lib/pdf/split.js` from `pdfDoc.copy() + removePage()` to `PDFDocument.create() + copyPages()`.
  3. Detect modern-CSS projects during `syncEngineAssets()` so `quire update` re-applies `modern.css` imports automatically; detect and back up locally modified/added `.quire-engine/` files before decoupled swaps; replace `__dirname` with `cwd()` in `resolveStarterPath()` and tighten CLI ESLint 10 to `globals.nodeBuiltin`; HTML-escape all attributes in `dublin-core.js`.
- **Consequences**: Full demo EPUB + 2× Paged.js + 11 split PDFs now finish in **~6.5s** (eliminating the 60s hang), combined split PDFs shrink from **~51.2 MB → 3.96 MB** (79%–99% reduction per chapter), Studio local-host attack surfaces are closed, and `--modern-css` projects survive `quire update` cleanly.

---

## Part 3: Open Phase 8B–8D Backlog (Post-Dual-Panel Roadmap)

Captured here for ongoing continuity as next evaluation milestones:
- **Phase 8B (`--modern-css`, EPUBCheck & Prepress Polish)**: Stop copying obsolete `.eot`/unused starter fonts & `index.scss` into EPUBs (5 MB → ~100 KB, fixing 13 EPUBCheck errors); fix `modern.css` `:root` cascade vs. `theme.yaml`, print `base_font_size`, catalogue `.quire-contents-list.grid`/`.side-by-side` rules, and leftover `.scss` partials; fix `pdf/transform.js` broken anchors & split-cover date/logo; Studio UI parity (`short`/`sort_as`, `zoom`, `quire server --no-open`, generated `.devcontainer` `yaml.schemas`).
- **Phase 8C (Developer Extensibility & Contributor DX)**: Add upgrade-safe `.quire-engine/` extension hooks (project-root `quire.config.js`, layered `_layouts/`/`_includes/`, `quire eject`); fix `content/_computed/` landmine & wire `custom.js`; add root `npm run lint` / fast workspace test script, GitHub Actions PR CI, and `Command.js`/`main.js` `{ choices }` cleanup.
- **Phase 8D (IIIF 3.0 Compliance & Standalone Package CVEs)**: Fix IIIF 3.0 manifest schema bugs (`@id`, nested `behavior`, `transformer.js` crop coords, `.JPG` tiler case sensitivity), re-enable skipped AJV IIIF manifest tests, and evaluate resolving the 4 standalone `.quire-engine/` WebC transitive CVEs.
