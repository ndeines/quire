import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

/**
 * Return ordered candidate paths for system-installed Chrome / Chromium / Edge binaries
 * on macOS, Windows, and Linux so Paged.js PDF export can work without downloading a
 * duplicate Puppeteer Chromium binary on locked-down institutional machines.
 *
 * @param  {String} [platform=process.platform]
 * @param  {Object} [env=process.env]
 * @return {Array<{ label: String, path: String }>}
 */
export function getSystemBrowserCandidates(platform = process.platform, env = process.env) {
  if (platform === 'darwin') {
    return [
      { label: 'Google Chrome', path: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' },
      { label: 'Microsoft Edge', path: '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge' },
      { label: 'Chromium', path: '/Applications/Chromium.app/Contents/MacOS/Chromium' },
      { label: 'Brave Browser', path: '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser' }
    ]
  }

  if (platform === 'win32') {
    const programFiles = env.PROGRAMFILES || 'C:\\Program Files'
    const programFilesX86 = env['PROGRAMFILES(X86)'] || 'C:\\Program Files (x86)'
    const localAppData = env.LOCALAPPDATA || ''
    const candidates = [
      { label: 'Google Chrome', path: path.win32.join(programFiles, 'Google', 'Chrome', 'Application', 'chrome.exe') },
      { label: 'Google Chrome', path: path.win32.join(programFilesX86, 'Google', 'Chrome', 'Application', 'chrome.exe') },
      { label: 'Microsoft Edge', path: path.win32.join(programFilesX86, 'Microsoft', 'Edge', 'Application', 'msedge.exe') },
      { label: 'Microsoft Edge', path: path.win32.join(programFiles, 'Microsoft', 'Edge', 'Application', 'msedge.exe') }
    ]
    if (localAppData) {
      candidates.splice(2, 0, {
        label: 'Google Chrome (User)',
        path: path.win32.join(localAppData, 'Google', 'Chrome', 'Application', 'chrome.exe')
      })
    }
    return candidates
  }

  // Linux / BSD
  return [
    { label: 'Google Chrome', path: '/usr/bin/google-chrome' },
    { label: 'Google Chrome', path: '/usr/bin/google-chrome-stable' },
    { label: 'Chromium', path: '/usr/bin/chromium' },
    { label: 'Chromium', path: '/usr/bin/chromium-browser' },
    { label: 'Chromium (Snap)', path: '/snap/bin/chromium' },
    { label: 'Microsoft Edge', path: '/usr/bin/microsoft-edge' }
  ]
}

/**
 * Check whether Puppeteer's own managed Chrome cache has a browser installed.
 *
 * @param  {Object} [options]
 * @return {Boolean}
 */
export function hasPuppeteerChromeCache({ env = process.env, exists = fs.existsSync, readdir = fs.readdirSync } = {}) {
  const cacheDir = env.PUPPETEER_CACHE_DIR || path.join(os.homedir(), '.cache', 'puppeteer')
  const chromeDir = path.join(cacheDir, 'chrome')
  if (!exists(chromeDir)) return false
  try {
    return readdir(chromeDir).length > 0
  } catch {
    return false
  }
}

/**
 * Detect a usable Chrome / Chromium / Edge executable for Paged.js PDF generation.
 * Preference order:
 *   1. Explicit `PUPPETEER_EXECUTABLE_PATH` environment variable
 *   2. Puppeteer's managed Chrome cache
 *   3. System-installed Chrome / Edge / Chromium
 *
 * @param  {Object} [options]
 * @return {{ label: String, path: String|null, source: 'env'|'puppeteer-cache'|'system' }|null}
 */
export function detectPdfBrowser(options = {}) {
  const {
    env = process.env,
    exists = fs.existsSync,
    platform = process.platform,
    readdir = fs.readdirSync
  } = options

  if (env.PUPPETEER_EXECUTABLE_PATH && exists(env.PUPPETEER_EXECUTABLE_PATH)) {
    return {
      label: 'Custom Chrome/Chromium (PUPPETEER_EXECUTABLE_PATH)',
      path: env.PUPPETEER_EXECUTABLE_PATH,
      source: 'env'
    }
  }

  if (hasPuppeteerChromeCache({ env, exists, readdir })) {
    return {
      label: 'Paged.js (Puppeteer Chrome cached)',
      path: null,
      source: 'puppeteer-cache'
    }
  }

  for (const candidate of getSystemBrowserCandidates(platform, env)) {
    if (exists(candidate.path)) {
      return {
        label: `System ${candidate.label}`,
        path: candidate.path,
        source: 'system'
      }
    }
  }

  return null
}
