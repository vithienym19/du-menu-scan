# Directus + PostgreSQL (local backend)

Runs the DU-Menu Scan backend locally with Docker Compose. The schema (13 collections, see `product/data-specification.md`) lives in `directus/snapshots/schema.yaml`; apply it after the first start (see "Schema" below).

Requires Docker Desktop (or Docker Engine + Compose v2).

## First start

```bash
cp .env.example .env        # then edit .env: replace every CHANGE_ME
npm run backend:up          # same as: docker compose up -d
```

Directus: http://localhost:8055 (log in with `ADMIN_EMAIL` / `ADMIN_PASSWORD` from `.env`).
Health check: `curl -s localhost:8055/server/health` returns `{"status":"ok"}`.
The first start takes about 30 seconds while Directus creates its tables.

PostgreSQL is reachable only from your machine at `127.0.0.1:5432` (user, password, database from `.env`).

## Generate SECRET

Directus needs `SECRET` (signs tokens). Generate one value per environment:

```bash
openssl rand -base64 32
```

Paste it into `.env` as `SECRET`. Use different values and strong `ADMIN_PASSWORD` / `DB_PASSWORD` on any shared or deployed server. Never commit `.env`.

## Stop, reset

```bash
npm run backend:down        # stop, keep data (docker compose down)
npm run backend:reset       # delete database + uploads (docker compose down -v), then start clean
docker compose logs -f directus
```

The admin account is created only on the first start of an empty database. If you change `ADMIN_PASSWORD` later, run `backend:reset` or change it in the admin UI.

## Schema (snapshot)

```bash
npm run backend:schema:apply      # empty Directus: create everything from schema.yaml, then restart Directus
npm run backend:schema:snapshot   # after changing the schema: export it to directus/snapshots/schema.yaml
```

Run `backend:schema:apply` once after a first start or `backend:reset`. The restart is needed because the CLI runs in a separate process, so the running server would otherwise keep its old schema cache (new collections would not appear in the API). Commit `schema.yaml` with every schema change.

To rebuild the snapshot from scratch (rarely needed): start an empty stack, run
`ADMIN_EMAIL=... ADMIN_PASSWORD=... DIRECTUS_URL=http://localhost:8055 node directus/scripts/create-schema.mjs`, then `npm run backend:schema:snapshot`.

Notes: relation fields keep the spec names (`dish_id`, `ingredient_id`, ...). Deletes are restricted where data would otherwise be lost silently: a dish used in a menu (`menu_item.dish_id`) and an ingredient used by a dish (`dish_ingredient.ingredient_id`) cannot be deleted; remove the references first. Junction rows of a dish (translations, ingredients, allergens), the diet tags of a deleted ingredient, and the items of a deleted menu are deleted with their parent. `dish_translation.lang` choices are frozen from `packages/shared/src/languages.json` when the schema is generated: to add a language, update that field (choices and validation) in Directus and re-export the snapshot. Roles and permissions come in BE-04, seed data in BE-06. Derived tags, the publish guard and uniqueness are enforced by the `du-guards` extension (next section).

## Roles and permissions

Setup order on a fresh stack: `backend:up` -> `backend:schema:apply` -> `backend:permissions` -> `backend:seed` -> `backend:dashboard` -> `backend:flows` -> `backend:review`.

```bash
npm run backend:permissions   # reads ADMIN_EMAIL / ADMIN_PASSWORD / DIRECTUS_PORT from .env
```

`directus/scripts/create-permissions.mjs` is idempotent: it creates the Staff and Reviewer roles and policies if missing and replaces all permission rows of the Public, Staff and Reviewer policies with the definitions in the script (manual edits to those three policies are overwritten). Admin is the built-in Administrator role. Create users in the admin UI and assign the role; the script creates none.

| Role | Can do |
|---|---|
| Public (no login) | Read active cafeterias and their corners, published menus, published dishes with their approved translations, ingredients and allergens, plus the reference vocabularies. Files used as the photo of a published dish (`/assets/<id>`, fields `id`, `type`, `width`, `height`). No direct write anywhere: scans go through `POST /du/scans` (BE-21). Nothing else. |
| Staff | Create/read/update menus (`daily_menu`, `menu_item`), dishes, ingredients, junction rows and corners; delete only `menu_item` and junction rows; add and edit draft translations only (cannot set `approved`); upload dish photos; read `scan_event`. No delete on `daily_menu`, `dish`, `ingredient`, `allergen`; allergen and diet tag vocabularies are read-only. |
| Reviewer | Read dishes and translations (drafts included); update translations (`name`, `description`, `status`, including `approved`; the audit stamp is added by the hook). Nothing else: no create/delete, no write on dishes or any other collection. See "Translation review". |
| Admin | Everything (built-in). |

Staff and Reviewer have app access, no admin access. `scan_event.created_at` is set by the database (`DEFAULT CURRENT_TIMESTAMP`, not null) and cannot be written by the public.

Notes:

- If the script fails midway, re-run it. New rows are created before old ones are deleted, so there is never a moment without permissions.
- The ingredient vocabulary (`ingredient`, `ingredient_diet_tag`) is public by design: it is reference data, not tied to a dish status.
- Directus filters cannot enforce relations across rows. A published menu must never contain a draft dish; the public `menu_item` filter hides such items, and the BE-05 `du-guards` hooks prevent it.
- Rate limiting for anonymous `POST /du/scans` is a BE-15 (deployment) item.
- `dish.verified_by` must hold a role name (for example "Cafeteria staff"), not a personal name (BR8).

## Translation review (BE-16, BR7)

AI-drafted translations stay `draft` and invisible to students until a Reviewer approves them (user-flows Flow 7, screen M3).

```bash
npm run backend:review   # after backend:permissions; idempotent
```

- **Reviewer views:** the script adds the audit fields to `dish_translation` if missing (migration for an older database; a fresh `schema:apply` already has them) and creates Directus presets for the Reviewer role: the default view of `dish_translation` shows `status = draft`, plus bookmarks "Review: all drafts" and "Review: <language> drafts" for every non-Korean language in `languages.json`. Re-run it after adding a language.
- **Approve:** open a draft, edit the text if needed, set `status` to `approved`. Audit fields `reviewed_by` (acting user) and `reviewed_at` are stamped by the `du-guards` hook (`dist/review.js`, pure functions with unit tests in `directus/test/review.test.mjs`). They are read-only in the admin UI, and any request that contains them is refused with 400, for every role including Admin.
- **Reject:** the spec has only `draft` and `approved` (no `rejected` status). A rejected translation simply stays `draft`: the Reviewer corrects the text (or leaves it for Staff to rewrite). Unapproving (`approved` -> `draft`) is allowed and clears the stamp.
- **Text never changes after approval without review:** changing `name` or `description` of an `approved` translation sets it back to `draft` and clears the stamp, whatever `status` the request says. Re-sending identical text changes nothing. The approved English translation of a published dish stays protected (BR1): editing its text is refused ("Unpublish the dish first"), because it would silently remove the translation the dish needs.
- **Roles:** Staff can only create and edit drafts (cannot set `approved`); Reviewer updates `name`, `description`, `status` and the two stamp fields (the stamp is added by the hook after its own check, and Directus validates the final payload, so the role needs them); only Admin can edit other fields. Reviewers have no write access to dishes.
- **Public never sees drafts:** the Public policy reads `dish_translation` only where `status = approved` and the dish is published, and the `/du/*` endpoints filter `status = approved` in SQL. Tests: `directus/test/review.test.mjs` (permission definitions in `directus/scripts/permissions-def.mjs`) and `directus/test/handlers.test.mjs`.
- Batch updates of translations in different review states with one payload are refused ("update them one at a time").
- Spec gap: `reviewed_by` and `reviewed_at` are not yet in `product/data-specification.md`.

## Dish photos (BE-19)

`dish.photo` points to `directus_files`; the relation has a reverse alias `directus_files.dishes_photo` (hidden). The Public policy reads `directus_files` only where `{ dishes_photo: { status: { _eq: "published" } } }`, with fields `id`, `type`, `width`, `height`. So anonymous `/assets/<id>` returns 200 for the photo of a published dish and 403 for draft-dish photos and unattached files; anonymous `GET /files` lists only those published-dish photos. A photo used by both a draft and a published dish is public. Unpublishing the dish hides the photo again.

Check on a running stack (creates and deletes throwaway files and dishes; their activity/revision rows and cached thumbnails stay, with no student data — run it on local or staging, not production): `npm run backend:verify:photos`.

Image transforms for UI-05 / UI-07 (Directus resizes on the fly and caches; public access works with the same filter):

```
{DIRECTUS_URL}/assets/<file-id>?format=webp&width=400    dish card (list)
{DIRECTUS_URL}/assets/<file-id>?format=webp&width=800    dish detail (also for 2x screens)
```

Add `&fit=cover&height=300` for a fixed crop and `&quality=80` to tune size. Use only these two widths so the cache stays small. `packages/shared` has no photo URL builder yet: the web app builds the URL from `dish.photo` (a file id) and the API base URL.

## Scan analytics (BE-12)

Students' phones create one `scan_event` per visit through `POST /du/scans` with `{"code":"main-hall","lang":"en","entry":"qr"}` (anonymous, BE-21). The endpoint resolves the code of an active cafeteria to `cafeteria_id` and stores only cafeteria, language and entry: 204 on success, 400 for a malformed code, a language outside `languages.json` or an entry other than `qr`/`direct`, 404 for an unknown or inactive cafeteria. Extra body fields are ignored. There is no public permission on `/items/scan_event` (read or create). Migration for a database set up before BE-21: re-run `npm run backend:permissions` (it creates the new rule set, then deletes the old rows; checked live: the old `POST /items/scan_event` goes from 204 to 403). The endpoint expects a JSON body (`Content-Type: application/json`); a `text/plain` body such as `navigator.sendBeacon` with a string is answered 400 and not stored.

BR8: the table has no IP, device or user-agent column. Directus would still record IP and user agent of every request in `directus_activity` (and a copy of the item in `directus_revisions`), so `scan_event` has `accountability: null` (no activity, no revisions; set in `create-schema.mjs` and in the snapshot). Migration for a database that already received scans before this change: `DELETE FROM directus_activity WHERE collection = 'scan_event';` (revisions cascade).

Dashboard: `npm run backend:dashboard` creates the Insights dashboard "Scans" (idempotent, replaces its own panels): scans in the last 24 hours, scans all time, scans per day (last month), scans per language. Open it in the admin UI under Insights. "Today" means the last 24 hours (rolling), not the calendar day. The dashboard is visible to Admin only (Staff have no Insights access).

Quick check on a running stack (CAF = any cafeteria id):

```bash
curl -s -o /dev/null -w '%{http_code}\n' -XPOST localhost:8055/du/scans -H 'content-type: application/json' -d '{"code":"main-hall","lang":"en","entry":"qr"}'   # 204
curl -s -o /dev/null -w '%{http_code}\n' localhost:8055/items/scan_event                                                                          # 403
```

## Copy menu to another date (BE-17)

`npm run backend:flows` creates the Directus Flow "Copy menu to another date" (idempotent: replaces the flow of the same name; run it after `backend:permissions`). Staff use: open any daily menu (any date, draft or published) in the item view, click the flow button (copy icon) in the sidebar, enter the **target date**, optionally a different **meal**, confirm. A new **draft** menu is created for the same cafeteria with copies of all menu items (corner, dish, price, sort). The copy is always `draft`, never `published`; staff edit it and publish as usual (the `du-guards` publish check still applies, so a copied dish that is no longer published blocks publishing, not copying). Copying to another cafeteria is not offered because corners belong to a cafeteria.

- If a menu already exists for the same cafeteria + date + meal, nothing is created and the app shows the error "A daily menu already exists for this cafeteria, date and meal (...)" (D-020 hook; the flow has `error_on_reject`, so failures are real HTTP errors, not a silent success).
- The flow runs with the permissions of the user who clicks it. Staff already have create/read on `daily_menu` and `menu_item`; the permission script also gives Staff read access to manual flows (`directus_flows`, `trigger = manual`), otherwise the button does not appear. Anonymous calls to `POST /flows/trigger/<id>` return 403 and create nothing.
- Missing target date through the API (the form marks it required) returns a generic 500 because Directus hides messages thrown from the script step.

## Seed data (reference data)

`directus/seed/` holds `allergens.csv` (MFDS 19-item list, source and date in its header: verify before launch), `diet_tags.csv` and `ingredients.csv` (vocabulary draft; diet-tag mapping to be confirmed by the Korean teammate, BE-07). Import into a running Directus after the schema is applied:

```bash
npm run backend:seed   # reads ADMIN_EMAIL / ADMIN_PASSWORD / DIRECTUS_PORT from .env
# or with a static admin token: DIRECTUS_TOKEN=... npm run backend:seed
```

The import is idempotent: allergens and diet tags are matched by `code`, ingredients by `name_ko`; changed rows are updated, diet-tag pairs are added or removed to match the CSV, nothing else is deleted. It prints created/updated/unchanged/deleted counts per collection. Edit the CSV and run it again to roll out changes. `npm test` validates the CSV files (`directus/seed/seed.test.ts`).

## Data integrity hooks (`du-guards`, BE-05)

`directus/extensions/du-guards/` is a Directus hook extension. It is plain ESM (`dist/index.js` is committed, there is no build step and no npm dependency); `.gitignore` has an exception so `dist/` of extensions is tracked. All violations return HTTP 400 with code `INVALID_PAYLOAD` and a message naming the problem. It enforces:

- **Derived diet tags (BR5):** `dish.diet_tags` (json array, read-only in the admin UI) is the sorted union of the diet tags of every ingredient linked through `dish_ingredient`, hidden ones included. It is recomputed when `dish_ingredient` or `ingredient_diet_tag` rows are created, updated or deleted, for every dish concerned (also the old dish when a link moves). Setting `diet_tags` in a create/update request is rejected. The hook writes the column itself, so it never re-triggers. The recompute runs in a Directus `action` hook, which is not awaited by the request: a read in the same few milliseconds can still see the old value.
- **Publish guard (BR1):** a dish cannot be created or updated to `status = published` (nor stay published after an update) unless `name_ko` is set, an `en` `dish_translation` with `status = approved` and a name exists, `spice_level` is 0-4 and `allergens_confirmed = true`. The approved `en` translation of a published dish cannot be unapproved, emptied, re-languaged, moved or deleted: unpublish first. Create the approved translation before publishing; when creating a dish with nested `translations` in one request, the nested array is accepted.
- **Uniqueness (D-020):** one `daily_menu` per cafeteria + date + meal; one `dish_translation` per dish + lang; no duplicate pairs in `dish_ingredient`, `dish_allergen`, `ingredient_diet_tag`. Checked on create and update (not a database constraint, so concurrent identical requests could race).
- **Published menus only hold published dishes:** a `daily_menu` cannot be set to `published` while a `menu_item` points to a non-published dish; a `menu_item` of a published menu cannot be created or changed to a non-published dish; a published dish cannot go back to draft while a published menu dated today or later uses it (past menus are not checked; "today" is the date in Asia/Seoul). Recipe edits (ingredients, allergens) of published dishes stay allowed.

Not covered: rows written straight into PostgreSQL, and deleting a dish (which cascades its translations in the database). The warning logic (BR6) stays in the frontend.

Reload after editing the extension: with `EXTENSIONS_AUTO_RELOAD=true` (default in `.env.example`) Directus reloads on file change; otherwise `docker compose restart directus`. Loaded extensions are listed in `docker compose logs directus` ("Loaded extensions: directus-extension-du-guards").

## Web app against this backend (BE-21)

`npm run dev -w @du-menu-scan/web` always uses mock fixtures. To use a running Directus:

```bash
VITE_API_URL=http://localhost:8055 npm run dev:live -w @du-menu-scan/web
```

`CORS_ORIGIN` must contain the web origin (default `http://localhost:5173`) and `PUBLIC_URL` must be the Directus address the browser can reach, because photo URLs are built from it.

## Public read endpoints (`du-menu-endpoint`, BE-11 and BE-20)

Four GET routes, all without login, all answering `{ "data": ... }` with `Cache-Control: public, max-age=60`: `/du/menu/{code}/today` (MenuView, below), `/du/cafeterias` (active cafeterias, `CafeteriaView[]` sorted by code), `/du/cafeterias/{code}` (404 `CAFETERIA_NOT_FOUND` if unknown or inactive) and `/du/dishes/{id}` (`DishView`, same mapping as the menu; published dishes and approved translations only; a draft, unknown or malformed id is 404 `DISH_NOT_FOUND`). Code: `dist/handlers.js` (routes), `dist/map.js` (mapping). Tests: `directus/test/handlers.test.mjs` uses a stub knex and asserts the safety filters (`is_active`, `status=published`, `status=approved`), so removing one fails the test.

```bash
curl -s localhost:8055/du/cafeterias
curl -s localhost:8055/du/cafeterias/main-hall
curl -s localhost:8055/du/dishes/<dish-uuid>
```

### Today-menu endpoint (BE-11)

`GET /du/menu/{code}/today` returns one pre-shaped `{ "data": MenuView }` (see `packages/shared/src/types.ts`); the web app calls it when `VITE_USE_MOCK=false`. No login needed.

| Query | Meaning |
|---|---|
| `date=YYYY-MM-DD` | Optional, for testing. Default: today in `MENU_TIMEZONE` (default `Asia/Seoul`; a scan at 08:00 KST is still the previous UTC day). Invalid: 400 `INVALID_DATE`. |
| `meal=lunch\|dinner` | Optional. Default: lunch before 15:00 local time, dinner after; if only the other meal is published it is returned. Invalid: 400 `INVALID_MEAL`. |

- Unknown or inactive cafeteria code: 404 `{"errors":[{"message":"Cafeteria not found","extensions":{"code":"CAFETERIA_NOT_FOUND"}}]}` (the client maps it to `null`).
- No published menu for that date/meal, or no published dish left: 200 with `status: "empty"`, `corners: []`. `closed` is never returned: the schema has no closed flag (spec gap).
- Only published menus and dishes and approved translations are returned. The extension reads the database with knex (Directus permissions do not apply), so every query filters explicitly on `is_active`, `status=published` and `status=approved`; the mapper filters again (`dist/map.js`, unit tests in `directus/test/today-menu.test.mjs`).
- Names are `{ ko, ...approved languages }`; the client falls back en -> ko (BR2). `dietTags` = union of ingredient tags and the stored derived tags. `verifiedAt` and `allergensConfirmed` pass through unchanged (never upgraded). `photoUrl` is `<PUBLIC_URL>/assets/<file id>?format=webp&width=800` for a dish with a photo (readable by the public through BE-19), otherwise `null`; `PUBLIC_URL` must be the address phones use to reach Directus (BE-21).
- `Cache-Control: public, max-age=60`. Size: about 1.5 KB for a 1-dish menu and about 29 KB for 4 corners x 6 dishes with 5 ingredients and 3 allergens each (4 languages on ingredients; limit 100 KB).

```bash
curl -s localhost:8055/du/menu/main-hall/today
curl -s "localhost:8055/du/menu/main-hall/today?date=2026-11-25&meal=dinner"
```

## Folders

- `directus/extensions/` mounted into Directus (custom endpoints, hooks); `du-guards/` is the integrity hook above, `du-menu-endpoint/` the public read endpoints (below).
- `directus/snapshots/schema.yaml` schema snapshot (collections, fields, relations).
- `directus/scripts/create-permissions.mjs` roles, policies and permissions (idempotent); the rules themselves are in `permissions-def.mjs`.
- `directus/scripts/create-review-workflow.mjs` Reviewer views and audit fields (BE-16, idempotent).
- `directus/seed/*.csv` reference data; `directus/scripts/import-seed.mjs` imports it (`seed-lib.mjs` holds the CSV parser).
- `directus/scripts/create-schema.mjs` builds the schema on an empty Directus through the REST API; the snapshot is exported from the result.

## Troubleshooting

- **Port 8055 or 5432 already in use:** set `DIRECTUS_PORT` / `DB_PORT_HOST` in `.env` (and `PUBLIC_URL` to match), or stop the other process (`lsof -i :8055`).
- **Directus restarts or exits:** `docker compose logs directus`. Usually a missing `SECRET`, `ADMIN_EMAIL` or `ADMIN_PASSWORD` in `.env`.
- **"password authentication failed":** `DB_PASSWORD` was changed after the volume was created. Run `npm run backend:reset`.
- **Browser blocks requests from the web app (CORS):** `CORS_ORIGIN` must equal the origin of the dev server (default `http://localhost:5173`). For several origins (e.g. `127.0.0.1:5173` or a LAN IP for phone testing) use a comma-separated list.

## QR codes (BE-13)

Printable QR codes per cafeteria (Flow 8). The QR encodes `https://<team domain>/r/<code>` — the S1 route. The script refuses hosting-provider hosts (`*.vercel.app`, `*.pages.dev`, `*.railway.app`, …), localhost and IPs, so codes survive a hosting change.

```bash
npm run qr -- --domain menu.example.org \
  --cafeteria "main-hall=학생회관 식당" --cafeteria dorm --out qr-out
```

Output per cafeteria: `<code>.png` (1024 px, error correction Q) and `<code>.pdf` (A5 poster: name, QR, instruction in ko/en/vi/zh, URL). `qr-out/` is git-ignored. The poster needs one font covering Korean, Chinese and Vietnamese: macOS Arial Unicode or Noto Sans CJK on Linux are found automatically; otherwise pass `--font <file>` or set `QR_FONT`. Codes must match the `cafeteria.code` values in Directus.

Before printing: scan the PDF on screen with an iPhone and an Android camera and check it opens `/r/<code>` on the team domain.

The hosting-provider check is a denylist and cannot be complete: always pass the team's registered domain and check the URL printed on the poster before printing.
