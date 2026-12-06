// DEMO data for local development and phone testing (BE-22): two cafeterias, corners, 11 dishes
// with translations, ingredients and allergens, and today's lunch + dinner menus.
//
// NOT VERIFIED FOOD DATA. The dishes are marked "allergens confirmed" only so the app can show
// them; nobody checked them against a real recipe. Real dishes come from BE-07 (verified by the
// Korean team member). For that reason the script refuses to run against a non-local Directus.
//
// Usage: npm run backend:seed:demo            (reads .env: DIRECTUS_URL or DIRECTUS_PORT, ADMIN_*)
//        DEMO_DATE=2026-12-01 npm run backend:seed:demo   (another day; default: today in Asia/Seoul)
// Order: schema apply -> permissions -> seed (reference data) -> seed:demo.
// Runs once on an empty database (refuses if any cafeteria exists). Start over: npm run backend:reset.

import { CAFETERIAS, DISHES } from "./seed-demo-data.mjs";

const BASE = (
  process.env.DIRECTUS_URL ?? `http://localhost:${process.env.DIRECTUS_PORT ?? 8055}`
).replace(/\/$/, "");
const EMAIL = process.env.ADMIN_EMAIL;
const PASSWORD = process.env.ADMIN_PASSWORD;
function die(message) {
  console.error(message);
  process.exit(1);
}
if (!EMAIL || !PASSWORD) die("Set ADMIN_EMAIL and ADMIN_PASSWORD (see .env.example)");

// This computer only (loopback). A private-network address is refused too: a staging server can
// live on one. Phone testing does not need it, because the scripts always talk to localhost.
const LOCAL_HOST = /^(localhost|127\.\d+\.\d+\.\d+|\[::1\])$/;
const host = new URL(BASE).hostname;
if (!LOCAL_HOST.test(host))
  die(`Refusing to load unverified demo data into ${host}: local Directus only.`);

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const date =
  process.env.DEMO_DATE ??
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());
if (!DATE_RE.test(date)) die("DEMO_DATE must be YYYY-MM-DD");

let token;
async function api(method, path, body) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status} ${text}`);
  return text ? JSON.parse(text).data : null;
}

async function createDish(d, ingredientId) {
  const row = await api("POST", "/items/dish", {
    name_ko: d.ko,
    description_ko: d.desc ?? null,
    spice_level: d.spice,
    allergens_confirmed: true,
    verified_at: d.noVerifiedDate ? null : date,
    status: "draft",
  });
  for (const [lang, [name, description]] of Object.entries(d.tr))
    await api("POST", "/items/dish_translation", {
      dish_id: row.id,
      lang,
      name,
      description: description ?? null,
      status: "approved",
      source: "human",
    });
  const links = [
    ...(d.main ?? []).map((n) => [n, true, false]),
    ...(d.other ?? []).map((n) => [n, false, false]),
    ...(d.hidden ?? []).map((n) => [n, false, true]),
  ];
  for (const [name, isMain, isHidden] of links)
    await api("POST", "/items/dish_ingredient", {
      dish_id: row.id,
      ingredient_id: ingredientId(name),
      is_main: isMain,
      is_hidden: isHidden,
    });
  for (const code of d.allergens ?? [])
    await api("POST", "/items/dish_allergen", { dish_id: row.id, allergen_code: code });
  // Publishing goes through the du-guards checks (BR1) like any staff edit.
  await api("PATCH", `/items/dish/${row.id}`, { status: "published" });
  return row.id;
}

async function main() {
  token = (await api("POST", "/auth/login", { email: EMAIL, password: PASSWORD })).access_token;

  if ((await api("GET", "/items/cafeteria?limit=1&fields=id")).length)
    throw new Error(
      "Cafeterias already exist: demo data runs on an empty database only (npm run backend:reset).",
    );

  const ingredients = await api("GET", "/items/ingredient?limit=-1&fields=id,name_ko");
  if (!ingredients.length) throw new Error("No ingredients: run `npm run backend:seed` first.");
  const byName = new Map(ingredients.map((r) => [r.name_ko, r.id]));
  const ingredientId = (name) => {
    if (!byName.has(name)) throw new Error(`Ingredient ${name} is not in the reference seed`);
    return byName.get(name);
  };
  // Check every name before writing anything.
  for (const d of Object.values(DISHES))
    for (const n of [...(d.main ?? []), ...(d.other ?? []), ...(d.hidden ?? [])]) ingredientId(n);

  const dishIds = {};
  for (const [key, d] of Object.entries(DISHES)) dishIds[key] = await createDish(d, ingredientId);

  for (const c of CAFETERIAS) {
    const caf = await api("POST", "/items/cafeteria", {
      code: c.code,
      name_ko: c.ko,
      names: { en: c.en, vi: c.vi },
      opening_hours: c.hours,
      is_active: true,
    });
    const cornerIds = {};
    let sort = 1;
    for (const [key, [ko, en, vi]] of Object.entries(c.corners))
      cornerIds[key] = (
        await api("POST", "/items/corner", {
          cafeteria_id: caf.id,
          name_ko: ko,
          names: { en, vi },
          sort: sort++,
        })
      ).id;
    for (const [meal, items] of Object.entries(c.menus)) {
      const menu = await api("POST", "/items/daily_menu", {
        cafeteria_id: caf.id,
        date,
        meal,
        status: "draft",
      });
      let itemSort = 1;
      for (const [corner, dish, price] of items)
        await api("POST", "/items/menu_item", {
          daily_menu_id: menu.id,
          corner_id: cornerIds[corner],
          dish_id: dishIds[dish],
          price,
          sort: itemSort++,
        });
      await api("PATCH", `/items/daily_menu/${menu.id}`, { status: "published" });
    }
  }

  console.log(
    `Demo data for ${date}: ${Object.keys(DISHES).length} dishes, ${CAFETERIAS.length} cafeterias ` +
      `(${CAFETERIAS.map((c) => c.code).join(", ")}), lunch + dinner. NOT verified food data.`,
  );
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
