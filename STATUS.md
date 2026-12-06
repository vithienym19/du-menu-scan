# STATUS

> Living progress log. **Every agent updates this file at the end of each session** (see `AGENTS.md` §2).

**Last updated:** 2026-12-06 by Claude (lead engineer)

**Local path:** `~/Antigravity/du-menu-scan` (D-016)

## Handoff — read this first

- **Phase 1 — MVP build, wave 6 done.** Every agent-buildable task on the board is merged. Only **BE-07** (Korean teammate verifies ~30 dishes) and **BE-15** (staging; needs domain + hosting from Thiện) remain, both blocked on humans.
- Student screens S0–S4 work on mock data **and against the live Directus backend** (verified in Chrome on 2026-11-30: live dishes + photo on S2, halal profile → Avoid, S3 detail, scan row stored with no activity rows).
- PWA: installable, app-shell-only service worker (D-026), offline banner + last-loaded menu (D-025), update prompt.
- Translation review workflow (BE-16, D-027): Reviewer role approves; stamps are hook-set; editing approved text reverts to draft.
- **Everything is merged into `main` and pushed.**
- **How work flows:** Claude writes specs/tasks, builds `BE-*`, dispatches `UI-*` to Antigravity via `agy` from a `frontend-developer` sub-agent (D-021), runs the `reviewer` on every branch, merges after APPROVE + green checks on the merged result (D-018).
- **Run it locally:**
  - Web (mock data): `npm run dev -w @du-menu-scan/web` → http://localhost:5173/r/main-hall
  - Web against a live backend: `VITE_USE_MOCK=false VITE_API_URL=http://localhost:<port> npm run dev:live -w @du-menu-scan/web` (`dev` always forces mock). The backend's `CORS_ORIGIN` must include the web origin.
  - Full step-by-step guide (backend, demo data, phone testing): README "Run it locally". Short version: `cp .env.example .env` (fill secrets; on this Mac `DIRECTUS_PORT=8056`), `npm run backend:up && npm run backend:setup && npm run backend:seed:demo`. **Existing databases must re-run `npm run backend:permissions`** (public scan_event create was removed; scans go through `POST /du/scans`).
  - Checks: `npm run format:check && npm run lint && npm run typecheck && npm run check:i18n && npm test && npm run build -w @du-menu-scan/web && npm run test:e2e -w @du-menu-scan/web`

## Branches

| Branch | Contains | On GitHub? | Next action |
|---|---|---|---|
| `main` | Everything below | ✅ pushed | Start new task branches from here |
| `feat/*`, `fix/*`, `docs/*` task branches | All merged into `main` | local only | Can be deleted |
| `worktree-agent-*`, `.claude/worktrees/*` | Sub-agent worktrees, nothing unmerged | local only | `git worktree prune` after closing sessions |

## Done

| Date | Item |
|---|---|
| 2026-10 → 11 | Design Thinking course work (outside this repo) |
| 2026-11-16 | Product specs in `product/`, agent roles |
| 2026-11-23 | Stack: React PWA (+ Capacitor later), Directus + PostgreSQL |
| 2026-11-24 | Task board, `GEMINI.md`; DS-01, BE-01, BE-10, BE-14 |
| 2026-11-25 | BE-18, BE-08, BE-09, BE-02…BE-06, BE-11, BE-12, BE-13, BE-17, BE-19, BE-20; UI-01…UI-09 (see git history) |
| 2026-11-30 | **BE-21** live integration fixes: `POST /du/scans` (code → id server-side, no public scan_event create), `photoUrl` from `PUBLIC_URL`, `dev:live` script — verified end-to-end in Chrome |
| 2026-11-30 | **BE-16** translation review workflow (D-027) — verified live: approve stamps, text edit → draft, hand-written stamp 400, public cannot read reviewer |
| 2026-11-30 | **UI-12** Playwright e2e (5 tests) now runs in CI · **UI-13** scroll restoration S2 ↔ S3 (1 fix round, verified in Chrome) |
| 2026-11-30 | **UI-10** PWA + offline (1 fix round → D-026 app-shell-only SW) · **UI-11** a11y/perf: Lighthouse mobile Perf 100 / A11y 100 / BP 100, LCP 0.75 s, TTI 1.9 s, CLS 0.0001 (mock data, production preview) |
| 2026-12-06 | **BE-22** README "Run it locally" guide, `backend:setup`, local-only `backend:seed:demo` (2 cafeterias, 11 unverified demo dishes), `qr:dev` terminal QR codes, `DIRECTUS_BIND` for phone testing — verified on an empty stack, reviewer APPROVE |

Checks on `main` after the BE-22 merge: format ✅ lint ✅ typecheck ✅ tests 105 backend + 170 web + 78 shared ✅ build ✅

## In progress

Nothing half-done.

## Next

| Who | Task | Notes |
|---|---|---|
| Claude + Korean teammate | **BE-07** ~30 verified dishes | Needs ingredient/allergen confirmation |
| Claude + Thiện | **BE-15** staging | Needs domain + hosting account |
| Antigravity (`hydrogen`) | Small UI follow-up (no task yet) | Reviewer non-blocking: remove or justify `notifyManager.setScheduler(queueMicrotask)` in `apps/web/src/main.tsx` (Lighthouse tuning, changes React Query batching app-wide); drop redundant `typeof window` guard |
| Team | Usability test with 5 international students | Unblocked now that UI-11 is done; best on staging |

Not yet verified by a human or a real device:
- QR posters scanned with iPhone + Android camera (needs the real domain)
- Directus Insights "Scans" dashboard rendering; copy-menu button clicked in the Directus app
- Lighthouse against the live backend on staging (numbers above are mock data)
- Screen-reader pass (VoiceOver/TalkBack); PWA install on a real phone
- 375 px screenshots of S0–S4

Notes:
- Port 8055 on the owner's Mac belongs to another project; use `DIRECTUS_PORT=8056`. Sub-agents use their own compose project and ports with env vars inline — writing `.env` is blocked by the owner's permission rules.
- `agy` headless: run without `--mode`; worktrees may start from an old commit, so branch from local `main`. Reviewers must never check out branches in the main checkout (use temp worktrees outside the repo).
- Known non-blocking items: diet-tag recompute is async; uniqueness is hook-only (D-020); the hosting-provider check in the QR script is a denylist; flow errors from the Run Script step show as generic 500s; a photo shared by a draft and a published dish is public; Pretendard font loads after first paint (brief font swap).

## Blockers and waiting on humans

| Item | Who | Blocks |
|---|---|---|
| Native-speaker review of zh, uz, mn, ne strings | International students | Pilot launch |
| Korean teammate verifies dish ingredients/allergens | Korean teammate | BE-07 |
| Check current MFDS allergen list | Team | BE-06 sign-off |
| Team domain + hosting account | Thiện | BE-15, QR printing |

## Open questions

- Which cafeteria(s) and meal times does the pilot cover? (assumed: one cafeteria, lunch)
- Should Staff see the Insights dashboard (today: Admin only)? Should "scans today" be the calendar day instead of the last 24 h?
