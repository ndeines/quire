# Zero-admin Quire CLI installer for Windows PowerShell (ndeines/quire experimental fork).
# Uses CurrentUser execution policy scope — never requires Administrator privileges.
# When run from a local clone of ndeines/quire, installs this fork's packages/cli.
$ErrorActionPreference = "Stop"

Write-Host "=== Quire Zero-Admin Installer (Windows — ndeines/quire fork) ===" -ForegroundColor Cyan

# Ensure user-level scripts (like npm's quire.ps1 shim) can run without Admin elevation
$currentPolicy = Get-ExecutionPolicy -Scope CurrentUser
if ($currentPolicy -eq "Undefined" -or $currentPolicy -eq "Restricted") {
  Write-Host "Setting PowerShell execution policy to RemoteSigned for your user account only (no admin required)..."
  Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned -Force
}

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  Write-Host "Error: Node.js is not installed." -ForegroundColor Red
  Write-Host "Download Node.js v22 LTS from https://nodejs.org/ and re-run this script."
  exit 1
}

$nodeMajor = [int](node -p "process.versions.node.split('.')[0]")
if ($nodeMajor -lt 22) {
  Write-Host "Warning: Detected Node.js $(node -v). Quire recommends Node.js v22 LTS." -ForegroundColor Yellow
}

$repoCliDir = if ($PSScriptRoot) { Join-Path (Split-Path $PSScriptRoot -Parent) "packages\cli" } else { "" }
if ($repoCliDir -and (Test-Path (Join-Path $repoCliDir "package.json"))) {
  Write-Host "Detected local ndeines/quire fork checkout at $repoCliDir."
  Write-Host "Installing experimental fork CLI into your user npm prefix..."
  npm install --global $repoCliDir
} else {
  Write-Host "Note: No local ndeines/quire checkout detected." -ForegroundColor Yellow
  Write-Host "Installing Getty's upstream published @thegetty/quire-cli from npm."
  Write-Host "To install this experimental fork instead, clone https://github.com/ndeines/quire and run scripts\install-quire.ps1 from the repo."
  npm install --global @thegetty/quire-cli
}

Write-Host ""
Write-Host "Verifying installation with 'quire doctor'..." -ForegroundColor Green
quire doctor

Write-Host ""
Write-Host "Done! Start your first publication with: quire new" -ForegroundColor Green
