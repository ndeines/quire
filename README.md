# Quire *(Experimental Fork — `ndeines/quire`)*

> [!IMPORTANT]
> **Experimental Space**: This repository (`ndeines/quire`) is an **independent experimental fork** of Getty's [`thegetty/quire`](https://github.com/thegetty/quire) built to prototype, test, and evaluate moving Quire toward new goals—especially **non-developer first-hour usability**, **long-term version compatibility & safe upgradeability**, and **modern security/architecture hygiene**.
>
> It is **not** an official Getty release. Every phase, user research study, architectural decision record (ADR), security audit, and QA regression session is documented in an ongoing papertrail under [`docs/fork/`](./docs/fork/README.md) for future developers and collaborators:
>
> - **[Fork Hub & Phase 1–7 Ledger](./docs/fork/README.md)** — Goals, phase rationales, PR history, new CLI commands, and how to log future phases
> - **[UX Research & Validation Studies](./docs/fork/ux-research-and-validation.md)** — Baseline 4-persona non-developer study, 11 empirical landmines, and post-Phase-4 validation re-test (`0/4 → 4/4` completion)
> - **[Architecture, Longevity Audit & Decisions (ADRs)](./docs/fork/architecture-and-decisions.md)** — Legacy compatibility stress tests, silent-failure audit, and tradeoff records for E1–E4 (`.quire-engine/`, modern PDF/EPUB3, schema parity, dual-era Sass/modern CSS)
> - **[Testing, Security & QA Regression Log](./docs/fork/testing-and-qa-log.md)** — Ongoing automated test counts, `npm audit` progression (`29 → 0` CVEs), and Phase 1–7 QA verification matrices

---

## Upstream Quire Overview

[![Upstream CircleCI](https://dl.circleci.com/status-badge/img/gh/thegetty/quire/tree/main.svg?style=shield)](https://dl.circleci.com/status-badge/redirect/gh/thegetty/quire/tree/main)

## About Quire 

Developed by Getty, Quire is a digital publishing tool that can create dynamic publications in a variety of formats, including web, print, and e-book. Quire is an ideal tool for publishing beautiful, scholarly digital books optimized for visual imagery and designed to ensure publication content is widely accessible and stable.

Quire is open source and free to use. View Quire's [3-clause BSD open source license](https://github.com/thegetty/quire/blob/main/LICENSE).  

Please note: Quire v1 is currently in a pre-release phase. Testing and improvements are ongoing.

Quire books feature:

- Page-level citation
- Footnotes
- Bibliographies
- Figure images and image groups
- Image layers and deep linking 
- Zooming images and maps
- Video and audio embeds
- Dynamic tables of contents and menus
- Full-text search
- Responsive web design
- Web accessibility and SEO optimized
- Outputs to web, PDF, and EPUB formats

To learn more about Quire, please visit our [website](https://quire.getty.edu) which includes documentation, helpful resources, and information about how to get involved with the community. 

Check out [publications from the Quire community](https://quire.getty.edu/community/community-showcase) and [some of Getty’s books developed with Quire](http://www.getty.edu/publications/digital/digitalpubs.html).

If you’re considering using Quire for the first time, please be sure to visit our [*Implementation Considerations*](https://quire.getty.edu/docs-v1/implementation/). 

We encourage you to sign up for a [free GitHub account](https://github.com/join) to access the [Quire Community Forum](https://github.com/thegetty/quire/discussions). You can utilize the forum to ask and answer questions, share ideas, provide feedback, and assist your fellow Quire users. [Subscribe to our newsletter](https://newsletters.getty.edu/h/t/DDE7B9372AAF01E4) for the latest news and events, new feature updates, and highlights from our community. 

### Quire Repositories

There are three Quire repositories hosted on GitHub:

- [**quire**](https://github.com/thegetty/quire): Quire’s primary repository, with the command-line interface and 11ty template packages
- [**quire-starter-default**](https://github.com/thegetty/quire-starter-default): The default starter content for a Quire project
- [**quire-docs**](https://github.com/thegetty/quire-docs): Quire website and documentation.

## Installation and Usage (Experimental Fork)

> [!TIP]
> **No Admin Rights Required**: Unlike legacy upstream instructions, **never** run `sudo chown -R` on macOS or `PowerShell (Admin)` / `Set-ExecutionPolicy Unrestricted` on Windows. Use a user-local install, clone this fork directly, or launch in GitHub Codespaces.

### Option 1: Try Instantly in GitHub Codespaces (Zero Local Install)

Open this repository in **GitHub Codespaces** (uses [`.devcontainer/devcontainer.json`](./.devcontainer/devcontainer.json) pre-loaded with Node 22, Chromium for PDF export, and YAML schema validation) — ideal for workshops and IT-managed museum/university laptops.

### Option 2: Run This Experimental Fork Locally (macOS, Linux, Windows)

1. Install **Node.js 22 LTS** from https://nodejs.org/en/download/ (and Git if not already installed).
2. Clone this fork and install dependencies:
   ```bash
   git clone https://github.com/ndeines/quire.git
   cd quire
   npm install
   ```
3. Run the experimental CLI directly via `node packages/cli/bin/cli.js` (or link it locally in a user-owned prefix — see [`scripts/install-quire.sh`](./scripts/install-quire.sh) for macOS/Linux and [`scripts/install-quire.ps1`](./scripts/install-quire.ps1) for Windows, which use user-scoped `RemoteSigned -Scope CurrentUser` with no Administrator prompt).
4. Verify your environment with `quire doctor`, then scaffold a new book with `quire new my-book` (interactive wizard) or `quire new my-book --template catalogue --modern-css`.

## Dependencies

Quire is built around [Eleventy](https://www.11ty.dev/) (v3.2+) and [Vite](https://vite.dev/), requiring **Node.js >= 22.0.0**.

- **PDF Export**: Built-in in-repo **Paged.js** runner automatically uses your existing system **Google Chrome, Microsoft Edge, or Chromium** (no 300 MB browser download or `pagedjs-cli` required). Optional [PrinceXML](https://www.princexml.com/download/) is also supported via `--lib prince`.
- **EPUB 3.0 Export**: Built-in native zero-dependency EPUB 3.0 packager (no `epubjs-cli` required). Optional Pandoc is supported via `--lib pandoc`.

## Quire Commands

| Option            | Result                                  |
| ----------------- | --------------------------------------- |
| `-v, --version`   | Output the version number               |
| `-h, --help`      | Output usage information                |

| Command | Result |
| --- | --- |
| `new [projectPath]` | Interactive wizard to create a new Quire book (`--template blank\|monograph\|catalogue\|demo`, `--modern-css`, `--eject`) |
| `studio` | Launch the local visual authoring companion backed 100% by plain-text Markdown & YAML (`--no-open`) |
| `preview` | Run the live Eleventy/Vite preview server |
| `build` | Build the static HTML publication into `_site/` |
| `export` | Validate and generate Web, EPUB 3.0, and PDF in a single command (`--formats web,epub,pdf`) |
| `pdf` | Generate publication PDF (auto-builds if needed; `--no-build`, `--lib pagedjs\|prince`) |
| `epub` | Generate EPUB 3.0 archive (auto-builds if needed; `--no-build`, `--lib epubjs\|pandoc`) |
| `validate` | Pre-flight check YAML schemas, frontmatter, image paths, and `outline.yaml` (exits `1` on errors) |
| `add <page\|artwork>` | Safely scaffold a new page or atomically sync image, `figures.yaml`, `objects.yaml`, and catalogue entry |
| `doctor` | Diagnose Node, Git, PDF browser, and current publication health in plain English |
| `update` | Safely update `.quire-engine/` (`--check`, `--migrate`, `--dry-run`) with automatic customization backups |
| `eject` | Promote a decoupled `.quire-engine/` project to full project-root ownership (`--dry-run`, `--force`) |
| `server` | Serve built `_site/` locally for final review (`--no-open`) |
| `deploy` | Generate a GitHub Pages workflow (matching your active Git branch) and `.devcontainer` config |
| `info` | Read-only diagnostic summary of project layout and engine/CLI versions |
| `clean` | Remove generated build outputs |

See [`docs/fork/README.md`](./docs/fork/README.md) for the full experimental changelog, architecture decisions, and testing logs. For general Quire publishing concepts, see Getty's [upstream documentation](https://quire.getty.edu/docs-v1/quire-commands/).

> [!NOTE]
> **Fork vs. Official Getty Release**: Running `npm install --global @thegetty/quire-cli` from npm installs **Getty's upstream release**, which does *not* include this fork's experimental features (`quire studio`, `quire doctor`, `quire export`, `.quire-engine/`, `--modern-css`, `quire eject`, or `quire.config.js` hooks). To test this experimental fork, clone `ndeines/quire` directly or open it in GitHub Codespaces as shown above.

## Contributing to This Experimental Fork (`ndeines/quire`)

This fork is an active experimental testbed—please **do not** report fork-specific issues or pull requests to `thegetty/quire`.

1. Install dependencies from the repository root: `npm install`
2. Run lint, fast unit tests, and security audit across both workspaces:
   ```bash
   npm run lint
   npm run test:unit
   npm audit
   ```
3. Document phase rationales, architectural tradeoffs (ADRs), and QA regression results in [`docs/fork/`](./docs/fork/README.md) alongside your pull request on [`ndeines/quire`](https://github.com/ndeines/quire/pulls).

---

## Upstream Getty Quire Attribution & Contributors

This experimental fork builds on [Getty's open-source Quire project](https://github.com/thegetty/quire) (3-clause BSD license). To contribute to the official upstream Getty project, see [`thegetty/quire` Contributing Guidelines](https://github.com/thegetty/quire/blob/main/CONTRIBUTING.md).

Thank you to Getty and the Quire community contributors who built the upstream foundation:
  
- [@1000camels](https://github.com/1000camels)
- [@ACMAA](https://github.com/ACMAA)
- [@aebancroft](https://github.com/aebancroft)
- [@aheltonsjma](https://github.com/aheltonsjma)
- [@alexhallenbeck](https://github.com/alexhallenbeck)
- [@anderspollack](https://github.com/anderspollack)
- [@andreas152](https://github.com/andreas152)
- [@annaficek](https://github.com/annaficek)
- [@anniemcewen](https://github.com/anniemcewen)
- [@antoinentl](https://github.com/antoinentl)
- [@aprigge](https://github.com/aprigge)
- [@audreywarne](https://github.com/audreywarne)
- [@badragan](https://github.com/badragan)
- [@basiakapolka](https://github.com/basiakapolka)
- [@belmendo](https://github.com/belmendo)
- [bjhewitt](https://github.com/bjhewitt)
- [@brm202322](https://github.com/brm202322)
- [@brrd](https://github.com/brrd)
- [@brutaldigital](https://github.com/brutaldigital)
- [@butcharchivist](https://github.com/butcharchivist)
- [@bulbil](https://github.com/bulbil)
- [@cbutcosk](https://github.com/cbutcosk)
- [@chrisdaaz](https://github.com/chrisdaaz)
- [@christinaweyl](https://github.com/christinaweyl)
- [@cmillhauser](https://github.com/cmillhauser)
- [@cyr1l0u](https://github.com/cyr1l0u)
- [@daniel-keller](https://github.com/daniel-keller)
- [@davidschober](https://github.com/davidschober)
- [@dawei-wang](https://github.com/dawei-wang)
- [@designforcontext](https://github.com/designforcontext)
- [@dimrkh](https://github.com/dimrkh)
- [@drbobbyduke](https://github.com/drbobbyduke)
- [@egardner](https://github.com/egardner)
- [@ellenarchie](https://github.com/ellenarchie)
- [@emptyhut](https://github.com/emptyhut)
- [@ewolfe1](https://github.com/ewolfe1)
- [@evale124](https://github.com/evale124)
- [@fchasen](https://github.com/fchasen)
- [@garrettdashnelson](https://github.com/garrettdashnelson)
- [@goodweather-vancouver/](https://github.com/goodweather-vancouver)
- [@gitgilleszeimet](https://github.com/gitgilleszeimet)
- [@gspy72](https://github.com/gspy72)
- [@ggarcia0596](https://github.com/ggarcia0596)
- [@halfempty](https://github.com/halfempty)
- [@hbalenda](https://github.com/hbalenda)
- [@hlj24](https://github.com/hlj24)
- [@hughlilly](https://github.com/hughlilly)
- [@its-leofisher](https://github.com/its-leofisher)
- [@itspangler](https://github.com/itspangler)
- [@jenpark-getty](https://github.com/jenpark-getty)
- [@jorrego](https://github.com/jorrego)
- [@joshahill](https://github.com/joshahill)
- [@jpattersonHL](https://github.com/jpattersonHL)
- [@jtackesiii](https://github.com/jtackesiii)
- [@julieannfry/](https://github.com/julieannfry)
- [@julientaq](https://github.com/julientaq)
- [@junedtan](https://github.com/junedtan)
- [@kalvarenga](https://github.com/kalvarenga)
- [@kanotson](https://github.com/kanotson)
- [@kbejado](https://github.com/kbejado)
- [@kjell](https://github.com/kjell)
- [@KJustement](https://github.com/KJustement)
- [@kristhayer11](https://github.com/kristhayer11)
- [@kyungnapark](https://github.com/kyungnapark)
- [@LeeWarnock](https://github.com/LeeWarnock)
- [@leslie-martinez15](https://github.com/leslie-martinez15)
- [@lizneely](https://github.com/lizneely/)
- [@lmurrell](https://github.com/lmurrell/)
- [@lucafalefoto](https://github.com/lucafalefoto)
- [@mandrijauskas](https://github.com/mandrijauskas)
- [@mantasandri](https://github.com/mantasandri)
- [@Mapachosa](https://github.com/Mapachosa/)
- [@margaretnagawa](https://github.com/margaretnagawa)
- [@materiajournal](https://github.com/materiajournal)
- [@mbelhu](https://github.com/mbelhu)
- [@metro-glenn](https://github.com/metro-glenn)
- [@mgray4](https://github.com/mgray4)
- [@miandfetter](https://github.com/miandfetter)
- [@MillsArtMuseum](https://github.com/MillsArtMuseum)
- [@mmpadilla15](https://github.com/mmpadilla15)
- [@mphstudios](https://github.com/mphstudios)
- [@mpopke](https://github.com/mpopke)
- [@naeluh](https://github.com/naeluh)
- [@nancyum](https://github.com/nancyum)
- [@natalienardello](https://github.com/natalienardello)
- [@ncamachoh](https://github.com/ncamachoh)
- [@Neal-B-Johnson](https://github.com/Neal-B-Johnson)
- [@pancaketents](https://github.com/pancaketents)
- [@pselinsk](https://github.com/pselinsk)
- [@piyushsonawane07](https://github.com/piyushsonawane07)
- [@rabarth1](https://github.com/rabarth1)
- [@Raven-Lawson](https://github.com/Raven-Lawson)
- [@ronvoluted](https://github.com/ronvoluted)
- [@rrolonNelson](https://github.com/rrolonNelson)
- [@rtrepagn](https://github.com/rtrepagn)
- [@Sadia-QM-audio](https://github.com/Sadia-QM-audio)
- [@salger1](https://github.com/salger1)
- [@sarakaustin](https://github.com/sarakaustin)
- [@shanor](https://github.com/shanor)
- [@shineslike](https://github.com/shineslike)
- [@skolacha](https://github.com/skolacha)
- [@sophielamb](https://github.com/sophielamb)
- [@srebick](https://github.com/srebick)
- [@swambold1](https://github.com/swambold1)
- [@swroberts](https://github.com/swroberts)
- [@thom4parisot](https://github.com/thom4parisot)
- [@tiffanysprague](https://github.com/tiffanysprague)
- [@tinykite](https://github.com/tinykite)
- [@tipeslowly](https://github.com/tipeslowly)
- [@tlgould](https://github.com/tlgould)
- [@Tooba-QM](https://github.com/Tooba-QM)
- [@trantran199](https://github.com/trantran199)
- [@vhellstein](https://github.com/vhellstein)
- [@victoriabarry](https://github.com/victoriabarry)
- [@workergnome](https://github.com/workergnome)
- [@yl5682](https://github.com/yl5682)
- [@YLLAM88](https://github.com/YLLAM88)
- [@zoosky](https://github.com/zoosky)
- [@zsofiaj](https://github.com/zsofiaj)

Special acknowledgment is due to Eric Gardner ([@egardner](https://github.com/egardner)), who served as Digital Publications Developer at Getty from 2014 to 2018, and who conceived and spearheaded the original development of Quire. Thank you, Eric!

## License

Copyright © 2022, J Paul Getty Trust.
