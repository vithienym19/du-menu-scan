# BE-21 — Live integration fixes

| Owner | Size | Model | Priority | Stories | Depends on | Status |
|---|---|---|---|---|---|---|
| Claude (lead engineer) | S | — | P0 | 3.2, 3.4, 5.2 | BE-12, BE-19, BE-20 | ✅ 2026-11-30 |

## Goal
The student app works end to end against a live Directus, not only on mock fixtures.

## Read first
- packages/shared/src/api.ts, directus/extensions/du-menu-endpoint/dist/map.js
- directus/README.md (Dish photos, Scan analytics, Public read endpoints)

## Do
- `logScan` (HTTP) sends a body the public `scan_event` permission accepts (today it sends `cafeteria_code`, the permission allows `cafeteria_id` → every scan is rejected silently)
- Endpoint mapper returns `photoUrl` for published dish photos (`/assets/<id>`; the client adds `?format=webp&width=` per BE-19)
- Contract tests so the client payload and the permission/endpoint shape cannot drift apart again
- Smoke test: live stack with a few test dishes, web app with `VITE_USE_MOCK=false` in a browser: QR → S2 → S3 → S4, scan row created, photo shown

## Acceptance criteria
- [ ] A scan from S1 creates a `scan_event` row on a live stack
- [ ] A published dish photo shows on S2 and S3 with the live backend

Branch: `feat/be-21-live-integration-fixes`
