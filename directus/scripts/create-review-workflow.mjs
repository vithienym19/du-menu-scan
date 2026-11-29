// Translation review workflow setup (BE-16, BR7, Flow 7 / M3).
//  1. Makes sure dish_translation has the audit fields reviewed_by and reviewed_at (migration for
//     stacks built from an older snapshot; a fresh `schema apply` already has them).
//  2. Creates the Reviewer's views (Directus presets/bookmarks on dish_translation): the default
//     view of the role shows status=draft; one bookmark "all drafts" and one per language.
// The approve rules themselves live in the du-guards hook (audit stamp, text edit -> draft) and
// in the Reviewer permissions (create-permissions.mjs).
// Idempotent: fields are created if missing, presets are matched by role + collection + bookmark.
//
// Usage: npm run backend:review   (ADMIN_EMAIL / ADMIN_PASSWORD / DIRECTUS_PORT from .env)
// Order: schema apply -> create-permissions (creates the Reviewer role) -> create-review-workflow.

import { readFileSync } from "node:fs";
import { REVIEWED_AT, REVIEWED_BY, REVIEWED_BY_RELATION } from "./review-fields.mjs";

const URL_BASE = (
  process.env.DIRECTUS_URL ?? `http://localhost:${process.env.DIRECTUS_PORT ?? 8055}`
).replace(/\/$/, "");
const EMAIL = process.env.ADMIN_EMAIL;
const PASSWORD = process.env.ADMIN_PASSWORD;
if (!EMAIL || !PASSWORD) throw new Error("Set ADMIN_EMAIL and ADMIN_PASSWORD");

const languages = JSON.parse(
  readFileSync(new URL("../../packages/shared/src/languages.json", import.meta.url), "utf8"),
).filter((l) => l.code !== "ko");

let token;
async function api(method, path, body, { allow404 = false } = {}) {
  const res = await fetch(`${URL_BASE}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  if (allow404 && (res.status === 404 || res.status === 403)) return undefined;
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status} ${text}`);
  return text ? JSON.parse(text).data : null;
}

const COLLECTION = "dish_translation";
const draft = { status: { _eq: "draft" } };
const layoutQuery = {
  tabular: {
    fields: ["dish_id.name_ko", "lang", "name", "description", "source", "status"],
    sort: ["dish_id.name_ko"],
  },
};

async function ensureAuditFields() {
  for (const def of [REVIEWED_BY, REVIEWED_AT]) {
    const have = await api("GET", `/fields/${COLLECTION}/${def.field}`, undefined, {
      allow404: true,
    });
    if (have) continue;
    await api("POST", `/fields/${COLLECTION}`, def);
    console.log(`field ${COLLECTION}.${def.field} created`);
  }
  const rels = await api("GET", `/relations/${COLLECTION}`);
  if (!rels.some((r) => r.field === "reviewed_by")) {
    await api("POST", "/relations", REVIEWED_BY_RELATION);
    console.log("relation dish_translation.reviewed_by -> directus_users created");
  }
}

async function ensurePreset(role, bookmark, filter, extra = {}) {
  const bm =
    bookmark === null
      ? "filter[bookmark][_null]=true"
      : `filter[bookmark][_eq]=${encodeURIComponent(bookmark)}`;
  const found = await api(
    "GET",
    `/presets?filter[role][_eq]=${role}&filter[user][_null]=true&filter[collection][_eq]=${COLLECTION}&${bm}&limit=-1&fields=id`,
  );
  const body = {
    role,
    user: null,
    collection: COLLECTION,
    bookmark,
    layout: "tabular",
    layout_query: layoutQuery,
    filter,
    ...extra,
  };
  if (found.length) {
    await api("PATCH", `/presets/${found[0].id}`, body);
    for (const dup of found.slice(1)) await api("DELETE", `/presets/${dup.id}`);
  } else {
    await api("POST", "/presets", body);
  }
  console.log(`preset ${bookmark ?? "(role default)"}`);
}

async function main() {
  const auth = await api("POST", "/auth/login", { email: EMAIL, password: PASSWORD });
  token = auth.access_token;

  await ensureAuditFields();

  const roles = await api("GET", "/roles?filter[name][_eq]=Reviewer&limit=1");
  if (!roles.length) throw new Error("Reviewer role not found: run backend:permissions first");
  const role = roles[0].id;

  await ensurePreset(role, null, draft);
  await ensurePreset(role, "Review: all drafts", draft, { icon: "rate_review", color: "#FFA439" });
  for (const l of languages) {
    await ensurePreset(
      role,
      `Review: ${l.englishName} drafts`,
      { _and: [draft, { lang: { _eq: l.code } }] },
      { icon: "translate", color: "#6644FF" },
    );
  }
  console.log("done");
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
