# Portfolio — Efe Can Kara

**Live site:** [https://portfolio.kr-efecan.workers.dev/](https://portfolio.kr-efecan.workers.dev/)

A bilingual (**TR / EN**) static developer portfolio built with **Astro**, **TypeScript**, and **Tailwind CSS**, deployed on **Cloudflare Workers Static Assets**, with an optional isolated **Keystatic** admin panel and hardened **Docker Compose + Caddy** self-hosting setup.

## Overview

This repository separates the **public static site** from the **editorial admin target** so visitors only ever receive prebuilt static HTML, CSS, and minimal client-side JavaScript—with no CMS routes, runtime secrets, or database in the public request path.

Key capabilities implemented in the codebase:
- **Bilingual static publishing (`/tr/`, `/en/`):** Locale negotiation at `/` based on browser preference (with English HTML fallback when JavaScript is disabled) and explicit locale switching.
- **Content collections:** `projects`, `posts`, `guides`, and `experience`, validated via strict **Zod 4** schemas (`src/shared/content.ts`) and restricted **Markdoc** parsing (`scripts/content-pipeline.ts`).
- **Publishing boundary & leak checks:** Only `published` entries with non-future dates (and `publicationApproved: true` for `babintech` entries) and their referenced raster media enter `.generated/`. Images are re-encoded with `sharp` (EXIF stripped). `scripts/check-public.ts` validates the final `dist/public` output against forbidden files, sentinel leaks, inline scripts, and gzip budgets (≤40 KiB JS, ≤30 KiB CSS).
- **Isolated admin target:** Keystatic runs via a separate Astro config (`astro.admin.config.mjs`) and Node standalone adapter (`@astrojs/node`), restricted to `local` storage in development and GitHub mode in production (returning `503` with `no-store`/`noindex` when production secrets are unconfigured).
- **Accessible UI & theme controls:** Dark/light theme toggle, motion pause toggle respecting `prefers-reduced-motion`, Astro View Transitions (`ClientRouter`), Lenis smooth scrolling on desktop, and Playwright + `axe-core` browser tests.
- **Self-hosted container runtime:** Non-root, read-only **Caddy** container for static delivery with strict CSP headers (`ops/Caddyfile`, `ops/Dockerfile.web`) and an opt-in `admin` Compose profile (`ops/Dockerfile.admin`).

## Tech Stack

| Layer | Technologies |
|---|---|
| **Framework & Language** | Astro `7.4.12`, TypeScript `6.0.3`, React `19.3.1` (admin target only) |
| **Styling & Motion** | Tailwind CSS `4.3.5` (`@tailwindcss/vite`), Lenis `1.3.27` |
| **CMS & Validation** | Keystatic (`@keystatic/core` `0.6.9`, `@keystatic/astro` `6.0.0`), Markdoc `0.5.13`, Zod `4.6.7`, YAML `2.9.1`, Sharp `0.35.5` |
| **Testing & Quality** | Node built-in test runner (`node --test`), `@astrojs/check`, Playwright `1.65.1`, `@axe-core/playwright` `4.14.0` |
| **Runtime & Operations** | Node.js `24.x` (`.node-version`), Cloudflare Pages (`ops/cloudflare-headers`), Docker Compose + Caddy |

## Project Structure

```text
portfolio/
├── astro.config.mjs           # Public static Astro configuration (dist/public)
├── astro.admin.config.mjs     # Isolated Keystatic Node SSR configuration (dist/admin)
├── keystatic.config.ts        # Keystatic collections & site settings schema
├── compose.yaml               # Hardened Docker Compose services (web + optional admin profile)
├── .env.example               # Environment variables template
├── ops/
│   ├── Caddyfile              # Static server config, security headers/CSP, /healthz endpoint
│   ├── Dockerfile.web         # Non-root Caddy image (digest-pinned)
│   └── Dockerfile.admin       # Multi-stage Node 24 admin image (digest-pinned)
├── src/
│   ├── site/                  # Public static pages, layouts, components, styles, client scripts
│   ├── admin/                 # Keystatic pages, API routes, production guard middleware
│   ├── shared/                # Shared Zod schemas and locale/path helpers (content.ts)
│   └── assets/                # Brand SVG/originals and portrait asset
├── scripts/                   # Runtime resolver, content pipeline, brand prep, leak checker, archiver
├── examples/content/          # Synthetic starter content & settings for local seeding/tests
├── tests/                     # Unit/pipeline tests (*.test.ts) & Playwright E2E suite (tests/browser/)
└── docs/                      # Architecture, roadmap, and local implementation records (TR)
```

## Local Development

### Prerequisites
- **Node.js `>=24.0.0 <25`** and **npm `>=10`** (enforced via `.npmrc` `engine-strict=true` and `scripts/runtime.mjs`).
- If your system Node is older, `scripts/runtime.mjs` automatically looks up `node@24` via `mise` when installed:
  ```bash
  mise install node@24
  mise exec node@24 -- npm ci
  ```
- Otherwise, with a compatible Node 24 already active:
  ```bash
  npm ci
  ```

### Initial Setup
```bash
npm run runtime:version        # Verify active/resolved Node 24 runtime
cp .env.example .env           # Create local environment file (gitignored)
npm run setup:example          # Seed .local/content from examples/content (does not overwrite)
```

### Run Locally
```bash
# Terminal 1 — Public static dev server (http://127.0.0.1:4321/, /tr/, /en/)
npm run dev

# Terminal 2 — Local Keystatic admin panel (http://127.0.0.1:4322/keystatic/)
npm run dev:admin
```

> **Note:** Local `.local/content` is gitignored and `PUBLIC_CMS_STORAGE=local` is active only in `DEV` mode. Saving in Keystatic does not automatically rebuild the public output; run `npm run build` to regenerate `dist/public`.

## Build, Verification & Packaging Commands

All scripts below are defined in `package.json`:

```bash
npm run prepare:content        # Validate content/ (or CONTENT_DIR / .local/content) and stage .generated/
npm run build                  # Prepare content, build static site (dist/public), run leak/budget check
npm run build:admin            # Build isolated Keystatic admin server (dist/admin)
npm run preview                # Preview dist/public locally on http://127.0.0.1:4321/
npm run start:admin            # Start production admin server (requires GitHub/Keystatic secrets)
npm run check                  # Run Astro + TypeScript checks for both public and admin targets
npm run test                   # Run unit tests (content pipeline, brand, profile schema, runtime)
npm run verify                 # Full pipeline: test + check + build + build:admin + admin 503 smoke test
npm run test:browser           # Run Playwright E2E & axe-core accessibility tests (requires Chromium)
npm run archive                # Package dist/public and Docker runtime into tar.gz + .sha256 archives
```

To build with canonical URLs, `hreflang`, sitemap, and bilingual RSS feeds enabled, pass `SITE_URL`:
```bash
SITE_URL=https://your-domain.example npm run build
```
*(Builds without `SITE_URL` intentionally emit `noindex, nofollow` and disallow crawling in `robots.txt`.)*

## Docker / Self-Hosting

The public site requires only the static output and the Caddy service defined in `compose.yaml`:

```bash
docker compose build web
docker compose run --rm --no-deps web caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
docker compose up -d web
```

By default, `web` binds to `127.0.0.1:8080` and serves `${PUBLIC_DIR:-./dist/public}` read-only. The `admin` service is isolated behind the `admin` Compose profile (`docker compose --profile admin ...`) and is intended only for private VPN/Tailscale access with GitHub App credentials configured.

## Current Status

- **Implemented & locally verified:** Bilingual Astro static frontend, strict content/media validation pipeline, local Keystatic admin workflow, leak/budget checks, unit tests, Playwright/axe-core E2E suite, and Docker/Caddy packaging.
- **Pending for production launch:**
  - Populating real projects, articles, guides, and up-to-date experience entries (tracked content currently contains synthetic `examples/content/` samples only).
  - Provisioning a custom domain (`SITE_URL`) and live public HTTPS deployment (e.g., Raspberry Pi 5 ARM64 verification).
  - Setting up the private GitHub content repository, Keystatic GitHub App OAuth flow, and automated CI/CD workflows (`.github/workflows/`).

## License

Code is licensed under the [MIT License](LICENSE). Verify publishing rights separately for any third-party or client materials.
