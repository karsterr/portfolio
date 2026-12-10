# Architecture & Deployment

## Overview

This repository builds a bilingual (**TR / EN**) static developer portfolio using **Astro 7**, **TypeScript**, and **Tailwind CSS 4**, with an optional, decoupled **Keystatic** (`@astrojs/node`) admin target kept off the public request path.

## Content & Build Pipeline

1. **Source of truth:** Published bilingual content lives under `content/` (`settings.json`, `projects/`, `experience/`, `posts/`, `guides/`) as strict YAML-frontmatter Markdoc (`.mdoc`) documents.
2. **Pre-build validation (`scripts/prepare-content.ts` + `scripts/content-pipeline.ts`):**
   - Resolves `CONTENT_DIR` (defaults to `content/` when `content/settings.json` exists, falling back to `.local/content/` for local CMS workflows).
   - Validates all documents and `settings.json` with Zod schemas (`src/shared/content.ts`), enforcing unique IDs/slugs, translation pair integrity, non-future publication dates, explicit `publicationApproved` for Babintech entries, restricted Markdoc ASTs, and EXIF-stripped raster media via `sharp`.
   - Generates optimized brand assets (`favicon.svg`, `apple-touch-icon.png`, `social.webp`), copies static CV PDFs (`src/assets/cv/*.pdf` -> `/cv/`), and emits Cloudflare static edge rules (`ops/cloudflare-headers` -> `_headers`, `ops/cloudflare-redirects` -> `_redirects`).
3. **Static output (`astro.config.mjs`):** Builds strictly static HTML/CSS/JS into `dist/public`. Keystatic and `@astrojs/node` are excluded from the public build.
4. **Post-build audit (`scripts/check-public.ts`):** Verifies zero forbidden source/secret/draft leaks, same-origin `_astro/*.js` scripts only, and gzip budgets (`<= 40 KiB` JS, `<= 30 KiB` CSS).

## Deployment (Cloudflare Workers Static Assets / Pages)

- **Workers config:** `wrangler.jsonc` (`assets.directory = "./dist/public"`, `html_handling = "auto-trailing-slash"`, `not_found_handling = "404-page"`, `workers_dev = false`, `preview_urls = false`)
- **Canonical routing:** `/` and `/index.html` permanently redirect (`301`) to `/en/` via `_redirects` (and `ops/Caddyfile` for self-hosting) with no duplicate root `index.html`; `/en/` and `/tr/` emit reciprocal `hreflang` (`en`, `tr`, `x-default`) and self-referencing canonicals, while `404.html` emits `noindex, nofollow`.
- **Build command:** `npm run build`
- **Deploy command (Workers):** `npx wrangler deploy` *(or output directory `dist/public` on Pages)*
- **Environment variables:**
  - `NODE_VERSION=24` (also pinned in `.node-version`)
  - `SITE_URL=https://<your-live-url>` (leaving `SITE_URL` empty keeps the site `noindex`)
- **Security headers:** Automatically applied from `dist/public/_headers` (matching `ops/Caddyfile` CSP, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, and immutable `/_astro/*` cache headers).

## Optional Self-Hosting & Admin Target

- **Docker / Caddy (`compose.yaml`, `ops/Caddyfile`):** Hardened non-root, read-only container definitions remain available for Raspberry Pi / self-hosted deployments.
- **Keystatic Admin (`astro.admin.config.mjs`):** Kept passive by default (`dev:admin` / `build:admin`); never exposed on the public static origin.
