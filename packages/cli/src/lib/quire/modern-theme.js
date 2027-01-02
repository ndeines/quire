import fs from 'fs-extra'
import path from 'node:path'

/**
 * Modern, Bulma-free, zero-Sass Quire stylesheet driven by CSS Custom Properties
 * that align 1:1 with `content/_data/theme.yaml` (`_includes/components/theme-styles.js`).
 */
export const MODERN_CSS = `/* ==========================================================================
   Quire Modern CSS Theme (Bulma-free, Zero-Sass, CSS Custom Properties)
   Wrapped in @layer quire-base so unlayered theme.yaml & custom.css overrides
   always win regardless of Vite stylesheet injection order.
   ========================================================================== */

@layer quire-fallback, quire-base;

@layer quire-base {
  :root {
    --gap: 8px;
    --quire-accent-color: #8c2d19;
    --quire-accent-contrast-color: #ffffff;
    --quire-background-color: #ffffff;
    --quire-secondary-background-color: #f6f4f0;
    --quire-text-color: #202124;
    --quire-muted-color: #5f6368;
    --quire-border-color: #e2dfd9;
    --quire-navbar-color: #ffffff;
    --quire-navbar-text-color: #202124;
    --quire-menu-color: #1c1e21;
    --quire-menu-text-color: #f5f5f5;
    --quire-cover-start: #1f3344;
    --quire-cover-end: #426178;
    --quire-cover-text-color: #ffffff;
    --quire-body-font: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    --quire-heading-font: Georgia, "Times New Roman", serif;
    --quire-base-font-size: 17px;
    --quire-print-base-font-size: 10pt;
    --quire-line-height: 1.68;
    --quire-content-max-width: 760px;
    --quire-navbar-height: 3.5rem;
  }

  *, *::before, *::after {
    box-sizing: border-box;
  }

  html {
    font-size: var(--quire-base-font-size);
    scroll-behavior: smooth;
  }

  body {
    margin: 0;
    background-color: var(--quire-background-color);
    color: var(--quire-text-color);
    font-family: var(--quire-body-font);
    line-height: var(--quire-line-height);
    -webkit-font-smoothing: antialiased;
    overflow-x: clip;
  }

  img, svg, video {
    max-width: 100%;
    height: auto;
  }

  [hidden],
  .is-hidden {
    display: none !important;
  }

  a {
    color: var(--quire-accent-color);
    text-decoration-thickness: 1px;
    text-underline-offset: 0.16em;
  }

  a:hover {
    opacity: 0.85;
  }

  .visually-hidden {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    white-space: nowrap;
    border: 0;
  }

  /* Constrain all UI SVG icons globally so unstyled SVGs never inflate */
  svg.quire-icon,
  .quire-navbar svg,
  .quire-contents-buttons svg,
  .quire-contents-list svg,
  .quire-cover__more svg,
  .quire-menu svg,
  .quire-search svg,
  .quire-download__link__icon,
  .quire-citation__button svg,
  .quire-entry__tombstone svg {
    width: 1.1em;
    height: 1.1em;
    fill: currentColor;
    flex-shrink: 0;
    display: inline-block;
    vertical-align: middle;
  }

  /* Layout shell */
  .quire {
    min-height: 100vh;
    display: flex;
    flex-direction: column;
  }

  .quire__primary {
    flex: 1 0 auto;
    padding-top: var(--quire-navbar-height);
  }

  /* Navigation bar */
  .quire-navbar {
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    z-index: 40;
    height: var(--quire-navbar-height);
    background-color: var(--quire-navbar-color);
    color: var(--quire-navbar-text-color);
    border-bottom: 1px solid var(--quire-border-color);
  }

  .quire-navbar-skip-link {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    white-space: nowrap;
    border: 0;
  }

  .quire-navbar-skip-link:focus,
  .quire-navbar-skip-link:focus-visible {
    position: fixed;
    top: 0.5rem;
    left: 0.5rem;
    z-index: 100;
    width: auto;
    height: auto;
    margin: 0;
    padding: 0.5rem 0.9rem;
    overflow: visible;
    clip: auto;
    white-space: normal;
    background-color: var(--quire-accent-color);
    color: var(--quire-accent-contrast-color, #ffffff);
    border-radius: 4px;
    font-weight: 600;
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.25);
  }

  .quire-navbar-controls {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    align-items: center;
    height: 100%;
    padding: 0 1rem;
    gap: 0.75rem;
  }

  .quire-navbar-controls__left {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }

  .quire-navbar-controls__center {
    display: flex;
    align-items: center;
    justify-content: center;
    min-width: 0;
    overflow: hidden;
  }

  .quire-navbar-controls__right {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 0.5rem;
  }

  .quire-navbar-page-controls {
    display: flex;
    align-items: center;
    justify-content: center;
    list-style: none;
    margin: 0;
    padding: 0;
    gap: 1rem;
    min-width: 0;
    max-width: 100%;
  }

  .quire-navbar-page-controls__item {
    min-width: 0;
    display: flex;
    align-items: center;
  }

  .quire-navbar-page-controls__item.quire-home-page {
    flex-shrink: 0;
  }

  .quire-navbar button,
  .quire-navbar a {
    color: var(--quire-navbar-text-color);
    background: transparent;
    border: 0;
    cursor: pointer;
    font: inherit;
    font-size: 0.9rem;
    text-decoration: none;
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    min-width: 0;
    max-width: 100%;
    white-space: nowrap;
  }

  .quire-navbar-page-controls__label {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .quire-navbar-button {
    padding: 0.35rem;
    border-radius: 4px;
    flex-shrink: 0;
  }

  .quire-navbar-button:hover {
    background-color: color-mix(in srgb, var(--quire-navbar-text-color) 10%, transparent);
  }

  @media (max-width: 640px) {
    .quire-navbar-controls {
      padding: 0 0.5rem;
      gap: 0.35rem;
    }

    .quire-navbar-page-controls {
      gap: 0.5rem;
    }

    .quire-navbar-page-controls__item.quire-previous-page a,
    .quire-navbar-page-controls__item.quire-next-page a {
      max-width: 31vw;
      font-size: 0.8rem;
    }
  }

  .quire-progress-bar {
    position: absolute;
    bottom: 0;
    left: 0;
    right: 0;
    height: 3px;
    background: transparent;
    overflow: hidden;
    pointer-events: none;
  }

  .quire-progress-bar div {
    height: 100%;
    background-color: var(--quire-accent-color);
    transition: width 0.2s ease;
  }

  .quire-progress-bar span {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    white-space: nowrap;
  }

  /* Slide-out menu */
  .quire__secondary {
    position: fixed;
    top: 0;
    right: 0;
    bottom: 0;
    width: min(22rem, 90vw);
    background-color: var(--quire-menu-color);
    color: var(--quire-menu-text-color);
    border-left: 1px solid color-mix(in srgb, var(--quire-menu-text-color) 14%, transparent);
    z-index: 60;
    transform: translateX(100%);
    transition: transform 0.22s ease, box-shadow 0.22s ease;
    overflow-y: auto;
    padding: 1.25rem 1.5rem 2rem;
  }

  .quire__secondary.is-expanded {
    transform: translateX(0);
    box-shadow: -10px 0 36px rgba(0, 0, 0, 0.45), 0 0 0 100vmax rgba(0, 0, 0, 0.36);
  }

  .quire-menu__close-wrap {
    display: flex;
    justify-content: flex-end;
    margin-bottom: 0.5rem;
  }

  .quire-menu__close {
    background: transparent;
    border: 1px solid color-mix(in srgb, var(--quire-menu-text-color) 24%, transparent);
    color: var(--quire-menu-text-color);
    border-radius: 4px;
    width: 2.25rem;
    height: 2.25rem;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    transition: background-color 0.15s ease, border-color 0.15s ease;
  }

  .quire-menu__close:hover {
    background-color: color-mix(in srgb, var(--quire-menu-text-color) 12%, transparent);
    border-color: var(--quire-menu-text-color);
  }

  .quire-menu__header {
    padding-bottom: 1rem;
    margin-bottom: 1rem;
    border-bottom: 1px solid color-mix(in srgb, var(--quire-menu-text-color) 15%, transparent);
  }

  .quire-menu__header__title {
    font-family: var(--quire-heading-font);
    font-size: 1.2rem;
    line-height: 1.3;
    margin: 0 0 0.35rem;
    color: var(--quire-menu-text-color);
  }

  .quire-menu__header__contributors {
    font-size: 0.88rem;
    opacity: 0.8;
    font-style: italic;
  }

  .quire-menu a,
  .quire-menu .title {
    color: var(--quire-menu-text-color);
    text-decoration: none;
  }

  .quire-menu ul,
  .quire-menu ol {
    list-style: none;
    padding-left: 0;
    margin: 0.5rem 0 1.25rem;
  }

  .quire-menu li {
    margin: 0.2rem 0;
  }

  .quire-menu li a {
    display: block;
    padding: 0.35rem 0.65rem;
    border-radius: 4px;
    border-left: 2px solid transparent;
    font-size: 0.94rem;
    line-height: 1.4;
    transition: background-color 0.15s ease, border-color 0.15s ease;
  }

  .quire-menu li a:hover {
    background-color: color-mix(in srgb, var(--quire-menu-text-color) 10%, transparent);
    opacity: 1;
  }

  .quire-menu li a.active,
  .quire-menu li a[aria-current="page"] {
    border-left-color: var(--quire-accent-color);
    background-color: color-mix(in srgb, var(--quire-menu-text-color) 12%, transparent);
    font-weight: 600;
  }

  .quire-menu li li {
    padding-left: 0.9rem;
    opacity: 0.92;
  }

  .quire-menu__formats {
    margin-top: 1.5rem;
    padding-top: 1rem;
    border-top: 1px solid color-mix(in srgb, var(--quire-menu-text-color) 15%, transparent);
    font-size: 0.82rem;
  }

  .quire-menu__formats h6 {
    margin: 0 0 0.65rem;
    font-size: 0.72rem;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    opacity: 0.7;
  }

  .cite-this {
    margin-bottom: 0.75rem;
  }

  .cite-this__heading {
    display: block;
    font-weight: 600;
    margin-bottom: 0.15rem;
  }

  .cite-this__text {
    display: block;
    opacity: 0.82;
    line-height: 1.45;
  }

  .quire-menu__footer {
    margin-top: 1.5rem;
    padding-top: 1rem;
    border-top: 1px solid color-mix(in srgb, var(--quire-menu-text-color) 15%, transparent);
    font-size: 0.8rem;
    opacity: 0.78;
  }

  /* Search overlay */
  .quire-search {
    display: none;
    position: fixed;
    inset: 0;
    z-index: 70;
    background: rgba(20, 22, 26, 0.85);
    padding: 4rem 1.5rem;
    overflow-y: auto;
  }

  .quire-search.is-active {
    display: block;
  }

  .quire-search__close-button {
    max-width: var(--quire-content-max-width);
    margin: 0 auto 0.75rem;
    display: flex;
    justify-content: flex-end;
  }

  .quire-search__close-button button {
    background: transparent;
    border: 1px solid rgba(255, 255, 255, 0.35);
    color: #ffffff;
    border-radius: 4px;
    padding: 0.45rem 0.65rem;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }

  .quire-search__inner {
    max-width: var(--quire-content-max-width);
    margin: 0 auto;
    background: var(--quire-background-color);
    color: var(--quire-text-color);
    padding: 2rem;
    border-radius: 8px;
    border: 1px solid var(--quire-border-color);
  }

  .quire-search .input-bar {
    position: relative;
    display: flex;
    align-items: center;
  }

  .quire-search .input-bar > span {
    position: absolute;
    right: 0.85rem;
    color: var(--quire-muted-color);
    pointer-events: none;
    display: inline-flex;
  }

  .quire-search input,
  .quire-search__input {
    width: 100%;
    font: inherit;
    font-size: 1.05rem;
    padding: 0.75rem 2.75rem 0.75rem 1rem;
    border: 1px solid var(--quire-border-color);
    border-radius: 6px;
    background-color: var(--quire-background-color);
    color: var(--quire-text-color);
  }

  /* Cover hero */
  .quire-cover__hero {
    background-color: var(--quire-cover-start);
    background-image: linear-gradient(110deg, var(--quire-cover-start), var(--quire-cover-end));
    color: var(--quire-cover-text-color);
    min-height: calc(100vh - var(--quire-navbar-height));
    display: flex;
    align-items: center;
    justify-content: center;
    text-align: center;
    padding: 4.5rem 1.5rem;
    position: relative;
    overflow: hidden;
    isolation: isolate;
  }

  .quire-cover__hero-image {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    max-width: none;
    object-fit: cover;
    object-position: center;
    z-index: 0;
  }

  .quire-cover__hero::after {
    content: "";
    position: absolute;
    inset: 0;
    z-index: 1;
    background: linear-gradient(
      180deg,
      rgba(10, 14, 20, 0.34) 0%,
      rgba(10, 14, 20, 0.62) 55%,
      rgba(10, 14, 20, 0.76) 100%
    );
    pointer-events: none;
  }

  .quire-cover__hero-body {
    position: relative;
    z-index: 2;
    width: 100%;
    max-width: min(52rem, 100%);
    margin: 0 auto;
    color: var(--quire-cover-text-color);
  }

  .quire-cover__hero .title {
    font-family: var(--quire-heading-font);
    font-size: clamp(2.1rem, 4.5vw, 3.6rem);
    font-weight: 700;
    line-height: 1.15;
    margin: 0 0 0.75rem;
    color: var(--quire-cover-text-color);
    text-shadow: 0 2px 18px rgba(0, 0, 0, 0.35);
  }

  .quire-cover__hero .subtitle {
    display: block;
    font-size: clamp(1.1rem, 2vw, 1.45rem);
    font-weight: 400;
    opacity: 0.92;
    margin: 0.65rem 0 0;
    color: var(--quire-cover-text-color);
  }

  .quire-cover__hero .reading-line {
    font-size: 1.05rem;
    max-width: 40rem;
    margin: 1rem auto 0;
    opacity: 0.9;
    color: var(--quire-cover-text-color);
  }

  .quire-cover__hero .contributor {
    font-size: 1.05rem;
    margin-top: 1.35rem;
    opacity: 0.92;
    color: var(--quire-cover-text-color);
  }

  .quire-cover__more {
    display: flex;
    justify-content: center;
    padding: 1.1rem 1.5rem;
    background-color: var(--quire-background-color);
    border-bottom: 1px solid var(--quire-border-color);
  }

  .quire-cover__more a {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 2.75rem;
    height: 2.75rem;
    border-radius: 999px;
    border: 1px solid var(--quire-border-color);
    color: var(--quire-text-color);
    text-decoration: none;
    transition: border-color 0.15s ease, color 0.15s ease, transform 0.15s ease;
  }

  .quire-cover__more a:hover {
    border-color: var(--quire-accent-color);
    color: var(--quire-accent-color);
    transform: translateY(2px);
    opacity: 1;
  }

  /* Page headers & reading body */
  .quire-page__header {
    background-color: var(--quire-secondary-background-color);
    padding: 3rem 1.5rem 2.25rem;
    border-bottom: 1px solid var(--quire-border-color);
  }

  .quire-page__header .hero-body,
  .quire-page__content .container {
    max-width: var(--quire-content-max-width);
    width: 100%;
    margin: 0 auto;
  }

  .quire-page__header .title,
  .quire-page__header__title,
  .quire-page:not(.quire-cover) h1,
  .quire-page h2,
  .quire-page h3,
  .quire-page h4 {
    font-family: var(--quire-heading-font);
    line-height: 1.25;
    color: var(--quire-text-color);
  }

  .quire-page__header .title,
  .quire-page__header__title {
    font-size: clamp(1.85rem, 3.2vw, 2.5rem);
    margin: 0 0 0.5rem;
  }

  .quire-page__header__title .label {
    display: block;
    font-family: var(--quire-body-font);
    font-size: 0.78rem;
    font-weight: 700;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--quire-accent-color);
    margin-bottom: 0.45rem;
  }

  .quire-page__header__contributor {
    margin-top: 0.5rem;
    font-size: 0.96rem;
    color: var(--quire-muted-color);
  }

  .quire-page__content {
    padding: 2.5rem 1.5rem 3.5rem;
    background-color: var(--quire-background-color);
  }

  .quire-page__content p {
    margin: 0 0 1.25em;
  }

  .quire-page__content h2 {
    font-size: clamp(1.35rem, 2.2vw, 1.7rem);
    margin: 2.25rem 0 0.75rem;
  }

  .quire-page__content h3 {
    font-size: clamp(1.12rem, 1.8vw, 1.32rem);
    margin: 1.75rem 0 0.6rem;
  }

  .quire-page__content blockquote {
    margin: 1.5rem 0;
    padding: 0.5rem 1.25rem;
    border-left: 3px solid var(--quire-accent-color);
    color: var(--quire-muted-color);
  }

  .quire-page__content code {
    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    font-size: 0.88em;
    padding: 0.12em 0.38em;
    border-radius: 4px;
    background-color: var(--quire-secondary-background-color);
    border: 1px solid var(--quire-border-color);
  }

  .quire-page__content pre {
    padding: 1rem 1.25rem;
    overflow-x: auto;
    border-radius: 6px;
    background-color: var(--quire-secondary-background-color);
    border: 1px solid var(--quire-border-color);
    margin: 1.5rem 0;
  }

  .quire-page__content pre code {
    padding: 0;
    border: 0;
    background: transparent;
  }

  .quire-page__content table {
    width: 100%;
    border-collapse: collapse;
    margin: 1.5rem 0;
    font-size: 0.94rem;
  }

  .quire-page__content th,
  .quire-page__content td {
    padding: 0.6rem 0.85rem;
    border-bottom: 1px solid var(--quire-border-color);
    text-align: left;
    vertical-align: top;
  }

  .quire-page__content th {
    font-weight: 600;
    color: var(--quire-muted-color);
  }

  .quire-page__content dl dt {
    font-weight: 600;
    margin-top: 0.9rem;
    color: var(--quire-text-color);
  }

  .quire-page__content dl dd {
    margin: 0.2rem 0 0.75rem 1.25rem;
    color: var(--quire-muted-color);
  }

  /* Inline citations & popovers */
  .quire-citation {
    position: relative;
    display: inline;
    font-style: normal;
  }

  .quire-citation__button {
    color: var(--quire-accent-color);
    border-bottom: 1px dotted var(--quire-accent-color);
    cursor: pointer;
    background: transparent;
    border-top: 0;
    border-left: 0;
    border-right: 0;
    padding: 0;
    font: inherit;
  }

  .quire-citation__content {
    position: absolute;
    bottom: calc(100% + 0.55rem);
    left: 50%;
    transform: translateX(-50%);
    width: min(24rem, 86vw);
    padding: 0.8rem 1rem;
    background-color: var(--quire-background-color);
    color: var(--quire-text-color);
    border: 1px solid var(--quire-border-color);
    border-radius: 6px;
    box-shadow: 0 10px 28px rgba(0, 0, 0, 0.2);
    font-family: var(--quire-body-font);
    font-size: 0.85rem;
    line-height: 1.48;
    font-style: normal;
    z-index: 50;
  }

  /* Figures & captions */
  .q-figure {
    margin: 2rem 0;
  }

  .q-figure__caption {
    margin-top: 0.6rem;
    font-size: 0.88rem;
    color: var(--quire-muted-color);
    line-height: 1.45;
  }

  /* Table of Contents (list & grid presentations) */
  .quire-contents-list ul,
  .quire-contents-list ol {
    list-style: none;
    padding: 0;
    margin: 1.5rem 0;
  }

  .quire-contents-list.list .page-item > a,
  .quire-contents-list.list .section-item > a,
  .quire-contents-list.abstract .page-item > a,
  .quire-contents-list.abstract .section-item > a,
  .quire-contents-list.brief .page-item > a,
  .quire-contents-list.brief .section-item > a {
    display: flex;
    align-items: baseline;
    justify-content: flex-start;
    flex-wrap: wrap;
    gap: 0.35rem;
    padding: 0.75rem 0.25rem;
    border-bottom: 1px solid var(--quire-border-color);
    text-decoration: none;
    color: var(--quire-text-color);
    font-weight: 500;
  }

  .quire-contents-list.list .page-item > a:hover,
  .quire-contents-list.list .section-item > a:hover,
  .quire-contents-list.abstract .page-item > a:hover,
  .quire-contents-list.abstract .section-item > a:hover,
  .quire-contents-list.brief .page-item > a:hover,
  .quire-contents-list.brief .section-item > a:hover {
    color: var(--quire-accent-color);
    opacity: 1;
  }

  .quire-contents-list .arrow {
    display: inline-flex;
    align-items: center;
    color: var(--quire-accent-color);
    flex-shrink: 0;
    margin-left: auto;
    padding-left: 0.75rem;
  }

  .quire-contents-list .contributor {
    color: var(--quire-muted-color);
    font-weight: 400;
  }

  .quire-contents-list .abstract-text {
    font-size: 0.9rem;
    color: var(--quire-muted-color);
    margin: 0.35rem 0 0.9rem;
  }

  .quire-contents-list li ol,
  .quire-contents-list li ul {
    margin: 0.25rem 0 0.75rem 1.25rem;
  }

  .quire-contents-list.grid .table-of-contents-list,
  .quire-contents-list.grid > ol,
  .quire-contents-list.grid > ul {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(230px, 1fr));
    gap: 1.5rem;
  }

  .quire-contents-list.grid .page-item {
    border: 1px solid var(--quire-border-color);
    border-radius: 6px;
    background-color: var(--quire-background-color);
    overflow: hidden;
    display: flex;
    flex-direction: column;
  }

  .quire-contents-list.grid .card-image img {
    width: 100%;
    aspect-ratio: 4 / 3;
    object-fit: cover;
    display: block;
  }

  .quire-contents-list.grid .card-content {
    padding: 1rem;
  }

  /* Catalogue / objects grid */
  .object-cards-list {
    list-style: none;
    padding: 0;
    margin: 1.5rem 0;
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
    gap: 1.25rem;
    align-items: stretch;
  }

  .object-cards-list > li {
    display: flex;
    flex-direction: column;
  }

  /* Catalogue entry (standard & side-by-side) */
  .quire-entry .side-by-side,
  .quire-entry.side-by-side {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    min-height: calc(100vh - var(--quire-navbar-height));
  }

  .quire-entry__image-wrap {
    background-color: var(--quire-secondary-background-color);
    padding: 1.25rem;
    display: flex;
    align-items: center;
    justify-content: center;
    position: relative;
  }

  .quire-entry__lightbox {
    width: 100%;
    height: 100%;
    display: flex;
    align-items: center;
    justify-content: center;
    position: relative;
  }

  @media (min-width: 960px) {
    .quire-entry .side-by-side,
    .quire-entry.side-by-side {
      grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    }

    .quire-entry .side-by-side .quire-entry__image-wrap,
    .quire-entry.side-by-side .quire-entry__image-wrap {
      position: sticky;
      top: var(--quire-navbar-height);
      height: calc(100vh - var(--quire-navbar-height));
      overflow: hidden;
      padding: 1.75rem;
    }
  }

  .quire-entry__header {
    padding: 2rem 1.5rem 1.25rem;
    background-color: var(--quire-secondary-background-color);
    border-bottom: 1px solid var(--quire-border-color);
  }

  .quire-entry__header .container,
  .quire-entry__tombstone .container {
    max-width: var(--quire-content-max-width);
    width: 100%;
    margin: 0 auto;
  }

  .quire-entry__tombstone {
    margin: 0;
    padding: 1.25rem 1.5rem;
    background-color: var(--quire-background-color);
    border-bottom: 1px solid var(--quire-border-color);
  }

  .quire-entry__tombstone table {
    width: 100%;
    border-collapse: collapse;
    font-size: 0.94rem;
    margin: 0;
  }

  .quire-entry__tombstone tr {
    border-bottom: 1px solid var(--quire-border-color);
  }

  .quire-entry__tombstone tr:last-child {
    border-bottom: 0;
  }

  .quire-entry__tombstone th {
    text-align: left;
    font-weight: 600;
    color: var(--quire-muted-color);
    padding: 0.55rem 1.25rem 0.55rem 0;
    width: 34%;
    vertical-align: top;
  }

  .quire-entry__tombstone td {
    padding: 0.55rem 0;
    vertical-align: top;
  }

  .quire-entry__content {
    background-color: var(--quire-background-color);
  }

  .quire-entry__content .quire-page__content {
    padding: 1.75rem 1.5rem 2.5rem;
  }

  @media (max-width: 640px) {
    .quire-entry__header {
      padding: 1.5rem 1.25rem 1rem;
    }

    .quire-entry__tombstone {
      padding: 1rem 1.25rem;
    }

    .quire-entry__tombstone th {
      width: 38%;
      padding-right: 1rem;
    }

    .quire-entry__content .quire-page__content {
      padding: 1.5rem 1.25rem 2rem;
    }
  }

  /* Lightbox & modal (light DOM + inactive modal hiding) */
  q-modal {
    display: none;
  }

  q-modal[data-modal-active="true"] {
    display: block;
    position: fixed;
    inset: 0;
    z-index: 100;
    background: rgba(16, 18, 22, 0.96);
    color: #ffffff;
  }

  q-modal .q-modal__close-button {
    position: fixed;
    top: 1rem;
    right: 1rem;
    z-index: 110;
    width: 2.5rem;
    height: 2.5rem;
    border-radius: 999px;
    border: 1px solid rgba(255, 255, 255, 0.35);
    background: rgba(16, 18, 22, 0.72);
    color: #ffffff;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }

  q-modal .q-modal__close-button::before {
    content: "\\00d7";
    font-size: 1.5rem;
    line-height: 1;
  }

  q-lightbox {
    display: block;
    width: 100%;
    position: relative;
    --atlas-z-index: 0;
    --atlas-container-width: 100%;
    --atlas-container-height: 100%;
  }

  q-lightbox .q-lightbox-slides__slide {
    display: none;
  }

  q-lightbox .q-lightbox-slides__slide[data-lightbox-current] {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.75rem;
  }

  q-lightbox .q-lightbox-slides__element {
    width: 100%;
    display: flex;
    justify-content: center;
    align-items: center;
    position: relative;
  }

  q-lightbox .q-lightbox-slides__element img {
    max-height: 68vh;
    width: auto;
    object-fit: contain;
    border-radius: 3px;
  }

  q-lightbox .q-lightbox-slides__element canvas-panel,
  q-lightbox .q-lightbox-slides__element image-service {
    display: block;
    width: 100%;
    max-width: 100%;
    min-height: min(58vh, 500px);
    height: min(64vh, 560px);
    position: relative;
  }

  @media (max-width: 640px) {
    q-lightbox .q-lightbox-slides__element canvas-panel,
    q-lightbox .q-lightbox-slides__element image-service {
      aspect-ratio: 4 / 3;
      height: auto;
      min-height: 240px;
    }
  }

  q-lightbox .q-figure-slides__slide-ui {
    width: 100%;
    max-width: 38rem;
    text-align: center;
  }

  q-lightbox .q-lightbox-slides__caption {
    font-size: 0.88rem;
    color: var(--quire-muted-color);
    line-height: 1.45;
  }

  q-lightbox .q-lightbox-slides__caption-label {
    font-weight: 600;
    color: var(--quire-text-color);
    margin-right: 0.35rem;
  }

  q-lightbox .q-lightbox-ui {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    margin-top: 0.5rem;
  }

  .q-lightbox-ui__fullscreen-button,
  .q-lightbox-ui__navigation-button,
  .canvaspanel-ui__zoom-button {
    width: 2.25rem;
    height: 2.25rem;
    border-radius: 4px;
    border: 1px solid var(--quire-border-color);
    background-color: var(--quire-background-color);
    color: var(--quire-text-color);
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 1rem;
    line-height: 1;
    transition: border-color 0.15s ease, color 0.15s ease, opacity 0.15s ease;
  }

  .q-lightbox-ui__fullscreen-button:hover,
  .q-lightbox-ui__navigation-button:hover,
  .canvaspanel-ui__zoom-button:hover:not(:disabled) {
    border-color: var(--quire-accent-color);
    color: var(--quire-accent-color);
  }

  .canvaspanel-ui__zoom-button:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }

  .q-lightbox-ui__fullscreen-button::before {
    content: "\\2922";
  }

  .q-lightbox-ui__navigation-button--previous::before {
    content: "\\2039";
    font-size: 1.35rem;
  }

  .q-lightbox-ui__navigation-button--next::before {
    content: "\\203a";
    font-size: 1.35rem;
  }

  .canvaspanel-ui__zoom {
    display: flex;
    gap: 0.35rem;
    position: absolute;
    top: 0.65rem;
    right: 0.65rem;
    z-index: 20;
  }

  .canvaspanel-ui__zoom-button--in::before {
    content: "+";
    font-weight: 600;
  }

  .canvaspanel-ui__zoom-button--out::before {
    content: "\\2212";
    font-weight: 600;
  }

  /* Footnotes & bibliography */
  .footnotes {
    margin-top: 3rem;
    padding-top: 1.25rem;
    border-top: 1px solid var(--quire-border-color);
    font-size: 0.9rem;
  }

  .quire-page__content__references {
    margin-top: 2.5rem;
    padding-top: 1.25rem;
    border-top: 1px solid var(--quire-border-color);
  }

  /* Page navigation buttons */
  .quire-contents-buttons {
    margin: 2.5rem auto 0;
    max-width: var(--quire-content-max-width);
    padding-top: 1.5rem;
    border-top: 1px solid var(--quire-border-color);
  }

  .quire-contents-buttons ul {
    list-style: none;
    padding: 0;
    margin: 0;
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 1rem;
  }

  .quire-contents-buttons .quire-nav-button.next {
    margin-left: auto;
  }

  .quire-contents-buttons a {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.45rem;
    min-height: 2.75rem;
    padding: 0.55rem 1.15rem;
    border: 1px solid var(--quire-border-color);
    border-radius: 6px;
    background-color: var(--quire-background-color);
    color: var(--quire-text-color);
    font-size: 0.94rem;
    font-weight: 500;
    text-decoration: none;
    white-space: nowrap;
    transition: border-color 0.15s ease, color 0.15s ease, background-color 0.15s ease;
  }

  .quire-contents-buttons a:hover {
    border-color: var(--quire-accent-color);
    color: var(--quire-accent-color);
    background-color: var(--quire-secondary-background-color);
    opacity: 1;
  }

  /* Print / Paged.js PDF */
  @page {
    size: 8.5in 11in;
    margin: 0.85in 0.8in 0.95in 0.95in;
    @top-right {
      content: string(quire-page-title);
      font-size: 8pt;
      color: #555555;
    }
    @bottom-center {
      content: counter(page);
      font-size: 8.5pt;
      color: #444444;
    }
  }

  @page :first {
    @top-right { content: none; }
    @bottom-center { content: none; }
  }

  @page frontmatter {
    @top-right { content: none; }
    @bottom-center { content: none; }
  }

  @media print {
    html, body {
      font-size: var(--quire-print-base-font-size, 10pt);
      line-height: 1.48;
      color: #111111;
      background: #ffffff;
    }

    .quire-navbar,
    .quire-navbar-skip-link,
    .quire__secondary,
    .quire-search,
    .quire-contents-buttons,
    .quire-cover__more,
    .q-lightbox-ui,
    .canvaspanel-ui__zoom,
    q-modal {
      display: none !important;
    }

    .quire__primary {
      padding-top: 0;
    }

    .quire-page {
      string-set: quire-page-title attr(data-footer-page-title);
    }

    .quire-page + .quire-page {
      break-before: page;
    }

    .quire-cover,
    #page-pdf-epub-half-title,
    #page-pdf-epub-title,
    #page-pdf-epub-copyright {
      page: frontmatter;
    }

    .quire-page__header {
      background: transparent;
      border-bottom: 1px solid #cccccc;
      padding: 0 0 0.75rem;
      margin-bottom: 1rem;
    }

    .quire-page__content {
      padding: 0;
      background: #ffffff;
    }

    .quire-entry .side-by-side,
    .quire-entry.side-by-side {
      display: block;
    }

    .quire-entry__header,
    .quire-entry__tombstone {
      background: transparent;
      padding-left: 0;
      padding-right: 0;
    }

    a {
      color: inherit;
      text-decoration: none;
    }

    figure, .q-figure {
      break-inside: avoid;
    }
  }
}
`

export const MODERN_EPUB_CSS = `/* Quire Modern EPUB 3.0 Stylesheet (Zero-Sass) */
body {
  font-family: Georgia, "Times New Roman", serif;
  line-height: 1.55;
  margin: 1em;
}

h1, h2, h3, h4 {
  font-weight: 700;
  line-height: 1.25;
  page-break-after: avoid;
  break-after: avoid;
}

.label {
  display: block;
  font-size: 0.78em;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  margin-bottom: 0.35em;
}

img {
  max-width: 100%;
  height: auto;
}

figure {
  margin: 1.25em 0;
  page-break-inside: avoid;
  break-inside: avoid;
}

figcaption {
  font-size: 0.88em;
  margin-top: 0.4em;
  opacity: 0.78;
}

blockquote {
  margin: 1em 1.5em;
  font-style: italic;
}

table {
  width: 100%;
  border-collapse: collapse;
  margin: 1em 0;
  font-size: 0.92em;
}

th, td {
  text-align: left;
  vertical-align: top;
  padding: 0.4em 0.6em 0.4em 0;
  border-bottom: 1px solid #d8d8d8;
}

th {
  font-weight: 700;
  width: 34%;
}

dl dt {
  font-weight: 700;
  margin-top: 0.75em;
}

dl dd {
  margin: 0.2em 0 0.6em 1.25em;
}

code {
  font-family: monospace;
  font-size: 0.88em;
}

pre {
  padding: 0.75em;
  border: 1px solid #d8d8d8;
  overflow-x: auto;
}

.footnotes {
  margin-top: 2em;
  padding-top: 0.75em;
  border-top: 1px solid #cccccc;
  font-size: 0.88em;
}
`

export const MODERN_LIGHTBOX_CSS = `/* Quire Modern Lightbox Component Styles (Zero-Sass) */
:host {
  display: block;
  width: 100%;
  position: relative;
}

.q-lightbox {
  position: relative;
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
}

.q-lightbox-slides {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
}

::slotted(.q-lightbox-slides__slide) {
  display: none;
  width: 100%;
}

::slotted(.q-lightbox-slides__slide[data-lightbox-current]) {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.75rem;
}

::slotted(.q-lightbox-ui) {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  margin-top: 0.5rem;
}
`

/**
 * Detect whether a Quire publication uses the modern, Bulma-free CSS-variables theme
 * (`content/_assets/styles/modern.css` present and legacy `application.scss` absent).
 *
 * @param  {String} projectPath
 * @return {Boolean}
 */
export function isModernCssProject(projectPath) {
  const stylesDir = path.join(projectPath, 'content', '_assets', 'styles')
  return fs.existsSync(path.join(stylesDir, 'modern.css')) && !fs.existsSync(path.join(stylesDir, 'application.scss'))
}

/**
 * Rewrite Vite JS entry stylesheet imports in `content/_assets/javascript/application/index.js`
 * from legacy `.scss` files to `modern.css` + `custom.css`.
 *
 * @param  {String} projectPath
 */
export function rewriteAppJsForModernCss(projectPath) {
  const jsEntry = path.join(projectPath, 'content', '_assets', 'javascript', 'application', 'index.js')
  if (!fs.existsSync(jsEntry)) return

  const lines = fs.readFileSync(jsEntry, 'utf8').split(/\r?\n/)
  const updatedLines = []
  for (const line of lines) {
    if (/^\s*import\s+['"]\.\.\/\.\.\/fonts\/index\.scss['"]\s*;?\s*$/.test(line)) continue
    if (/^\s*import\s+['"]\.\.\/\.\.\/styles\/screen\.scss['"]\s*;?\s*$/.test(line)) continue
    if (/^\s*import\s+['"]\.\.\/\.\.\/styles\/application\.scss['"]\s*;?\s*$/.test(line)) {
      updatedLines.push('import \'../../styles/modern.css\'')
      continue
    }
    updatedLines.push(line)
  }
  fs.writeFileSync(jsEntry, updatedLines.join('\n'))
}

/**
 * Recursively remove legacy `.scss` and `.sass` files under a directory so `--modern-css`
 * projects have zero dead Sass partials left behind as editing traps.
 *
 * @param  {String} dirPath
 */
function removeLegacySassFilesRecursive(dirPath) {
  if (!fs.existsSync(dirPath)) return
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const full = path.join(dirPath, entry.name)
    if (entry.isDirectory()) {
      removeLegacySassFilesRecursive(full)
      if (fs.readdirSync(full).length === 0) {
        fs.removeSync(full)
      }
    } else if (entry.isFile() && /\.(scss|sass)$/i.test(entry.name)) {
      fs.removeSync(full)
    }
  }
}

/**
 * Convert a scaffolded Quire project to the modern, Bulma-free, zero-Sass CSS-variables theme.
 *
 * - Installs `content/_assets/styles/modern.css`, `epub.css`, and `components/q-lightbox.css`
 * - Removes ALL legacy Bulma/Sass `.scss`/`.sass` files under `content/_assets/styles/` and
 *   `content/_assets/fonts/index.scss` so zero Sass is compiled and no dead partials remain
 * - Updates `content/_assets/javascript/application/index.js` imports to load `modern.css`
 *
 * @param  {String} projectPath
 */
export function applyModernCssTheme(projectPath) {
  const assetsDir = path.join(projectPath, 'content', '_assets')
  const stylesDir = path.join(assetsDir, 'styles')
  const componentsDir = path.join(stylesDir, 'components')

  // Remove all legacy .scss / .sass files before writing clean plain-CSS assets
  removeLegacySassFilesRecursive(stylesDir)
  const legacyFontsScss = path.join(assetsDir, 'fonts', 'index.scss')
  if (fs.existsSync(legacyFontsScss)) {
    fs.removeSync(legacyFontsScss)
  }

  fs.ensureDirSync(componentsDir)
  fs.writeFileSync(path.join(stylesDir, 'modern.css'), MODERN_CSS)
  fs.writeFileSync(path.join(stylesDir, 'epub.css'), MODERN_EPUB_CSS)
  fs.writeFileSync(path.join(componentsDir, 'q-lightbox.css'), MODERN_LIGHTBOX_CSS)

  const customCssPath = path.join(stylesDir, 'custom.css')
  if (!fs.existsSync(customCssPath)) {
    fs.writeFileSync(
      customCssPath,
      '/* Add custom CSS overrides here. Prefer content/_data/theme.yaml for colors, fonts, and print settings. */\n'
    )
  }

  // Rewrite Vite JS entry stylesheet imports to modern.css + custom.css
  rewriteAppJsForModernCss(projectPath)
}
