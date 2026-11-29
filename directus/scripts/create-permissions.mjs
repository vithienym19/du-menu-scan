// Creates/updates roles, policies and permissions (product/technical-architecture.md §3, BR7, BR8)
// through the Directus REST API. Idempotent: safe to run any number of times. The permission
// rows of the three managed policies (Public, Staff, Reviewer) are replaced by the definitions
// below, so manual edits to those policies are overwritten. Admin is the built-in Administrator
// role and is not touched. Users are not created here (create them in the admin UI).
//
// Usage: DIRECTUS_URL=http://localhost:8055 ADMIN_EMAIL=... ADMIN_PASSWORD=... \
//          node directus/scripts/create-permissions.mjs
// Order: schema apply -> create-permissions -> seed (collections must exist first).

const URL_BASE = (
  process.env.DIRECTUS_URL ?? `http://localhost:${process.env.DIRECTUS_PORT ?? 8055}`
).replace(/\/$/, "");
const EMAIL = process.env.ADMIN_EMAIL;
const PASSWORD = process.env.ADMIN_PASSWORD;
if (!EMAIL || !PASSWORD) throw new Error("Set ADMIN_EMAIL and ADMIN_PASSWORD");

import { PUBLIC, REVIEWER, STAFF } from "./permissions-def.mjs";

let token;
async function api(method, path, body) {
  const res = await fetch(`${URL_BASE}${path}`, {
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

const MANAGED = [
  { name: "Staff", description: "Cafeteria staff: menus and dishes", app: true, rules: STAFF },
  { name: "Reviewer", description: "Translation reviewer", app: true, rules: REVIEWER },
];

async function findOrCreate(path, name, create) {
  const found = await api("GET", `${path}?filter[name][_eq]=${encodeURIComponent(name)}&limit=1`);
  if (found.length) return found[0];
  return api("POST", path, create);
}

// Create the new rows first, then delete the old ones: never a moment with zero permissions.
async function replacePermissions(policy, rules, label) {
  const old = await api("GET", `/permissions?filter[policy][_eq]=${policy}&limit=-1&fields=id`);
  await api(
    "POST",
    "/permissions",
    rules.map((r) => ({ ...r, policy })),
  );
  if (old.length)
    await api(
      "DELETE",
      "/permissions",
      old.map((o) => o.id),
    );
  console.log(`${label}: ${rules.length} permissions`);
}

async function main() {
  const login = await api("POST", "/auth/login", { email: EMAIL, password: PASSWORD });
  token = login.access_token;

  // Public policy = policy attached to no role and no user
  const publicAccess = await api(
    "GET",
    "/access?filter[role][_null]=true&filter[user][_null]=true&limit=2",
  );
  if (publicAccess.length !== 1)
    throw new Error(`Expected exactly 1 Public policy, found ${publicAccess.length}`);
  await replacePermissions(publicAccess[0].policy, PUBLIC, "Public");

  for (const m of MANAGED) {
    const policy = await findOrCreate("/policies", m.name, {
      name: m.name,
      description: m.description,
      icon: "badge",
      admin_access: false,
      app_access: m.app,
      enforce_tfa: false,
    });
    // keep flags in sync on re-run
    await api("PATCH", `/policies/${policy.id}`, { admin_access: false, app_access: m.app });
    const role = await findOrCreate("/roles", m.name, { name: m.name });
    const link = await api(
      "GET",
      `/access?filter[role][_eq]=${role.id}&filter[policy][_eq]=${policy.id}&limit=1`,
    );
    if (!link.length) await api("POST", "/access", { role: role.id, policy: policy.id });
    await replacePermissions(policy.id, m.rules, m.name);
  }
  console.log("done");
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
