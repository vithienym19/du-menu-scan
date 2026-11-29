// Permission definitions of the managed policies (Public, Staff, Reviewer). Pure data, no I/O
// besides reading languages.json, so tests can assert the safety rules (BR7, BR8).

import { readFileSync } from "node:fs";

const LANG_CODES = JSON.parse(
  readFileSync(new URL("../../packages/shared/src/languages.json", import.meta.url), "utf8"),
).map((l) => l.code);

// ---- filters ----
const eq = (field, value) => ({ [field]: { _eq: value } });
const dishPublished = { dish_id: eq("status", "published") };

// permission helper: p(collection, action, { permissions, validation, fields })
const p = (collection, action, { permissions = null, validation = null, fields = ["*"] } = {}) => ({
  collection,
  action,
  permissions,
  validation,
  fields,
});

// ---- Public (anonymous): read published data, create scan_event only ----
const PUBLIC = [
  p("cafeteria", "read", { permissions: eq("is_active", true) }),
  p("corner", "read", { permissions: { cafeteria_id: eq("is_active", true) } }),
  p("daily_menu", "read", { permissions: eq("status", "published") }),
  p("menu_item", "read", {
    permissions: {
      _and: [{ daily_menu_id: eq("status", "published") }, { dish_id: eq("status", "published") }],
    },
  }),
  p("dish", "read", { permissions: eq("status", "published") }),
  // no reviewed_by / reviewed_at: the identity of the reviewer is not public (BE-16)
  p("dish_translation", "read", {
    permissions: { _and: [eq("status", "approved"), dishPublished] },
    fields: ["id", "dish_id", "lang", "name", "description", "source", "status"],
  }),
  p("dish_ingredient", "read", { permissions: dishPublished }),
  p("dish_allergen", "read", { permissions: dishPublished }),
  // reference vocabulary: all rows
  p("ingredient", "read"),
  p("ingredient_diet_tag", "read"),
  p("allergen", "read"),
  p("diet_tag", "read"),
  // BR8: write-only analytics; no read/update/delete
  p("scan_event", "create", {
    fields: ["cafeteria_id", "lang", "entry"],
    validation: {
      _and: [{ lang: { _in: LANG_CODES } }, { entry: { _in: ["qr", "direct"] } }],
    },
  }),
  // BE-19: only files used as the photo of a published dish (reverse alias dishes_photo on
  // directus_files). Never all files. Minimal fields: enough to serve /assets/<id>.
  p("directus_files", "read", {
    permissions: { dishes_photo: eq("status", "published") },
    fields: ["id", "type", "width", "height"],
  }),
];

// ---- Staff: menus and dishes. No delete on daily_menu, dish, ingredient, allergen. ----
const STAFF = [
  p("cafeteria", "read"),
  p("corner", "create"),
  p("corner", "read"),
  p("corner", "update"),
  p("daily_menu", "create"),
  p("daily_menu", "read"),
  p("daily_menu", "update"),
  p("menu_item", "create"),
  p("menu_item", "read"),
  p("menu_item", "update"),
  p("menu_item", "delete"),
  // BE-17: the app shows manual flow buttons (Copy menu to another date) only if the role can
  // read the flow definition. Manual flows only; operations stay hidden.
  // Staff only need enough of a manual flow to show its button (least privilege, BE-17 review).
  p("directus_flows", "read", {
    permissions: eq("trigger", "manual"),
    fields: ["id", "name", "icon", "color", "description", "status", "trigger", "options"],
  }),
  p("dish", "create"),
  p("dish", "read"),
  p("dish", "update"),
  p("dish_ingredient", "create"),
  p("dish_ingredient", "read"),
  p("dish_ingredient", "update"),
  p("dish_ingredient", "delete"), // junction rows: needed to correct a recipe
  p("dish_allergen", "create"),
  p("dish_allergen", "read"),
  p("dish_allergen", "update"),
  p("dish_allergen", "delete"),
  p("ingredient", "create"),
  p("ingredient", "read"),
  p("ingredient", "update"),
  p("ingredient_diet_tag", "create"),
  p("ingredient_diet_tag", "read"),
  p("ingredient_diet_tag", "update"),
  p("ingredient_diet_tag", "delete"),
  // translations: staff can only add drafts and edit drafts; approval is the Reviewer's job
  p("dish_translation", "create", { validation: eq("status", "draft") }),
  p("dish_translation", "read"),
  p("dish_translation", "update", {
    permissions: eq("status", "draft"),
    validation: eq("status", "draft"),
    fields: ["name", "description", "lang"],
  }),
  // read-only vocabularies
  p("allergen", "read"),
  p("diet_tag", "read"),
  p("scan_event", "read"),
  // dish photos
  p("directus_files", "create"),
  p("directus_files", "read"),
  p("directus_files", "update"),
];

// ---- Reviewer: translations only (BE-16). Read dishes and translations (drafts included, so
// they can be reviewed); update only name, description and status of a translation, plus the
// audit fields reviewed_by / reviewed_at. Directus validates the payload AFTER the du-guards
// hook, and the hook adds the stamp itself, so the role needs the two fields; a request that
// contains them is rejected by the hook (400) before the stamp is added, so they are never
// writable by hand. No create/delete, nothing on dish or any other collection. ----
const REVIEWER = [
  p("dish", "read"),
  p("dish_translation", "read"),
  p("dish_translation", "update", {
    fields: ["name", "description", "status", "reviewed_by", "reviewed_at"],
    validation: { status: { _in: ["draft", "approved"] } },
  }),
];

export { PUBLIC, STAFF, REVIEWER };
