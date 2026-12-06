# DU-Menu Scan

A QR-based mobile web service that lets international students at Daegu University check a cafeteria dish's ingredients, spice level, allergens and diet compatibility **in their own language, before they order**.

> Status: Phase 1 MVP — all student screens and the backend run locally; staging (BE-15) and verified dish data (BE-07) are next. Progress: [`STATUS.md`](STATUS.md).

## The problem in one line

International students cannot tell from a Korean menu name — or from a translation app — whether a dish contains something they cannot eat, because many ingredients are hidden (broth, sauces, processed foods) and there is no time to look things up while queuing.

## The solution in one line

Scan the QR code at the cafeteria entrance or kiosk → see today's menu with photos, translated names, icons (spicy, pork, beef, chicken, seafood, vegetarian), hidden-ingredient warnings, and a personal "Avoid" label based on the diet the student set once.

## For AI agents and new sessions

Start with [`AGENTS.md`](AGENTS.md), then [`STATUS.md`](STATUS.md) (current progress) and [`tasks/README.md`](tasks/README.md) (task board). Decisions and their reasons: [`product/decision-log.md`](product/decision-log.md).

## Documents

| File | What it covers |
|---|---|
| [`product/product-specification.md`](product/product-specification.md) | Problem, users, goals, scope, feature list (MVP vs later), business rules |
| [`product/user-flows.md`](product/user-flows.md) | Step-by-step flows for students and cafeteria staff |
| [`product/screen-specification.md`](product/screen-specification.md) | Every screen: purpose, components, states, behaviour |
| [`product/design-system.md`](product/design-system.md) | Colours, typography, spacing, icons, component specs |
| [`product/data-specification.md`](product/data-specification.md) | Entities, fields, relationships, enums, seed data |
| [`product/technical-architecture.md`](product/technical-architecture.md) | Stack, system diagram, API, warning logic, repo layout, non-functional requirements |
| [`product/development-backlog.md`](product/development-backlog.md) | Epics and user stories with acceptance criteria and priority |
| [`product/roadmap.md`](product/roadmap.md) | Phases, milestones and exit criteria |

## Key decisions

| Decision | Choice | Why |
|---|---|---|
| Platform | Mobile web (PWA) first; same build wrapped with Capacitor for iOS/Android later | A QR code opens a URL directly; one codebase for web and apps |
| Student accounts | None; preferences stored on the device | Zero sign-up friction; no personal data on the server |
| Backend | Directus on PostgreSQL | Built-in admin UI, auth, roles, file storage and REST API; relational model keeps allergen data consistent |
| Frontend | React + TypeScript + Vite, Tailwind, TanStack Query, i18next | Team experience; fast first load after a QR scan |
| QR target | Team-owned domain | Hosting can change without reprinting QR codes |
| Data model | Reusable **dish dictionary** + daily menu that references it | Staff pick dishes each day instead of re-translating |
| Languages | ko, en, vi, zh, uz, mn, ne (extensible) | Top origins of international students in Korea: China 30.2%, Vietnam 29.7%, Uzbekistan 6.2%, Mongolia 6.0% (2025), Nepal fast-growing. Untranslated dish data falls back to English |
| Safety | Every dish shows "last verified" date and "confirm with staff" note | Allergen errors can cause harm |

## Team

4 members (3 international students, 1 Korean student). Course: 창의문제해결, Daegu University, 2026 Fall.

## Run it locally

You need **Node 22.9 or newer** (`nvm use`), **Docker Desktop** and git. Commands run from the repository root.

```bash
npm install
```

### 1. Web app only, with sample data (fastest)

No backend needed: the app uses the fixtures in `packages/shared/src/fixtures`.

```bash
npm run dev -w @du-menu-scan/web
```

Open http://localhost:5173/r/main-hall (QR entry) or http://localhost:5173/ (welcome). Sample cafeterias: `main-hall`, `dorm`.

### 2. Backend (Directus + PostgreSQL)

```bash
cp .env.example .env     # then edit .env: replace every CHANGE_ME
npm run backend:up       # starts PostgreSQL + Directus in Docker
npm run backend:setup    # schema, roles and permissions, reference data, dashboard, flows, reviewer views
```

- Secrets: `openssl rand -base64 32` for `SECRET`; choose strong `ADMIN_PASSWORD` and `DB_PASSWORD`. Never commit `.env`.
- Port 8055 already used by another project? Set `DIRECTUS_PORT=8056` and `PUBLIC_URL=http://localhost:8056` in `.env` (and use 8056 in every URL below).
- Admin app: http://localhost:8055/admin — log in with `ADMIN_EMAIL` / `ADMIN_PASSWORD` from `.env`.
- `ADMIN_EMAIL` / `ADMIN_PASSWORD` are used only on the very first start. To change them later, edit your user in the admin app (avatar, bottom left), then update `.env` so the scripts can still log in.
- `backend:setup` is safe to run again. Reference data = 19 allergens, 5 diet tags, 72 ingredients (`directus/seed/*.csv`).

More detail (roles, guards, endpoints, troubleshooting): [`directus/README.md`](directus/README.md).

### 3. Add data

**Demo data (one command, local only).** Two cafeterias (`main-hall`, `dorm`), 11 dishes with en/vi/zh names, ingredients and allergens, and today's lunch and dinner menus:

```bash
npm run backend:seed:demo                       # today in Asia/Seoul
DEMO_DATE=2026-12-08 npm run backend:seed:demo  # another day
```

> ⚠️ Demo dishes are **not verified food data**: they are marked "allergens confirmed" only so the app can show them. The script runs only against a Directus on this computer (localhost) and only on an empty database. Start over with `npm run backend:reset && npm run backend:setup`.

Two demo dishes test safety rules: 잡채 has only an English name (other languages fall back to English, BR2) and 두부조림 has no verification date (always "Not verified", never OK, BR3).

**Real data in the admin app.** Order matters, because a dish can only be published when it is complete (BR1):

1. **Cafeteria** and its **Corners** (once). `code` is the part after `/r/` in the QR URL, e.g. `main-hall`.
2. **Ingredient** — most exist from the reference data. A new one needs its diet tags (pork, beef, seafood, alcohol, …); dish tags are derived from ingredients (BR5).
3. **Dish** (status *draft*): Korean name, spice level 0–4, ingredients (tick *is_main* for main ones, *is_hidden* for broths, sauces and processed food), allergens, then tick *allergens confirmed* and set *verified at* once checked against the recipe.
4. **Dish translation**: at least an English one. Staff create drafts; a user with the **Reviewer** role approves them (BR7).
5. Set the dish to **published**. Directus refuses if the Korean name, spice level, confirmed allergens or approved English name is missing.
6. **Daily menu**: cafeteria, date, meal (lunch/dinner), items (corner, dish, price; empty price = included side dish), then **published**. The *Copy menu to another date* button copies a menu as a draft.

Staff and Reviewer users: create them in the admin app (User Directory) with the *Staff* or *Reviewer* role.

### 4. Web app against the backend

```bash
VITE_API_URL=http://localhost:8055 npm run dev:live -w @du-menu-scan/web
```

(`npm run dev` always uses sample data.) `CORS_ORIGIN` in `.env` must contain the web address, `http://localhost:5173` by default.

### 5. Test on a real phone (same Wi-Fi)

1. Find the computer's Wi-Fi address: `ipconfig getifaddr en0` (macOS), e.g. `192.168.0.10`.
2. In `.env` (replace the IP with yours):
   ```
   DIRECTUS_BIND=0.0.0.0
   PUBLIC_URL=http://192.168.0.10:8055
   CORS_ORIGIN=http://localhost:5173,http://192.168.0.10:5173
   ```
3. Apply and start the web app on the network:
   ```bash
   npm run backend:up
   VITE_API_URL=http://192.168.0.10:8055 npm run dev:live -w @du-menu-scan/web -- --host
   ```
4. Print scannable QR codes in the terminal and scan them with the phone camera:
   ```bash
   npm run qr:dev                  # main-hall and dorm on port 5173
   ```

Notes:
- The address changes when the computer joins another network: repeat steps 1–3.
- macOS may ask whether `node` may accept incoming connections: allow it. Campus or company Wi-Fi often blocks devices from reaching each other; use the phone's hotspot instead.
- Over plain `http://` the app works but **installing it (PWA) and offline mode do not**: browsers allow them only over HTTPS. Those need the staging server (BE-15).
- `DIRECTUS_BIND=0.0.0.0` makes the admin app reachable by everyone on that Wi-Fi: only on a trusted network, with a strong admin password; set it back to `127.0.0.1` afterwards.
- `npm run qr:dev` codes are for testing only. Printed posters use the team domain: `npm run qr` ([`directus/README.md`](directus/README.md#qr-codes-be-13)).

### 6. Checks, stop, reset

```bash
npm run format:check && npm run lint && npm run typecheck && npm run check:i18n && npm test
npm run build -w @du-menu-scan/web && npm run test:e2e -w @du-menu-scan/web

npm run backend:down     # stop (data is kept)
npm run backend:reset    # DELETE all data and start empty (then: npm run backend:setup)
```

## Repository layout

```
du-menu-scan/
├── AGENTS.md            # start here (any agent: Claude, Codex, Antigravity)
├── STATUS.md            # living progress log
├── CLAUDE.md            # Claude: product manager + lead engineer
├── GEMINI.md            # Antigravity: UI developer rules
├── tasks/               # task board + one brief per task
├── .claude/
│   ├── agents/          # frontend-developer, backend-developer, reviewer
│   └── settings.json    # shared tool permissions for all agents
├── product/             # specifications (source of truth)
├── apps/web/            # Student PWA (Phase 1)
├── packages/shared/     # shared types + warning logic (Phase 1)
└── directus/            # schema snapshot + seed data (Phase 1)
```

## Working with the AI agents

| Who | Role | Rules |
|---|---|---|
| Claude (main session) | Product manager + lead engineer: specs, task board, backend, data, shared logic, CI, review | `CLAUDE.md` |
| Antigravity (Gemini) | UI developer for `apps/web` — model by task size: S `hydrogen`, M `argon`, L `neon` | `GEMINI.md` |
| `reviewer` sub-agent | Read-only review of every pull request | `.claude/agents/reviewer.md` |
| Thiện | Product owner, merges to `main` | — |

The task board with all tasks, owners and dependencies is [`tasks/README.md`](tasks/README.md).
