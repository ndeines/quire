## Quire CLI
[![CircleCI](https://dl.circleci.com/status-badge/img/gh/thegetty/quire/tree/main.svg?style=shield)](https://dl.circleci.com/status-badge/redirect/gh/thegetty/quire/tree/main)

The `quire-cli` implements the [command pattern](https://en.wikipedia.org/wiki/Command_pattern) to receive input from a user and delegate command behavoir to modules for the services, such as `git` and `11ty`, involved in working on Quire publications.

### Installing the CLI (No Admin Rights Required)

#### macOS & Linux (no `sudo` required)

If your machine restricts global npm installs, configure a user-local npm directory once—never use `sudo chown`:

```sh
mkdir -p ~/.npm-global
npm config set prefix '~/.npm-global'
export PATH="$HOME/.npm-global/bin:$PATH"
npm install --global @thegetty/quire-cli
```

Or run the bundled zero-admin helper script: `bash scripts/install-quire.sh`.

#### Windows PowerShell (no Administrator elevation required)

Enable user-scoped script execution (`CurrentUser` only—no Admin PowerShell needed) and install:

```powershell
Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned
npm install --global @thegetty/quire-cli
```

Or run `powershell -ExecutionPolicy Bypass -File scripts/install-quire.ps1`.

### Quickstart

```sh
quire doctor             # Check Node, Git, PDF renderer, and project health
quire new                # Guided setup wizard (clean .quire-engine/ workspace)
quire studio             # Launch local visual companion in your browser
quire preview            # Live-reloading local preview
quire validate           # Check YAML, frontmatter, images, and outline.yaml
quire export             # Build web, PDF, and EPUB in one command
quire update             # Safely upgrade .quire-engine/ without touching content/
quire deploy             # Generate GitHub Pages Actions workflow or Codespaces devcontainer
```

### Using the CLI without Installing

`npx` supports executing npm package binaries even when they are not yet installed:

```sh
npx @thegetty/quire-cli --help
```
