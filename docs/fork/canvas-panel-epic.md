# Epic: Canvas Panel, Atlas & IIIF Viewer Longevity

> **Status:** Active (Track 1 Containment shipped in PR #13)  
> **Owner:** Experimental `ndeines/quire` Fork  
> **Goal:** Contain the operational weight and fragility of `@digirati/canvas-panel-web-components` + `@atlas-viewer/atlas` today, establish an explicit adapter boundary, and build the empirical evidence needed to decide whether to keep hardening `canvas-panel` or migrate to a lighter, more durable IIIF viewer (e.g., OpenSeadragon) for the 10-year horizon.

---

## 1. Why This Epic Exists

Empirical audits across `ndeines/quire` and `ndeines/quire-showcase01` revealed five concrete structural costs of our current `canvas-panel` (`v1.0.72`) + `@atlas-viewer/atlas` (`v2.0.17`) + `@iiif/vault` integration:

1. **Client JS Footprint (~94% of Quire's JS):** `canvas-panel-web-components/dist/bundle.js` weighs **`587 KB` minified** (`+1.5 MB` sourcemap) out of Quire's `~624 KB` total bundle. Prior to PR #13, it loaded unconditionally on **every page of every Quire publication**, even pure-text monographs with zero IIIF images.
2. **Shadow DOM & Stacking Fragility:** `<canvas-panel>` collapsed to `0px` width inside flex layouts without explicit host sizing (PR #12), and Digirati Atlas mounts internally at `z-index: var(--atlas-z-index, 10)`, silently burying Quire's `+`/`−` zoom buttons unless themes know to set private CSS variables (`--atlas-z-index: 0`).
3. **Async Lifecycle & Glue Bugs:** Quire's runtime glue (`content/_assets/javascript/application/canvas-panel.js`) had to rely on a `poll()` loop waiting for `canvasPanel.makeChoice` (no component ready event), contained an immediate-invocation `setTimeout(regionTransition(), 500)` bug, and lacked null guards on several DOM selectors.
4. **Origin-Coupled Absolute Manifest URLs:** `<canvas-panel manifest-id="https://.../manifest.json">` requires exact origin match at runtime, causing local `quire server` previews, Netlify deploy previews, and offline `file://` archives to fail with `Unable to load image` unless rebuilt for that exact host.
5. **Single-Vendor Ecosystem & Upstream Drift:** Workarounds for open upstream issues (e.g., `digirati-co-uk/iiif-canvas-panel#193` in `packages/11ty/_plugins/figures/iiif/config.js`) and versioned legacy filenames (`canvas-panel-web-components-1.0.68.js`) increase maintenance drag over a 10-year publishing horizon.

---

## 2. Epic Roadmap & Task Backlog

### Track 1 — Contain & Stabilize *(Option 1 — Shipped in PR #13)*
- [x] **CP-101: Per-Page Conditional Loading (`base.11ty.js`, `head.js`)** — Inspect rendered page content and `<q-modal>` markup for `<canvas-panel>`, `<image-service>`, or `<sequence-panel>` (plus explicit `canvas_panel: true` frontmatter opt-in) so non-IIIF pages omit the `587 KB` bundle (~94% JS reduction on text pages & monographs).
- [x] **CP-102: Atlas Stacking & Responsive Viewport Containment (`modern-theme.js`)** — Set `--atlas-z-index: 0`, `--atlas-container-width: 100%`, `--atlas-container-height: 100%` on `q-lightbox`; raise `.canvaspanel-ui__zoom` to `z-index: 20` with `:disabled` styling; switch `<=640px` mobile `<canvas-panel>` to `aspect-ratio: 4 / 3; height: auto;` to remove ~110px black letterbox bars.
- [x] **CP-103: Runtime Glue Bug Fixes & Null Hardening (`canvas-panel.js`)** — Fix `setTimeout(regionTransition(), 500)` → `setTimeout(regionTransition, 500)` and add null/function guards across `goToFigureState`, `handleSelect`, `selectAnnotation`, `selectChoice`, `setupZoomHandlers`, and `setUpUIEventHandlers`.

---

### Track 2 — Short-Term Stabilization & Observability *(Next Up)*
- [ ] **CP-201: Origin-Agnostic / Relative IIIF Manifest Resolution**  
  *Problem:* `manifest-id` is baked as an absolute production URL (`https://site/book/iiif/<id>/manifest.json`), breaking `quire server`, deploy previews, and local staging.  
  *Task:* Evaluate resolving relative `iiif/<id>/manifest.json` paths (or runtime origin rewriting for same-site IIIF manifests) so staging previews and `quire server` render IIIF plates identically to production without rebuilding.
- [ ] **CP-202: Deterministic Readiness & Graceful Failure UI (Replace Unbounded `poll()`)**  
  *Problem:* `poll()` waits indefinitely for `canvasPanel.makeChoice` with no timeout or fallback state, and Atlas's built-in error screen overflows narrow mobile viewports with unbreakable URLs.  
  *Task:* Wrap `customElements.whenDefined('canvas-panel')` with a bounded timeout promise and render a graceful static `<img>` fallback (pointing to `print-image.jpg` / `figures/<id>.jpg`) if manifest loading or WebGL context creation fails.
- [ ] **CP-203: Production Sourcemap & Bundle Hygiene (`vite/index.js`, legacy `1.0.68` shim)**  
  *Problem:* Vite currently writes a `1.5 MB` `.js.map` file into `_site/_assets/` for every production build, and `canvas-panel-web-components-1.0.68.js` remains as a confusing version-mismatched filename alongside `^1.0.70`.  
  *Task:* Make production JS sourcemaps opt-in (`sourcemap: process.env.QUIRE_SOURCEMAP === 'true'`), verify clean code-splitting when Vite compiles mixed IIIF + non-IIIF sites, and document deprecation of the versioned filename shim.
- [ ] **CP-204: Mobile Touch, iOS Safari & WebGL Memory Stress Harness**  
  *Problem:* Real-world museum catalogues with 10–30 zoomable plates can hit iOS Safari WebGL context limits (`8–16` contexts max) or pinch-zoom scroll-hijacking bugs.  
  *Task:* Build an automated Playwright/WebKit stress test cycling through multi-plate entries, modal open/close cycles, and rapid slide navigation (`ArrowLeft`/`ArrowRight`), verifying WebGL context teardown and zero memory leaks.
- [ ] **CP-205: Upstream Issue Triage & Keyboard Pan/Zoom Audit**  
  *Problem:* Track open Digirati issues (`iiif-canvas-panel#193` `preferredFormats`, keyboard pan/zoom focusability, screen-reader announcements for zoom level and active annotation layers).  
  *Task:* Verify keyboard operability of `+`/`−` zoom buttons, `choice` radio/checkbox layers, and `{% ref %}` region jumps under WCAG 2.2 AA.

---

### Track 3 — Decoupled Viewer Adapter Boundary *(Architectural Prep)*
- [ ] **CP-301: Define Internal `<q-iiif-viewer>` / `ViewerAdapter` Contract**  
  *Goal:* Stop leaking Digirati-specific DOM attributes (`choice-id`, `preset="zoom"`), methods (`makeChoice`, `applyStyles`, `easingFunctions().easeOutExpo`), and private CSS vars (`--atlas-z-index`) across Quire templates, lightboxes, and `application/canvas-panel.js`.  
  *Interface:* Standardize a narrow adapter contract: `ready()`, `zoomIn()`, `zoomOut()`, `goToRegion(rect, opts)`, `setChoice(id, opts)`, `setAnnotationOpacity(id, opacity)`, and `on('zoom' | 'error', cb)`.
- [ ] **CP-302: Real-World Feature Usage Audit**  
  *Goal:* Inventory published Getty & community Quire catalogues to quantify exact usage of:
  1. Simple `zoom: true` deep-zoom plates (IIIF Image API Level 0 only),
  2. Guided region zooms (`{% ref region="x,y,w,h" %}`),
  3. Multi-layer `choice` toggles (X-ray / IR / raking light),
  4. Painting annotation overlays & `<sequence-panel>` 360°/book sequences,
  5. External IIIF Presentation 3.0 manifests.

---

### Track 4 — Long-Term Strategic Evaluation *(Option 2 Hybrid / Option 3 OpenSeadragon Spike)*
- [ ] **CP-401: Time-Boxed OpenSeadragon PoC Spike (`~1 day`)**  
  *Goal:* Implement the `CP-301` `ViewerAdapter` on top of **OpenSeadragon** (`~95 KB` minified) against Quire's **existing IIIF 3.0 `manifest.json` + Level 0 `info.json` output** (zero changes to `figures.yaml` or IIIF 3.0 compliance!).  
  *Verify:*
  - Standard pan/zoom with relative `info.json` URLs (works offline & on `quire server`),
  - `viewport.fitBounds()` region transitions for `{% ref %}`,
  - Multi-image `addTiledImage()` + `setOpacity()` for `choice` radio/checkbox layers,
  - Keyboard shortcuts & WCAG 2.2 AA accessibility,
  - Mobile touch/pinch ergonomics on iOS Safari & Android Chrome.
- [ ] **CP-402: Formal Go / No-Go Architectural Decision (ADR)**  
  Evaluate Option 1 (keep contained `canvas-panel`) vs. Option 2 (OpenSeadragon default + lazy `canvas-panel` for complex external IIIF 3.0 manifests) vs. Option 3 (full OpenSeadragon replacement) against 5 weighted criteria:
  1. **10-year maintenance & community health**
  2. **Mobile / iOS reliability & memory safety**
  3. **Client JS footprint & initial load speed**
  4. **100% `figures.yaml` & IIIF 3.0 backward compatibility**
  5. **WCAG 2.2 AA accessibility**

---

## 3. Ideas Inbox *(Add New Observations & Pain Points Here)*

- **Static-First Progressive Enhancement:** Render a crisp `<img>` (from `print-image.jpg` / `thumbnail.jpg`) inside `<canvas-panel>`'s light DOM or behind the viewer so readers see the artwork instantaneously at First Contentful Paint—even before JS hydrates or if JS/WebGL fails!
- **Pre-Warming / Lazy Intersection Hydration:** Only instantiate the heavy Atlas WebGL canvas once a figure scrolls near the viewport (or when `<q-modal>` opens), preventing multiple inline figures on an essay page from competing for GPU contexts on initial load.
- **Zero-Tile High-Res Fallback Mode:** For smaller exhibitions (images `<= 2500px`), allow an optional lightweight CSS/pointer pan-zoom lightbox without generating hundreds of IIIF tile files in git/GitHub Pages deploys.
- **libvips vs. Atlas Level 0 Full-Tile Path Mismatch (Observed in Phase 10 QA):** For mid-size images (e.g., `1024×768`), `sharp`/libvips writes the scaleFactor-4 overview tile under `full/256,/0/default.jpg`, while Atlas probes `0,0,1024,768/256,/0/default.jpg` (causing a spurious 404 before falling back to scaleFactor-2 tiles). Track in `CP-205` / `tiler.js` so static IIIF Level 0 pyramids match Atlas's probe paths with zero console noise.
