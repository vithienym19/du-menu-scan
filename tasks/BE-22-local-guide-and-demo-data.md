# BE-22 — Local run guide and demo data

| Owner | Size | Model | Priority | Stories | Depends on | Status |
|---|---|---|---|---|---|---|
| Claude (lead engineer) | S | — | P1 | 6.3 (prep), dev tooling | BE-21, BE-16 | ✅ Done 2026-12-06 |

## Goal
Anyone on the team can run the project, load demo data and try it on a phone by following the README.

## Read first
- README.md, directus/README.md, product/data-specification.md, BR1–BR3, BR5, BR7

## Do
- README "Run it locally": web with sample data, backend setup, add data (demo + admin app), web against backend, phone testing on the same Wi-Fi, checks/stop/reset.
- `npm run backend:setup` (waits for Directus, applies schema, permissions, reference seed, dashboard, flows, reviewer views).
- `npm run backend:seed:demo`: local-only, empty-database-only demo data (2 cafeterias, 11 dishes, today's lunch + dinner), clearly marked unverified; goes through the publish guard.
- `npm run qr:dev`: terminal QR codes for `http://<LAN IP>:<port>/r/<code>` (testing only; posters keep using `npm run qr`).
- `DIRECTUS_BIND` in docker-compose (default 127.0.0.1) for phone testing.

## Do not
- No secrets in the repository; no demo data on a non-local server; do not weaken the poster QR script's domain check.

## Acceptance criteria
- [x] On an empty stack: `backend:up` → `backend:setup` → `backend:seed:demo` succeeds; `backend:setup` re-runs cleanly.
- [x] `backend:seed:demo` refuses a non-local URL, a non-empty database and a malformed `DEMO_DATE`.
- [x] Demo data shows the BR2 fallback (English-only dish) and BR3 (dish without verification date = Not verified).
- [x] A unit test fails if demo data uses an ingredient or allergen missing from the reference seed.

Branch: `feat/be-22-local-guide-demo-data`
