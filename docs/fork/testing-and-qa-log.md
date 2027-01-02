# Ongoing Testing, Security & QA Regression Log

Every phase on `ndeines/quire` requires:
1. Full workspace linting (`npm run lint --workspace=@thegetty/quire-cli` and `npm run lint --workspace=@thegetty/quire-11ty`).
2. Full automated unit & manifest test suites across both packages.
3. An independent **QA Regression Testing Session** exercising real scaffolded publications (both legacy and modern) end-to-end before opening a Pull Request.

---

## Automated Health Trajectory (Baseline → Phase 7)

| Milestone | CLI AVA Tests | 11ty AVA Tests | 11ty IIIF Manifest (`node:test`) | ESLint Status | `npm audit` Vulnerabilities |
| :--- | :---: | :---: | :---: | :--- | :--- |
| **Upstream Baseline** | 6 | 38 | 5 | ESLint 8 (EOL) | **29** *(2 Critical, 22 High, 4 Mod, 1 Low)* |
| **Phase 1–5 (PRs #1–#5)** | 34 | 42 | 5 | ESLint 8 (0 errors) | 29 *(unchanged; UX & feature focus)* |
| **Phase 6 (PR #6)** | 42 | 45 | 5 | ESLint 8 (0 errors) | 29 *(audited & triaged for E3/E4)* |
| **Phase 7 (PR #7)** | **57** | **48** | **5** | **ESLint 10 flat config (0 errors)** | **0** *(0 Critical, 0 High, 0 Mod, 0 Low across 949 pkgs)* |

---

## Phase-by-Phase QA Regression Summary

### Phases 1–5 QA Sessions (All PASS)
- **Phase 1 (PR #1)**: Verified all 11 baseline first-hour landmines fixed live (`quire new` spinners/card, `quire validate` 1-based lines + exit `1`, multi-year `localeCompare`, `image: ""`, ghost contributor, `presentation: grid` thumbnails, missing-image graceful placeholder, `quire epub` aligned download path, `quire pdf` exit `1` on missing browser, clean error formatting).
- **Phase 2 (PR #2)**: Verified all 4 archetypes (`blank`, `monograph`, `catalogue`, `demo`), `quire doctor`, `quire server`, `quire export`, and `quire add page` / `quire add artwork` end-to-end.
- **Phase 3 (PR #3)**: Verified `.quire-engine/` isolation (4 visible root files), `--eject` compatibility, `quire update` / `--check` / `--migrate`, `theme.yaml` web + PDF injection, and `outline.yaml` page ordering/hiding.
- **Phase 4 (PR #4) + Validation Study**: Verified zero-admin installers, `.devcontainer` config, `quire deploy` GitHub Actions generation, and live `quire studio` HTTP/API/UI workflows; followed by 4-persona re-test study and QA verification of all 5 P1 fixes (`a27ce05`).
- **Phase 5 (PR #5)**: Verified Studio image uploads, Figures/Catalogue/References CRUD, Book Info YAML comment preservation, `browser-detect.js` system Chrome/Edge resolution, and self-hosted `.woff2` `local_fonts` + print depth in `theme.yaml`.

### Phase 6 QA Session (PR #6 — 18 / 18 PASS)
- **Legacy migration safety**: Verified `quire update --migrate --dry-run` (0 files modified) and live `--migrate` archiving customized `_layouts/`, `_includes/`, `content/_computed/`, and `package.json` into `.quire-migration-backup/<timestamp>/` with clear warnings.
- **Legacy `config.yaml` resilience**: Verified an older book omitting `epub:` and `pdf:` sections builds Web, EPUB, and PDF cleanly via `DEFAULT_CONFIG` deep-merge.
- **Silent-failure & data-safety fixes**: Verified `quire info` preserves legacy plain-text `.quire` files read-only; `quire server` handles malformed `/%ZZ` URLs without crashing; Studio preserves `references.yaml` `short`/`sort_as` and contributor `full_name`/`role`; `QUIRE_DEBUG_LOG` empty-string handling verified; `local_fonts[].src` validated against `content/_assets/`.

### Phase 7 QA Session (PR #7 — 15 / 15 PASS, 0 FAIL)
*Branch: `phase-7-strategic-modernization` @ `11b2244` (prior to docs commit)*

| # | Area | Check | Verdict | Exact Evidence & Metrics |
| :---: | :--- | :--- | :---: | :--- |
| 1 | **E4** | `npm audit` (monorepo) | **PASS** | `found 0 vulnerabilities` across 949 packages (exit 0) |
| 2 | **E4** | ESLint 10 flat config (`@thegetty/quire-cli`) | **PASS** | ESLint `v10.17.0`; `packages/cli/eslint.config.js` active, `.eslintrc.cjs` removed; **0 errors** |
| 3 | **E4** | ESLint 10 flat config (`@thegetty/quire-11ty`) | **PASS** | `packages/11ty/eslint.config.js` (`neostandard`) active; **0 errors** |
| 4 | **E4** | Workspace automated test suites | **PASS** | CLI: **57 passed**; 11ty: **48 AVA passed** + **5 `node:test` passed** (0 failures) |
| 5 | **E3** | Legacy PDF/EPUB CLI deps removed | **PASS** | `pagedjs-cli` & `epubjs-cli` absent from `package.json` & `node_modules/`; `puppeteer-core@^26.3.0`, `pagedjs@0.4.3`, `fflate@^0.8.4` installed |
| 6 | **E3** | `quire export --formats web,epub,pdf` & `quire pdf --no-build --debug` | **PASS** | Exit 0, zero hangs on both full demo book (24 body + 1 cover pages) and catalogue book (13 pages) via System Chrome (`/usr/bin/google-chrome`) |
| 7 | **E3** | PDF artifact validation | **PASS** | Header `%PDF-1.4`, size **4.4 MB** (`4,650,928 B`) |
| 8 | **E3** | EPUB 3.0 OCF validation (`zipfile` + XML parser) | **PASS** | First ZIP entry `mimetype` with `ZIP_STORED` (`compress_type == 0`), exact payload `b'application/epub+zip'`, valid XML `META-INF/container.xml` & `ops/package.opf`, non-empty `<spine>` (`71` entries / `11` spine items on demo) |
| 9 | **E1** | `commands/pdf.js` decoupling | **PASS** | Zero dynamic imports of `_plugins/globalData/validator.js`; unified `loadProjectConfig()` from `project-info.js` |
| 10 | **E1** | `quire pdf --no-build` with `pdf:` omitted from `config.yaml` | **PASS** | Exit 0; generated `publication.pdf` (`92,148 B`) using canonical `DEFAULT_PDF_CONFIG` |
| 11 | **E1** | `quire pdf --no-build` with invalid `pdf: { filename: 12345 }` | **PASS** | Exit 1; clear error: `Invalid configuration in .../config.yaml: /pdf/filename must be string` |
| 12 | **E2** | Legacy Bulma 0.9 / `@import` book build | **PASS** | `sass >=1.77.0 <2.0.0` pinned; `quire export --formats web,epub,pdf` exit 0, 0 warnings (Web CSS `308.21 kB`, EPUB `5.2 MB`, Letter PDF `13 pp`) |
| 13 | **E2** | Modern CSS scaffolding (`quire new --modern-css`) | **PASS** | All 4 legacy entry `.scss` files (`application.scss`, `screen.scss`, `epub.scss`, `q-lightbox.scss`) replaced by `modern.css`, `epub.css`, `q-lightbox.css` |
| 14 | **E2** | Modern CSS `theme.yaml` customization + full Web/EPUB/PDF export | **PASS** | Exit 0, **0 Sass deprecation warnings**. Web CSS: **6.73 kB** (**97.8% smaller** than Bulma) with `--quire-accent-color: #1a5276`; EPUB: valid OCF3 with plain `epub.css`; PDF: `%PDF-1.4`, 10 pp, physical `/MediaBox [0 0 432 648]` (**6in × 9in** from `theme.yaml`) |
| 15 | **Hygiene** | Repository `git status` | **PASS** | Working tree clean |

#### Non-Blocking Follow-Ups Noted During Phase 7 QA
1. When scaffolding with `--modern-css`, unused starter `.scss` partials (e.g., `bulma-components.scss`, `variables.scss`) remain on disk even though they are never imported or compiled; a future cleanup can optionally remove them for an even tidier `styles/` directory.
2. Pre-existing non-fatal browser `pageerror`s appear in `quire pdf --debug` when interactive web scripts execute against the stripped `pdf.html` DOM (PDF rendering succeeds cleanly).
3. Pre-existing ESLint warnings (`30` in `packages/cli` mostly `sort-imports`, `3` fixable unused-disable comments in `packages/11ty`) can be swept in a future style-only cleanup PR.
