# Quire CLI *(Experimental Fork — `ndeines/quire`)*

> [!IMPORTANT]
> **Experimental Fork Notice**: This CLI lives inside the independent experimental fork [`ndeines/quire`](https://github.com/ndeines/quire), **not** Getty's official upstream [`thegetty/quire`](https://github.com/thegetty/quire) npm release.
>
> Installing `@thegetty/quire-cli` from the public npm registry installs Getty's upstream version, which does **not** include the experimental commands and architecture documented below (`quire studio`, `quire doctor`, `quire export`, `.quire-engine/`, `--modern-css`, `quire eject`, and in-repo PDF/EPUB 3.0 pipelines). See [`docs/fork/README.md`](../../docs/fork/README.md) for the full experimental papertrail.

The Quire CLI helps authors, editors, curators, designers, and developers create, preview, validate, customize, and publish multi-format digital books (Web, Print PDF, and EPUB 3.0) from plain-text Markdown and YAML files.

## Running This Experimental Fork Locally (No Admin Rights Required)

Never use `sudo chown -R` on macOS or `PowerShell (Admin)` / `Set-ExecutionPolicy Unrestricted` on Windows.

### macOS & Linux

```sh
git clone https://github.com/ndeines/quire.git
cd quire
npm install

# Run directly from the fork:
node packages/cli/bin/cli.js doctor

# Or link into a user-owned npm prefix (no sudo required):
mkdir -p ~/.npm-global
npm config set prefix '~/.npm-global'
echo 'export PATH="$HOME/.npm-global/bin:$PATH"' >> ~/.zshrc   # or ~/.bashrc
export PATH="$HOME/.npm-global/bin:$PATH"
npm install --global ./packages/cli
```

### Windows PowerShell (No Administrator Rights Required)

Enable user-scoped script execution (`CurrentUser` only) and install from your local clone:

```powershell
Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned
git clone https://github.com/ndeines/quire.git
cd quire
npm install
npm install --global .\packages\cli
```

## Quickstart Commands

```sh
quire doctor             # Check Node, Git, PDF browser (Chrome/Edge), and project health
quire new                # Guided setup wizard (--template blank|monograph|catalogue|demo, --modern-css)
quire studio             # Launch local visual companion in your browser (plain-text Markdown/YAML)
quire preview            # Live-reloading local preview
quire validate           # Check YAML schemas, frontmatter, images, and outline.yaml (exits 1 on errors)
quire export             # Build Web, EPUB 3.0, and PDF in one command
quire add page           # Create a new Markdown page with safe frontmatter
quire add artwork        # Atomically sync image, figures.yaml, objects.yaml, and catalogue entry
quire update             # Safely upgrade .quire-engine/ (--check, --migrate, --dry-run) with backups
quire eject              # Promote a decoupled .quire-engine/ project to full root ownership
quire server             # Serve built _site/ locally (--port, --open / --no-open)
quire deploy             # Generate GitHub Pages workflow & Codespaces devcontainer
```
