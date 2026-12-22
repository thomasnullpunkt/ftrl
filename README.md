# Flight Tracker Live

A React + Vite flight tracker frontend with a Cloudflare Worker API for live OpenSky Network data.

## Local development

Requirements: Node.js 22 and pnpm 10. The first `pnpm install` creates a fresh lockfile for this Replit-free workspace; commit the generated `pnpm-lock.yaml` after installation.

```bash
pnpm install
# Terminal 1: start the API Worker
npx wrangler dev --config cloudflare/wrangler.toml --port 8787

# Terminal 2: start the frontend with the local API URL
VITE_API_BASE_URL=http://localhost:8787 pnpm dev
```

The frontend dev server starts at http://localhost:5173.

## Deployment

### GitHub Pages frontend

1. Push this repository to GitHub on the `main` branch.
2. In GitHub, open **Settings → Pages** and select **GitHub Actions** as the build/deployment source.
3. Set the repository variable `VITE_API_BASE_URL` to the deployed Worker URL, e.g. `https://flight-tracker-api.<your-subdomain>.workers.dev`.
4. Push to `main`; the included workflow builds and publishes the frontend.

### Cloudflare Worker API

1. In Cloudflare, create a Worker named `flight-tracker-api`, or deploy from this folder using Wrangler.
2. From the repository root run `npx wrangler deploy --config cloudflare/wrangler.toml`.
3. Set `ALLOWED_ORIGINS` to your exact GitHub Pages origin once known (for a project site, e.g. `https://OWNER.github.io`; include the origin only, no path). Keep `ENABLE_SQUAWK=true` to enable the optional emergency-code analysis; set it to `false` to disable that feature without affecting the live flight feed.
4. Copy the Worker URL into the GitHub repository variable `VITE_API_BASE_URL` and rerun the Pages workflow.

The Worker exposes `/api/healthz`, `/api/flights`, and `/api/flights/stats`. It keeps the same response shape used by the existing frontend.

## Notes

- OpenSky availability and rate limits apply. The Worker caches successful results briefly and can return stale cached data if an upstream request temporarily fails.
- Squawk codes are transponder signals, not independently verified emergencies. The UI's existing disclaimers remain important.
- Never commit `.env` files, API tokens, passwords, or Cloudflare credentials.
