# Ongoing Testing, Security & QA Regression Log

Every phase on `ndeines/quire` requires:
1. Full workspace linting (`npm run lint --workspace=@thegetty/quire-cli` and `npm run lint --workspace=@thegetty/quire-11ty`).
2. Full automated unit & manifest test suites across both packages.
3. An independent **QA Regression Testing Session** exercising real scaffolded publications (both legacy and modern) end-to-end before opening a Pull Request.

---

## Automated Health Trajectory (Baseline → Phase 8D)

| Milestone | CLI AVA Tests | 11ty AVA Tests | 11ty IIIF Manifest (`node:test`) | ESLint Status | `npm audit` Vulnerabilities |
| :--- | :---: | :---: | :---: | :--- | :--- |
| **Upstream Baseline** | 6 | 38 | 5 | ESLint 8 (EOL) | **29** *(2 Critical, 22 High, 4 Mod, 1 Low)* |
| **Phase 1–5 (PRs #1–#5)** | 34 | 42 | 5 | ESLint 8 (0 errors) | 29 *(unchanged; UX & feature focus)* |
| **Phase 6 (PR #6)** | 42 | 45 | 5 | ESLint 8 (0 errors) | 29 *(audited & triaged for E3/E4)* |
| **Phase 7 (PR #7)** | 57 | 48 | 5 | ESLint 10 flat config (0 errors) | 0 *(monorepo)* |
| **Phase 8A (PR #8)** | 64 | 49 | 5 | ESLint 10 (`globals.nodeBuiltin`, 0 errors) | 0 *(monorepo)* |
| **Phase 8B + 8C (PR #9)** | 70 | 52 | 5 | ESLint 10 + Root CI `npm run lint` (0 errors) | 0 *(monorepo)* |
| **Phase 8D + Deploy (PR #10)** | **76** | **56** | **11** *(+6 AJV IIIF 3.0)* | **ESLint 10 + Root CI (0 errors)** | **0** *(monorepo **AND** standalone `.quire-engine/`)* |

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
*Branch: `phase-7-strategic-modernization` @ `11b2244` (merged in `5c55c50`)*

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

### Phase 8A QA Session (PR #8 — 7 / 7 PASS, 0 FAIL)
*Branch: `phase-8a-p0-security-and-perf` @ `79152da`*

| # | Area | Check | Verdict | Exact Evidence & Metrics |
| :---: | :--- | :--- | :---: | :--- |
| 1 | **Toolchain** | `npm audit`, ESLint 10 (`globals.nodeBuiltin`), workspace tests | **PASS** | `0` vulnerabilities; **0 lint errors** in CLI & 11ty; **64/64 CLI AVA** + **49/49 11ty AVA** + **5/5 IIIF manifest** = **118 tests passing** |
| 2 | **P0-1 Studio** | Path traversal, Origin, Host, SVG CSP & UTF-8 live HTTP tests | **PASS** | `POST /api/objects` traversal → **HTTP 400** (0 files copied); cross-port `Origin` → **HTTP 403**; non-loopback `Host` → **HTTP 403**; `.svg` served with `CSP: default-src 'none'; sandbox` + `nosniff`; chunked multi-byte UTF-8 persisted intact |
| 3 | **P0-2 & P0-3 PDF** | Live `demo` `quire export` timing & 11 split chapter PDF sizes | **PASS** | Total export **25.51s** (~19.0s build + **~6.5s** for EPUB + 2× Chrome Paged.js + 11 split PDFs — **zero 60s hang**). Combined 11 split PDFs: **3.96 MB** (vs. ~51.16 MB pre-fix; **78.95%–99.16% smaller per chapter**, e.g. `publication-contents.pdf` `58.5 KB`, `publication-bibliography.pdf` `73.1 KB`) |
| 4 | **P0-4 Update** | `quire update` on `--modern-css` & custom `.quire-engine/` backup | **PASS** | `application/index.js` preserved `modern.css` (0 `.scss` imports, `quire build` exit `0`, 6.73 kB CSS); custom `.quire-engine/_layouts/custom-museum.liquid` auto-backed up to `.quire-migration-backup/<timestamp>/.quire-engine/` |
| 5 | **P0-5 ESM** | Relative local starter path (`../refs/quire-starter-default`) | **PASS** | `quire new` exited `0` with zero `ReferenceError: __dirname is not defined` |
| 6 | **P0-6 Meta** | Title with `"` + `<` + `&` in `dublin-core.js` | **PASS** | `quire build` exited `0` (zero Vite `parse5` error); `_site/index.html` emits properly escaped `content="Arts &amp; &quot;Crafts&quot;: &lt;Modern&gt; Publishing"` |
| 7 | **P0-7 Hygiene** | Root `README.md` zero-admin instructions & clean `git status` | **PASS** | Upstream `sudo chown` / Admin PowerShell instructions removed; working tree clean |

### Phase 8B + 8C QA Session (PR #9 — 15 / 15 PASS, 0 FAIL)
*Branch: `phase-8bc-modern-css-epub-and-dx` @ `9aece3e` (14/15 initial pass + `pdf.liquid` `<meta charset="utf-8" />` fix re-verified live)*

| # | Area | Check | Verdict | Exact Evidence & Metrics |
| :---: | :--- | :--- | :---: | :--- |
| 1 | **CI & Audit** | Root `npm run lint`, `npm run test:unit`, `npm audit --audit-level=high` | **PASS** | 0 lint errors; **127/127 tests passing** (**70** CLI AVA + **52** 11ty AVA + **5** IIIF manifest); `0` vulnerabilities |
| 2 | **CLI DX** | `quire --help`, `quire pdf --lib bogus`, `quire server --help` | **PASS** | `eject` listed; dead `version` subcommand removed; `quire pdf --lib bogus` exits `1` (`Allowed choices are pagedjs, prince.`); `quire server --help` exposes `--no-open` |
| 3 | **8B EPUB Size** | Font bloat elimination on `--modern-css` demo & blank books | **PASS** | **0 bytes** of unused starter fonts bundled (`6.6 MB` under `content/_assets/fonts/` excluded); blank `--modern-css` EPUB = **`14,841 B` (`14.5 KB`)** |
| 4 | **8B EPUB OCF3** | ZIP & OPF integrity (`fflate`) + XHTML cleanup | **PASS** | `0` `.eot`, `0` `.scss`; `mimetype` first & uncompressed (`application/epub+zip`); `31/31` OPF `<item href>` entries present under `ops/`; `0` literal `unknown` accessibility values; `properties="svg nav"` verified; `11/11` XHTML files have 0 `<style>`, 0 `<script>`, 0 `<objects-catalog>`; SVG `<symbol>` sprite preserved on `page-02_pdf-epub-copyright.xhtml` |
| 5 | **8B PDF Prepress** | `_site/pdf.html` & `_site/pdf-covers.html` anchors, escaping, UTF-8 | **PASS** | `0` `&amp;amp;` double-escapes; `mailto:`, `tel:`, `#local-section`, and `href=""` preserved untouched while `/intro/` → `#page-intro`; `<meta charset="utf-8" />` present in BOTH `_site/pdf.html` (fixed in `9aece3e` & re-verified live) and `_site/pdf-covers.html` |
| 6 | **8B Modern CSS** | Zero leftover `.scss` partials & `@layer quire-base` | **PASS** | `0` `.scss`/`.sass` files under `content/_assets/styles/` or `content/_assets/fonts/`; `modern.css` wrapped in `@layer quire-base` |
| 7 | **8B Theme Cascade** | `theme.yaml` palette & `print.base_font_size` override | **PASS** | `quire validate` exit `0`; `_site/index.html` emits `--quire-accent-color: #8b3a2b` & `--quire-background-color: #f4efe6`; `_site/pdf.css` emits `--quire-print-base-font-size: 9.5pt` and `html, body { font-size: 9.5pt; }` |
| 8 | **8B Schemas & Studio** | `quire deploy --devcontainer` `yaml.schemas` & Studio UI fields | **PASS** | `.devcontainer/devcontainer.json` & `.vscode/settings.json` wire all 7 `yaml.schemas` (`publication`, `config`, `figures`, `objects`, `outline`, `references`, `theme`); Studio `ui.html` exposes `fig-zoom`, `ref-short`, `ref-sort-as` |
| 9 | **8B Fork Clarity** | Root `README.md`, `packages/cli/README.md`, `scripts/install-quire.{sh,ps1}` | **PASS** | Unmistakable `ndeines/quire` experimental fork vs. Getty upstream `@thegetty/quire-cli` distinction; zero `sudo chown` or Admin PowerShell steps; `-v, --version` and `eject` documented |
| 10 | **8C Extensibility** | Live decoupled `.quire-engine/` build with all 5 hooks | **PASS** | Single `quire build` exit `0` rendered `quire.config.js` shortcode (`PHASE8C-SHORTCODE-OK`), project-root `_layouts/custom-exhibition.liquid` (`PHASE8C-LAYOUT-OVERRIDE-OK`), project-root `_includes/custom-banner.liquid` (`PHASE8C-INCLUDE-OVERRIDE-OK`), project-root `content/_computed/projectMeta.js` (`PHASE8C-COMPUTED-OK`) with engine `eleventyComputed.js` canonical URL still intact, and `content/_assets/javascript/custom.js` bundled into `_site/_assets/index-*.js` (`PHASE8C-CUSTOM-JS-OK`) |
| 11 | **8C `quire eject`** | `--dry-run`, live promotion, override preservation, ejected rebuild | **PASS** | `--dry-run` left `.quire-engine/` untouched (`29` promoted, `3` preserved); live `quire eject` removed `.quire-engine/`, promoted engine + `content/_computed/eleventyComputed.js`, preserved all custom `_layouts/`/`_includes/`/`_computed/`/`quire.config.js`, set `"ejected": true` in `.quire`; clean rebuild exited `0` with all 5 markers intact; repeat `quire eject` cleanly reported already ejected |
| 12 | **Hygiene** | Repository `git status` | **PASS** | Working tree clean on `phase-8bc-modern-css-epub-and-dx` |

### Phase 8D + Deploy Hardening QA Session (PR #10 — 8 / 8 PASS, 0 FAIL)
*Branch: `phase-8d-iiif-polish-and-deploy` @ `2c46eb2` (5/8 initial pass; 4 concrete defects fixed in `2c46eb2` and re-verified live)*

| # | Area | Check | Verdict | Exact Evidence & Metrics |
| :---: | :--- | :--- | :---: | :--- |
| 1 | **CI & IIIF 3.0 AJV** | Root `npm run lint`, `npm run test:unit`, `npm audit --audit-level=high` | **PASS** | `0` lint errors; **143/143 tests passing** (**76** CLI AVA + **56** 11ty AVA + **11** IIIF manifest including **6/6 newly enabled AJV IIIF 3.0 schema tests**); `0` vulnerabilities |
| 2 | **Standalone CVEs** | `npm --prefix .quire-engine audit --audit-level=high` on newly scaffolded book | **PASS** | Exit `0`, **`found 0 vulnerabilities`** (resolving the 4 High WebC transitive CVEs via `packages/11ty/package.json` `overrides`) |
| 3 | **Deploy Workflows** | `quire deploy --all`, TOML validity, pinned-engine `QUIRE_PUBLICATION_URL` subpath build | **PASS** | `deploy.yml` & `netlify.toml` have zero `@thegetty/quire-cli` refs; `netlify.toml` parses cleanly via Python `tomllib`; live pinned-engine build with `QUIRE_PUBLICATION_URL="https://ndeines.github.io/gallery/edition-1/"` exited `0`, created `_site/.nojekyll`, left `publication.yaml` untouched, and rewrote canonical + asset links to `/gallery/edition-1/` |
| 4 | **Extensibility & Eject** | Custom `_layouts/` in `quire validate`, function `eleventyComputed.js`, WebC override, post-eject rebuild | **PASS** | `quire validate` exit `0`; decoupled build rendered `FUNC-COMPUTED-*` + `data-qa-override="custom-webc-card"`; live `quire eject` merged `eleventyComputed.js`; post-eject clean `quire build` exited `0` with WebC basename deduplication intact (`POST_EJECT_WEBC_OK`) |
| 5 | **Prepress & `--author`** | Zero blank PDF Page 1, split-cover date, PDF script strip, EPUB TOC `RSC-005`, `demo --author` | **PASS** | `_site/pdf.html` has `0` `<script>` tags; `_site/pdf-covers.html` has `0` literal `DD Mon. YYYY`; EPUB TOC has `0` `<div>` inside `<nav epub:type="toc"> <a>`; PDF rendered **34 pages** (down from 35) with Page 1 confirmed non-blank cover (`hasXObj=true`, `hasFont=true`); `applyArchetype` applies `--author` on `demo` |
| 6 | **Studio Security & UI** | SVG sandbox CSP on `/preview/` & `/_assets/`, `PUT /api/references` clear | **PASS** | Both `/preview/_assets/test.svg` and `/_assets/test.svg` returned `CSP: default-src 'none'; sandbox` + `X-Content-Type-Options: nosniff`; `PUT /api/references` with `short: ""` / `sort_as: ""` removed both keys cleanly |
| 7 | **Update Safety** | Committed `.quire-engine/` edit detection & backup on `quire update` | **PASS** | Detected committed edit to `.quire-engine/_layouts/page.liquid` and archived verbatim to `.quire-migration-backup/<timestamp>/.quire-engine/` |
| 8 | **Hygiene** | Repository `git status` | **PASS** | Working tree clean |

### Phase 9A Design System Parity QA Session (PR #11 — 6 / 6 PASS, 0 FAIL)
*Branch: `phase-9a-modern-css-design-system` (plus post-QA 1-line `@media screen` scoping fix for dark-mode `Ctrl+P` link contrast)*

| # | Area | Check | Verdict | Exact Evidence & Metrics |
| :---: | :--- | :--- | :---: | :--- |
| 1 | **CI & Audit** | Root `npm run lint`, `npm run test:unit`, `npm audit --audit-level=high` | **PASS** | `0` lint errors; **149/149 tests passing** (**79** CLI AVA + **59** 11ty AVA + **11** IIIF manifest); `0` vulnerabilities |
| 2 | **Dark-Mode Modern Build** | Dark `theme.yaml` (`cover_text`, derived tokens, `object-filters.webc`, `pdf.css` luminance guard) | **PASS** | `quire validate` & `quire build` exit `0` (`_site/_assets/index.css` `22.37 KB`); `color-scheme: dark`, `color-mix()` derived border/muted, `0` stray `</option>;`, inline `lightboxStyles()`, `pdf.css` `@media print` emits `#111111` text & `#222222` accent (zero `#eceef2`/`#d4a373`) |
| 3 | **Dark-Mode EPUB 3.0** | `quire epub` typography & scholarly rules | **PASS** | Exit `0` (`37.7 KB`); `ops/_assets/epub.css` cascades `theme.yaml` `'Inter'` body / `'Newsreader'` heading fonts alongside `th, td` and `.footnotes` |
| 4 | **Headless Chromium DOM** | Playwright desktop (`1440×900`) & mobile (`390×844`) across `/`, `/catalogue/`, `/catalogue/1/` | **PASS** | `6/6` viewport×route checks: `0` console/page errors, **`0px` horizontal overflow** (`1440/1440`, `390/390`), `<q-modal>` `display: none`, cover H1 `#fdfcf8`, `.quire-menu__close` & `Escape` toggle `aria-expanded` cleanly |
| 5 | **Legacy Sass Regression** | Monograph build WITHOUT `--modern-css` | **PASS** | `quire build` exit `0`, zero Sass errors (`308.21 KB`), `<main id="main"` & `.quire-menu__close` intact |
| 6 | **Hygiene** | Temp workspace cleanup & `git status` | **PASS** | Temporary QA directories removed; clean branch state |

### Phase 10 (Option 1 Canvas Panel Containment + Wave 2 Polish) QA Session (PR #13 — 6 / 6 PASS, 0 FAIL)
*Branch: `phase-10-canvas-panel-option1`*

| # | Area | Check | Verdict | Exact Evidence & Metrics |
| :---: | :--- | :--- | :---: | :--- |
| 1 | **CI & Audit** | Root `npm run lint`, `npm run test:unit`, `npm audit --audit-level=high` | **PASS** | `0` lint errors; **152/152 tests passing** (**79** CLI AVA + **62** 11ty AVA + **11** IIIF manifest); `0` vulnerabilities |
| 2 | **Conditional JS (Monograph)** | Pure-text `--modern-css` monograph client JS footprint | **PASS** | `quire build` exit `0`; `_site/index.html` & interior pages load **only `61,142 B`** (`20.70 KB` gzip) — **`-561.7 KB` (`-90.2%`)** vs. `622.8 KB`; `0` `canvas-panel` chunks emitted |
| 3 | **Mixed IIIF Catalogue & Atlas Hit-Testing** | Selective loading, dark-mode amber CTA, Atlas `z-index: 20` zoom hit-test, mobile `4:3` `<canvas-panel>`, menu border & `aria-current`, print muted/border reset | **PASS** | Non-IIIF cover/grid = `61.1 KB` JS; zoomable `/catalogue/1/` loads `canvas-panel` (`622.8 KB`); `.object-filters__button--primary` renders `rgb(17, 17, 17)` on `#e2a45b` (`~9.1:1` AAA); `.object-card__image img` `object-fit: contain`; `.canvaspanel-ui__zoom-button--in` hit-tested via `elementFromPoint` on BOTH `1440×900` & `390×844` (`zIndex: "20"`, `--atlas-z-index: "0"`); mobile `<canvas-panel>` `aspect-ratio: 4 / 3` (`347.5×260.6px`), `0px` overflow; `.quire-menu__close` `borderTopWidth: "1px"`, `aria-current="page"` set, `0` positive `tabindex`; `pdf.css` resets `--quire-muted-color: #444444; --quire-border-color: #cccccc;` |
| 4 | **EPUB Night Mode** | `quire epub` foreground inheritance | **PASS** | Exit `0`; `ops/_assets/epub.css` omits hardcoded `color: #1a1a1a` on `body` (and uses `opacity: 0.78` on `figcaption`) |
| 5 | **Legacy Bulma/Sass Regression** | `demo` build WITHOUT `--modern-css` | **PASS** | Exit `0`, `0` Sass errors; selective loading works in legacy too (`/about/`, `/catalogue/` = `61.1 KB` JS; `/catalogue/1/` = `622.8 KB` JS, `0` runtime errors) |
| 6 | **Hygiene** | Temp workspace cleanup & `git status` | **PASS** | All `/tmp/qa-phase10-*` removed; clean branch state |





