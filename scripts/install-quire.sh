#!/usr/bin/env bash
# Zero-admin Quire CLI installer for macOS and Linux.
# Never uses sudo or modifies system-owned directories.
set -euo pipefail

REQUIRED_MAJOR=22

echo "=== Quire Zero-Admin Installer (macOS / Linux) ==="

if ! command -v node >/dev/null 2>&1; then
  echo "Error: Node.js is not installed."
  echo "Download Node.js v22 LTS (no admin needed with nvm or official user installer): https://nodejs.org/"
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
    echo ""
    echo "Add Quire to your PATH by adding this line to ~/.zshrc (macOS) or ~/.bashrc (Linux):"
    echo "  export PATH=\"${BIN_DIR}:\$PATH\""
    echo ""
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
