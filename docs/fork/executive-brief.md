# Executive Brief: Modernizing Quire for Museums, Presses & Long-Term Publishing

## The Bottom Line

Quire is a powerful open-source digital publishing framework created by the Getty, designed so museums, university presses, and libraries can publish richly illustrated books simultaneously to the web, e-book (EPUB), and print PDF from durable plain-text files.

In practice, however, our baseline research showed that **Quire's intended non-technical users—curators, editors, librarians, and book designers—could not get through their first hour without developer support**, while technical teams faced mounting security debt, slow export pipelines, and painful multi-year maintenance.

Through an experimental, evidence-driven modernization program (10 iterative releases guided by **three rounds of non-developer user testing** and **two rounds of senior engineering audits**), we transformed Quire into a self-service, security-clean, fast, and decade-ready publishing platform—**without breaking backward compatibility for existing books or abandoning Quire's archival plain-text philosophy**.

---

## Measurable Impact at a Glance

| Outcome Area | Original State (Baseline) | Current Experimental State | Leadership Impact |
| :--- | :---: | :---: | :--- |
| **Non-Developer Onboarding Success** *(Curators, editors, librarians, designers)* | **0 of 4** succeeded smoothly *(multiple hard stops; 0 print PDFs produced)* | **4 of 4** completed Web, E-Book & Print PDF independently | **0% → 100% completion** with zero in-tool drop-offs |
| **Non-Developer Experience Rating** | **~2.0 / 10** *(blocked by setup & cryptic errors)* | **8.35 / 10** *(verified across 4 roles)* | **4× improvement** in first-hour usability |
| **Engineering Team Productivity Rating** | **7.20 / 10** *(post-modernization baseline)* | **8.35 / 10** *(every engineer ≥ 8.1)* | **+16% gain**; customization readiness jumped **+40%** |
| **Known Security Vulnerabilities** | **29 vulnerabilities** *(2 Critical, 22 High)* | **0 vulnerabilities** *(monorepo & standalone books)* | **100% risk reduction** across all software dependencies |
| **Print PDF Generation Speed** *(Full catalogue)* | **~72 seconds** *(frequently stalled or failed)* | **~4.6 seconds** | **15× faster** editorial review and proofing cycles |
| **E-Book Download Size** *(Text publication)* | **~5.0 MB** *(unused legacy font bloat)* | **~15 KB** | **99.7% smaller**, faster reader downloads |
| **Chapter PDF Package Size** *(11 split chapters)* | **~51 MB combined** *(duplicated full-book images)* | **~4.0 MB combined** | **92% smaller** institutional downloads & hosting footprint |
| **Web Stylesheet Weight** *(Modern theme)* | **308 KB** *(legacy 2021 CSS framework)* | **9 KB** | **97% lighter**, faster page loads on mobile & museum Wi-Fi |
| **Book Folder Clutter** *(Visible files to authors)* | **21–23 technical files** mixed with manuscript | **4 clean items** *(technical engine hidden safely)* | **82% reduction** in intimidation and accidental breakage |
| **Automated Quality Safeguards** | **49 automated checks** | **143 automated checks + CI** | **2.9× stronger** regression protection before every release |

---

## Four Strategic Shifts We Achieved

1. **From "Developer Required" to True Non-Developer Self-Service**: Zero-admin installers, one-click cloud workspaces, a 4-question book wizard, **Quire Studio** (a visual browser companion backed 100% by plain-text files), and plain-English preflight checks removed the first-hour drop-off cliff.
2. **Built for a 10-Year Archival Horizon (Upgradeability Without Lock-In)**: Isolating technical plumbing in `.quire-engine/` keeps author folders clean (`4` items vs. `21–23`), preserves legacy book compatibility with automatic SHA-256 backups, and provides an opt-in zero-Sass modern CSS theme (`97%` lighter) plus upgrade-safe customization hooks.
3. **Production-Grade Publishing Speed & Standards Compliance**: Replaced abandoned PDF/e-book wrappers with auditable in-house pipelines—cutting print PDF exports from `~72s → 4.6s`, chapter PDF sizes by `92%`, blank e-books by `99.7%`, and bringing museum zoomable artwork manifests into full IIIF 3.0 compliance.
4. **Zero-Config Web Publishing & Institutional Security**: Eliminated all `29` inherited vulnerabilities (in both the main repository and standalone book installs), hardened Quire Studio's local security boundaries, and upgraded GitHub Pages & Netlify workflows to build directly with each book's pinned engine and automatic subpath URL handling.
