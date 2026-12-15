# NexaStore

NexaStore is the customer-facing app marketplace for discovering apps, viewing listings, managing an account, and downloading available apps.

## Development

```bash
npm install
npm run dev
npm run build
```

## Deployment

Deploy with Cloudflare Pages using:

- Build command: `npm run build`
- Output directory: `dist`

## Application structure

- `src/NexaStore.jsx` — storefront interface and application flows.
- `src/lib/supabase.js` — Supabase authentication, database, and storage requests.
- `src/main.jsx` — React entry point.
- `scripts/generate-seo.mjs` — static SEO page and sitemap generation.

The repository contains the customer-facing site. Payment processing, developer-console tooling, SQL migration archives, and their standalone documentation are not part of this repository cleanup target.
