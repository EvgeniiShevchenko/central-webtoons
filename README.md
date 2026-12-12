# Nuxt Minimal Starter

Look at the [Nuxt documentation](https://nuxt.com/docs/getting-started/introduction) to learn more.

## Setup

Make sure to install dependencies:

```bash
# npm
npm install

# pnpm
pnpm install

# yarn
yarn install

# bun
bun install
```

## Development Server

Start the development server on `http://localhost:3000`:

```bash
# npm
npm run dev

# pnpm
pnpm dev

# yarn
yarn dev

# bun
bun run dev
```

## Production

Build the application for production:

```bash
# npm
npm run build

# pnpm
pnpm build

# yarn
yarn build

# bun
bun run build
```

Locally preview production build:

```bash
# npm
npm run preview

# pnpm
pnpm preview

# yarn
yarn preview

# bun
bun run preview
```

Check out the [deployment documentation](https://nuxt.com/docs/getting-started/deployment) for more information.

## Webtoon Content API v1

Central Webtoons owns the [OpenAPI contract](docs/content-api-v1.json) and [TypeScript payload types](shared/content/types.ts). Series IDs are slugs. Use the string episode IDs returned by the API to look up an episode and its pages.

| GET path | Returns |
| --- | --- |
| `/v1/series` | Series list with age ratings and published episode counts |
| `/v1/series/{seriesId}` | Series detail and public series URL |
| `/v1/series/{seriesId}/episodes` | Published episodes for that series |
| `/v1/episodes/{episodeId}` | Episode detail and public reader URL |
| `/v1/episodes/{episodeId}/pages` | Reader pages with a 1-based number and absolute image URL |
| `/v1/episodes/latest` | Published episodes across all series |
| `/v1/categories` | Genres from published series and the count of series in each |

The shared `/v1/releases/latest` feed is an alias for `/v1/episodes/latest`. Lists accept `page` (default 1), `pageSize` (1–100, default 20), and `sort=latest` or `sort=title`. Latest sorts by descending publication date, with unknown dates last. Title uses Ukrainian collation. Out-of-range pages retain the total and return an empty list. Invalid or repeated list parameters return HTTP 400. Unknown IDs return HTTP 404.

### Single source of publication

Series and chapters are maintained in `app/data/content/webtoons/<slug>.json`. A new series JSON is picked up automatically. For each chapter there is one publish decision: set `publicationStatus` to `published` in its existing metadata and supply its canonical JPEG under `public/images/webtoons/<slug>/chapters/<id>.jpg`, plus the series `banner.webp`. Use a real past date for `publishedAt` if known; omit it or use null otherwise. Missing status means draft. A future-dated chapter is not published by the build; run a fresh build when it is due.

Build, dev startup, tests, and the static exporter generate the same public catalog from those files. Both the reader and the versioned API use it. Do not edit the generated file or keep a separate API allowlist. Draft assets must stay outside `public/`; the generator fails if an unpublished chapter's canonical JPEG is in the public directory. Missing published assets, duplicate IDs, and invalid dates fail the build instead of shipping inconsistent data. No database, live crawl, or Python dependency is required for this step.

The original full-height JPEG is still returned as one page. Series and categories use the earliest known public episode date. The existing Nuxt reader and `/qr` redirect remain unchanged.

### Static export

Run `npm run export:content` with Node 22.18+ or 24. The exporter replaces its own `.content-export/content-api/` directory. Each public GET path has a corresponding JSON file, such as `v1/episodes/latest.json`. Pure file hosting serves the default latest order in pages of 20. Additional pages, when present, use the suffix `.page-2.json`, `.page-3.json`, and so on. The generated `_worker.js` supports extensionless GET paths with the same sorting and pagination on a dedicated Cloudflare Pages content origin. The export references the existing public images.

For a local HTTP check, run `npm run build`, then `NITRO_HOST=127.0.0.1 node .output/server/index.mjs`. Request `http://127.0.0.1:3000/v1/episodes/latest?pageSize=1`. The first item is Sheldon chapter 3. Run `npm test` for the API contract and QR tests.

### Responsive image contract (additive v1.1)

Series and episode payloads may include `images.small` (up to 128×192), `mid` (up to 512×768), `big` (up to 1024×1536) and independently composed `banner.desktop` / `banner.mobile`. Gallery sizes preserve the original art ratio without a blurred matte or cropping visible art. Banner direction is separate. Each asset includes the absolute publisher URL, intrinsic width and height, descriptive alt and optional normalized focal point (x/y from top-left). Old cover/banner/thumbnail fields and original reader images remain unchanged. A partial or invalid image set is omitted; old clients need no changes.

Only the explicit editorial step `npm run content:images` prepares art for records selected by the shared public catalog. For a new series, add its approved recipe to `shared/content/image-recipes.json`; a published chapter inherits approved series art direction unless it specifies its own recipe. Unpublished chapter recipes never enter the manifest. Visual input must be publisher-approved; section headings and calls to action remain HTML, not embedded in pixels.

Normal build, generate and API export consume the reviewed checked-in variants and do not run Python. The optional editorial preparation step requires a Python interpreter with `scripts/content-images-requirements.txt` installed. Set `CONTENT_IMAGES_PYTHON` to that interpreter (e.g. a build venv). Generated files live beneath the publisher's `public/images/content-assets/webtoon/`. The static content export is an API package only; deploy assets alongside the reader at their published origin as a separate authorized release. Run `npm run test:content-publication` to add a temporary approved episode to an isolated copy and verify explicit image preparation followed by Node-only API export for all five WebP files and the new API entry. No publication or network is needed.
