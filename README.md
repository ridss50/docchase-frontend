# DocChase frontend

The Next.js web app for DocChase: the accounting staff app and the client portal. DocChase lets accounting firms collect documents from clients without endless follow-ups.

The app needs the API from the separate `docchase-backend` repository, running at http://localhost:4000 by default.

## Requirements

Node.js 22.12 or newer and pnpm 10 or newer (`npm install --global pnpm`).

## Setup

```powershell
pnpm install
copy .env.example .env.local
```

`.env.local` holds a single setting, `NEXT_PUBLIC_API_URL`: where the browser reaches the backend API (default `http://localhost:4000/api/v1`).

## Running

Start the backend first (`pnpm services` and `pnpm dev` in `docchase-backend`), then:

```powershell
pnpm dev
```

Wait for `Ready in …` and open http://localhost:3000. The first visit to each page is slow because Next.js compiles it on demand. Ctrl+C stops it.

In development, every demo account uses the password `Demo-2026-local`, for example `owner@northstar.example`. See the backend README for the full list.

**Client portal:** open Mailpit (http://localhost:8025) and use the "Documents needed" email sent to `demo.client@northstar.example`. If the link has expired, open the request as a staff member and choose **Email new link**.

## Commands

| Command | Does |
|---|---|
| `pnpm dev` | Web app with reload on http://localhost:3000 |
| `pnpm build`, then `pnpm start` | Production build of the web app |
| `pnpm lint`, `typecheck`, `format` | Static checks and formatting |
| `pnpm test` | Component tests |
| `pnpm test:e2e` | Browser tests (see below) |

## Browser tests

`pnpm test:e2e` builds and starts its own copy of the backend and the web app, on ports 4100 and 3100 with a separate `docchase_e2e` database, then runs Playwright. Development data is never touched. You need:

- A set-up `docchase-backend` checkout, with its `.env` and installed packages. The script looks in `../docchase-backend`; set `BACKEND_DIR` to point elsewhere.
- Mailpit running (`pnpm services` in the backend).
- A browser, installed once with `pnpm exec playwright install chromium`.

Pass `--skip-build` to reuse the last build. Service logs are saved in `e2e-logs\`.

## Shared code

`packages/` holds the business rules (`@docchase/shared`), validation (`@docchase/validation`) and API types (`@docchase/types`). The backend has its own copy. **When you change a file here, make the same change in `docchase-backend/packages/`**, or the two will disagree about rules and types. `pnpm dev` builds `packages/` on start, so restart after changing a file there.

## Problems

| Message | Fix |
|---|---|
| The app shows "The DocChase API is not reachable" | Start the backend, and check `NEXT_PUBLIC_API_URL` in `.env.local` |
| Port 3000 is already used | Stop the process that uses it |
