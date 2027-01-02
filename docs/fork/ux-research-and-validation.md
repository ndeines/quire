# First-Hour UX Research & Validation Studies

This document preserves the empirical user-research evidence that drove Phases 1–5 of the `ndeines/quire` experimental fork:
1. **Baseline Study (Pre-Phase 1)**: Observing 4 motivated non-developer personas attempting a realistic first hour with upstream `thegetty/quire`.
2. **Validation Re-Test Study (Post-Phase 4)**: Re-testing the exact same 4 personas and publishing goals after Phases 1–4 shipped, measuring delta and identifying the remaining P1/P2 polish items fixed in PR #4 and PR #5.

---

## Part 1: Baseline First-Hour Study (`thegetty/quire`)

### Study Scope & Method
Four motivated, domain-expert non-developer user agents—representing Quire's stated target audience—each completed a hands-on 60-minute onboarding session against Quire's `docs-v1` documentation, `quire-starter-default`, and live CLI (`packages/cli` + `packages/11ty`) in isolated sandboxes.

### Cohort & Baseline Outcomes

| Participant | Persona & Environment | First-Hour Goal | Drop-Off ("Quit / Call IT") Moments | Baseline Verdict |
| :--- | :--- | :--- | :--- | :--- |
| **Elena Vasquez** | Associate Curator of Photography; IT-managed macOS; zero CLI experience | Install → create exhibition catalogue → edit title/author/cover → add 1 artwork (`2024`) | **07:30** (`sudo chown` / Xcode)<br>**38:00** (ghost contributor + `image: ""` crash)<br>**54:00** (multi-year `year` Catch-22) | **Failed (2/10)** — 3 hard stops |
| **Marcus Chen** | University Press Managing Editor; IT-managed Windows 11; Word/Pressbooks user | Evaluate Windows install → edit essay with footnote + citation → export Web, PDF & EPUB | **07:00** (PowerShell Admin + `Unrestricted`)<br>**48:00** (`quire pdf` Chrome crash, exit `0`) | **Partial** — Print PDF failed completely |
| **Priya Nair** | Digital Humanities Librarian; evaluating for BYOD faculty workshop | Audit setup/deploy/update docs → test `validate` on YAML colon & missing photo → strip demo | **06:30** (IT install blockers)<br>**17:00** (Python + 12-step Git deploy + manual updates)<br>**44:00** (195-line crash on 1 missing photo) | **Hard No-Go** — unviable for workshops |
| **David Lindqvist** | Independent Art Book Designer; macOS; InDesign/Figma/basic CSS | Re-skin palette, fonts, layout & graphic grid TOC for a sculptor monograph | **51:00** (`layout: contents` → 200-line crash)<br>**55:00** (SCSS typo → `ENOTEMPTY` crash) | **Partial** — Grid TOC broke; self-hosted fonts `TK` |

### Hypothesis Scorecard

| Hypothesis | Verdict | Key Nuance Learned |
| :--- | :--- | :--- |
| **H1: Users are intimidated by the CLI** | **Confirmed — with nuance** | Typing 2-word semantic commands (`quire preview`, `quire validate`) was **not** the blocker. Users were stopped by **admin/security install commands** (`sudo chown`, Admin PowerShell), **silent hangs** (`quire new`), and **60–200 line raw stack traces**. |
| **H2: Dependency downloads & mental model overwhelm users** | **Strongly Confirmed (#1 structural barrier)** | Users loved Quire's publishing model (Markdown, tombstones, IIIF deep zoom, print trim/bleed), but dumping **21–23 engineering files** (`node_modules`, `.eleventy.js`, `eslint.config.js`, 35 SCSS files) into every book root created constant fear of breaking an app repository and prevented safe updates. |
| **H3: Too many choices / needs to be more opinionated** | **Strongly Confirmed** | 25+ technical decisions upfront (Node/NVM, editors, PrinceXML vs. Paged.js, 4 deploy rituals), while the **one choice users actually wanted**—a clean `--blank` or book-type preset—was missing. |
| **H4 (Unexpected): Broken guardrails & first-hour product bugs** | **Major Empirical Surprise** | Routine first-hour edits triggered **11 reproducible core bugs**, and `quire validate` actively misled users (off-by-one line numbers, exit code `0` on errors, contradicting `quire build`). |

### The 11 Reproducible Baseline Landmines (All Eliminated in Phases 1–2)

1. **Multi-Year Catalogue Catch-22**: `object-filters.webc` called `.localeCompare()` on numeric years (`2024` vs. `1936`), crashing `quire build`; quoting `year: "2024"` fixed `build` but failed `quire validate` (`objects.schema.json`).
2. **Silent exit-0 `quire pdf` crash**: Swallowed missing Chrome launch error, logged false `file not found pdf.html`, and exited `0`.
3. **Empty cover `image: ""` `ENOTEMPTY` crash**: Passed `validate`, broke Vite, and crashed renaming `.11ty-vite -> _site` with zero mention of `index.md`.
4. **Replacing starter contributor `jkeller`**: Crashed unrelated `pdf-epub-title.md` with `Cannot create property 'pages' on string ''`.
5. **`presentation: grid` TOC broken thumbnails**: Omitted `figures.imageDir` prefix for object figure images.
6. **1 missing photo crashes entire build (195 lines, 0 files written)**: Misleading 512px error, Liquid crash on `derivatives.staticInlineFigureImage`, wrong line number.
7. **Misleading `quire validate`**: Off-by-one YAML lines (`error.mark.line` without `+ 1`), exit `0` on errors, no frontmatter/contributor/layout validation.
8. **Asymmetric EPUB vs. PDF output paths**: `quire epub` wrote `./epubjs.epub` at root while `publication.yaml` linked `/_assets/downloads/publication.epub`.
9. **Raw 200-line `ExecaError` dumps & `quire info` `ENOENT` crash**: Unformatted 4× duplicated stderr traces; `quire info` spawned bare `quire --version`.
10. **`quire new` mangled path, silent 30s hang, no next steps**: Logged internal CLI package path and exited with no `cd` / `quire preview` instructions.
11. **Alarming Rollup `> 500 kB` chunk warning** on untouched clean builds.

---

## Part 2: Post-Phase-4 Validation Re-Test (`ndeines/quire` vs. Baseline)

After shipping Phases 1–4 (PRs #1–#4), the exact same 4 personas re-ran their original 60-minute publishing goals in fresh isolated sandboxes.

### Before vs. After Metrics

| Metric | Baseline (`thegetty/quire`) | Post-Phases 1–4 (`ndeines/quire`) | Delta |
| :--- | :--- | :--- | :--- |
| **Core First-Hour Goal Completed** | **0 / 4** smooth *(2 Failed, 2 Partial)* | **4 / 4** completed core workflows | **+100%** |
| **In-App "Quit / Call IT" Drop-Off Walls** | **10** hard drop-offs | **0** in-app drop-offs | **−100%** |
| **Baseline Product Landmines Reproducing** | **11 / 11** | **0 / 11** | **11 / 11 fixed** |
| **Visible Files in New Book Folder Root** | **21–23** engineering items | **4** items (`content/`, `README.md`, `LICENSE`, `CHANGELOG.md`) | **−82% root clutter** |
| **Upgrade-Safe Customization (`quire update`)** | Manual copy-paste of ~20 dotfiles/folders | **1 command**, SHA-256 bit-for-bit preservation of `content/`, `theme.yaml`, `outline.yaml` | **Verified** |

### Persona Validation Highlights
- **Elena Vasquez (Curator)**: `2/10 (Failed)` → **`8.5/10 (100% Complete)`**. Scaffolded via `--template catalogue` (~35s), added `2024` + `1936` works via `quire add artwork` with zero `localeCompare` crash, edited live in `quire studio`.
- **Marcus Chen (University Press Editor)**: `Not Ready` → **Ready for Web + EPUB Pilot** (and Print PDF after Phase 5 system Chrome auto-detection + Phase 7 E3). `quire export --formats web,epub` finished in 12.3s with aligned download paths; `quire server` replaced Python; `quire update --check` verified long-term upgradeability.
- **Priya Nair (DH Librarian)**: `Hard No-Go` → **Greenlight for Codespaces-First Workshops**. All 3 stress tests passed (`--template blank` in 26.4s, unquoted colon caught at exact 1-based line 6 with exit `1`, missing photo caught by `validate` and rendered cleanly as `<div class="q-figure__missing-image">` in `build` with 6/6 pages written).
- **David Lindqvist (Art Book Designer)**: `Hard No without Developer` → **Solo Capable**. Re-skinned warm-stone gallery monograph purely via `theme.yaml` (`6.5in × 9.5in` print trim/bleed/gutter + Google Fonts line-1 `@import` in `pdf.css`), verified `presentation: grid` thumbnails on disk, reordered pages via `outline.yaml`, and preserved all customizations across `quire update`.

### Validation-Discovered Backlog (Resolved in PR #4 & PR #5)

The validation study also caught real defects invisible to unit tests alone—every single one was subsequently resolved:
- **5 P1 Bugs (Fixed in PR #4 `a27ce05`)**:
  1. Studio `PUT /api/theme` overwriting omitted `menu`/`menu_text` colors (fixed with color pickers + deep merge).
  2. Warm-paper `colors.background` white-box leak on `.quire-page__content .container .content`.
  3. Git `master` vs. `main` branch mismatch in `quire deploy` GitHub Actions workflow.
  4. `quire add artwork --title` flag parity with `quire new --title`.
  5. Installer PATH persistence, Windows execution policy guidance, and `.devcontainer` YAML schema wiring.
- **4 P2 Enhancements (Shipped in Phase 5 PR #5 `ddaaa2a`)**:
  1. Studio image uploads + full Figures / Catalogue / References CRUD.
  2. Expanded Studio Book Info (publisher, ISBN, copyright, license, co-authors) preserving YAML comments.
  3. System Chrome / Edge / Chromium auto-detection for `quire pdf` (`browser-detect.js`).
  4. Self-hosted `.woff2` `local_fonts` support and print typography/color depth in `theme.yaml`.

---

## Part 3: Post-Phase-7 Dual-Panel Study — Non-Developer UX (Wave 3) & Experienced Developer DX (Wave 1)

After merging Phase 7 (PR #7), we re-ran all 4 non-developer personas **and** empaneled 4 experienced senior software engineers (SSG/Frontend Architect, Print/EPUB Systems Engineer, Museum/IIIF Tech Lead, and CLI/Open-Source Maintainer) in isolated hands-on sandboxes.

### Panel A: Non-Developer UX Wave 3 Results (**8.35 / 10 avg**, 4/4 Complete, 0 In-Tool Drop-Offs)

| Participant | Baseline | Phase 4 | **Phase 7 (Wave 3)** | Key Wave 3 Findings |
| :--- | :---: | :---: | :---: | :--- |
| **Elena Vasquez** *(Curator)* | `2.0/10` | `8.5/10` | **`9.2 / 10`** | 6/6 goals including Studio image upload, expanded Book Info, multi-year `1936`/`2024` CRUD, and 19s Web + EPUB 3.0 + 18-page PDF export. |
| **Marcus Chen** *(Univ. Press Editor)* | Partial | Web+EPUB | **`8.2 / 10`** | #1 Print PDF blocker resolved (`quire export --formats web,epub,pdf` in 16s via System Chrome); flagged 5 MB `.eot` EPUB bloat, Studio mid-file YAML comments, and `short`/`sort_as` UI inputs. |
| **Priya Nair** *(DH Librarian)* | No-Go | Conditional | **`8.2 / 10`** | All 3 faculty stress tests + 10s `--modern-css` Web/EPUB/PDF export PASS; flagged leftover `.scss` partials, generated `.devcontainer` schema wiring, and upstream README install contradictions. |
| **David Lindqvist** *(Book Designer)* | No w/o Dev | Web+EPUB | **`7.8 / 10`** | 6.73 kB Bulma-free CSS, self-hosted `.woff2` `local_fonts`, exact `/MediaBox [0 0 486 702]` (`6.5×9.5in` + `0.125in` bleed) PDF; flagged `modern.css` catalogue grid/print-size specificity gaps. |

### Panel B: Experienced Developer DX Wave 1 Results (**7.20 / 10 avg**)

| Panelist | Discipline | **Overall DX** | Headline Strengths | Headline Gaps & Empirical Bugs |
| :--- | :--- | :---: | :--- | :--- |
| **Devon Brooks** | Print & EPUB Systems | **`7.4 / 10`** | E3 in-repo PDF/EPUB3 architecture (`8.8/10`), binary-exact OCF 3.2 `mimetype`, Chromium PDF outlines & tagged structure. | **60s HTTP keep-alive hang** in `paged.js` *(fixed in 8A)*; **98.3% split-PDF XObject bloat** *(fixed in 8A)*; unescaped `dublin-core.js` `<meta>` crash *(fixed in 8A)*; 13 EPUBCheck errors & `.eot` font bloat *(queued for 8B)*. |
| **Amina Osei** | Museum Tech Lead & IIIF | **`7.2 / 10`** | Bit-for-bit safe `--migrate` backups, resilient legacy `config.yaml` export (`13.75s`), fast Sharp tiling (`262 ms`). | No post-migration root override layer & silent `.quire-engine/` wipes on update *(backup guard shipped in 8A; override hooks queued for 8C)*; standalone `.quire-engine/` 4 High CVEs *(8D)*; IIIF 3.0 manifest schema & Sharp tiler bugs *(8D)*. |
| **Liam Kowalski** | CLI & OSS Maintainer | **`7.2 / 10`** | E3 pipelines, E1 schema parity CI tests, `docs/fork/` papertrail, fast workspace unit tests. | Studio `POST`/`DELETE /api/objects` path traversal & chunked UTF-8 corruption *(fixed in 8A)*; `__dirname` ESM crash on relative local starters *(fixed in 8A)*; missing root `npm run lint` / PR CI / `Command.js` `{ choices }` *(8C)*. |
| **Sora Takahashi** | Principal SSG Architect | **`7.0 / 10`** | 97.8% smaller Web CSS & 25.3% faster cold builds under `--modern-css`, Eleventy 3.2 + Vite 6 + ESLint 10. | `quire update` breaking `--modern-css` builds *(fixed in 8A)*; `:root` CSS variable cascade inversion vs. `theme.yaml` *(8B)*; zero `.quire-engine/` extensibility hooks (`4.5/10`, *8C*). |

---

## Part 4: Post-Phase-8C Experienced Developer DX Re-Evaluation (Wave 2)

After merging Phases 8A, 8B, and 8C (PRs #8–#9, `abf9012`), we re-ran the exact same four senior engineers on `main` using the same 5-dimension rubric:

| Panelist | Discipline | Onboarding | Dev Loop | Extensibility | Output/Stds | Maintainability | Wave 1 (PR #7) | **Wave 2 (PR #9)** | **Delta** |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Liam Kowalski** | CLI & OSS Maintainer | `8.5` | `8.6` | `9.0` | `9.0` | `8.2` | `7.2` | **`8.7 / 10`** | **`+1.5`** |
| **Devon Brooks** | Print & EPUB Systems | `8.8` | `8.7` | `8.8` | `7.8` | `9.1` | `7.4` | **`8.5 / 10`** | **`+1.1`** |
| **Sora Takahashi** | Principal SSG Architect | `8.7` | `8.2` | `7.2` | `8.0` | `8.6` | `7.0` | **`8.1 / 10`** | **`+1.1`** |
| **Amina Osei** | Museum Tech Lead & IIIF | `9.0` | `8.4` | `7.5` | `7.6` | `7.9` | `7.2` | **`8.1 / 10`** | **`+0.9`** |
| **Panel B Average** | **Experienced Developer DX** | **`8.75`** | **`8.48`** | **`8.13`** | **`8.10`** | **`8.45`** | **`7.20`** | **`8.35 / 10`** | **`+1.15`** |

All remaining Wave 2 integration edge cases (`getValidLayouts` custom root layouts, `eleventyComputed.js` function thunks + eject merge, WebC override deduplication, blank PDF Page 1, SVG sandbox CSP in `streamStaticFile()`, split-cover date regex, `demo --author`, committed `.quire-engine/` edit detection, and deploy template split-brain) plus the Phase 8D IIIF 3.0 & standalone CVE backlog were immediately remediated in **PR #10**.


