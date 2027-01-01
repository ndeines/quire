#!/usr/bin/env bash
# Zero-admin Quire CLI installer for macOS and Linux.
# Never uses sudo or modifies system-owned directories.
set -euo pipefail

REQUIRED_MAJOR=22

echo "=== Quire Zero-Admin Installer (macOS / Linux) ==="

if ! command -v node >/dev/null 2>&1; then
  echo "Error: Node.js is not installed."
  echo "Install Node.js v22 LTS via nvm (no admin rights needed: https://github.com/nvm-sh/nvm), your IT software center, or https://nodejs.org/"
  exit 1
fi

NODE_MAJOR=$(node -p "process.versions.node.split('.')[0]")
if [ "$NODE_MAJOR" -lt "$REQUIRED_MAJOR" ]; then
  echo "Warning: Detected Node.js $(node -v). Quire recommends Node.js v${REQUIRED_MAJOR} LTS."
fi

if ! command -v npm >/dev/null 2>&1; then
  echo "Error: npm was not found on your PATH."
  exit 1
fi

CURRENT_PREFIX=$(npm config get prefix)

# Use a user-writable prefix if the current npm global directory (or its lib dir) is not writable
if [ ! -w "$CURRENT_PREFIX" ] || { [ -d "${CURRENT_PREFIX}/lib" ] && [ ! -w "${CURRENT_PREFIX}/lib" ]; }; then
  USER_PREFIX="${HOME}/.npm-global"
  echo "Configuring user-local npm global directory at ${USER_PREFIX} (no sudo required)..."
  mkdir -p "${USER_PREFIX}"
  npm config set prefix "${USER_PREFIX}"
  CURRENT_PREFIX="${USER_PREFIX}"
fi

echo "Installing @thegetty/quire-cli into ${CURRENT_PREFIX}..."
npm install --global @thegetty/quire-cli

BIN_DIR="${CURRENT_PREFIX}/bin"
case ":${PATH}:" in
  *":${BIN_DIR}:"*)
    ;;
  *)
    PROFILE_FILE="${HOME}/.bashrc"
    if [ "${SHELL:-}" = "/bin/zsh" ] || [ -f "${HOME}/.zshrc" ]; then
      PROFILE_FILE="${HOME}/.zshrc"
    fi
    PATH_LINE="export PATH=\"${BIN_DIR}:\$PATH\""
    if [ -w "$PROFILE_FILE" ] || [ ! -e "$PROFILE_FILE" ]; then
      if ! grep -Fq "${BIN_DIR}" "$PROFILE_FILE" 2>/dev/null; then
        printf '\n# Added by Quire zero-admin installer\n%s\n' "$PATH_LINE" >> "$PROFILE_FILE"
        echo "Added ${BIN_DIR} to ${PROFILE_FILE} (open a new Terminal or run: source ${PROFILE_FILE})."
      fi
    else
      echo ""
      echo "Add Quire to your PATH by adding this line to ${PROFILE_FILE}:"
      echo "  ${PATH_LINE}"
      echo ""
    fi
    export PATH="${BIN_DIR}:${PATH}"
    ;;
esac

echo ""
echo "Verifying installation with 'quire doctor'..."
if command -v quire >/dev/null 2>&1; then
  quire doctor || true
else
  "${BIN_DIR}/quire" doctor || true
fi

echo ""
echo "Done! Start your first publication with: quire new"
