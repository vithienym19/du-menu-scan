// Audit fields of dish_translation (BE-16). Not in product/data-specification.md yet (spec gap,
// reported to the PM). Shared by create-schema.mjs (fresh stack) and create-review-workflow.mjs
// (existing stack). Values are written by the du-guards hook only; read-only in the admin UI and
// absent from the Staff and Reviewer field lists.

export const REVIEWED_BY = {
  field: "reviewed_by",
  type: "uuid",
  meta: {
    interface: "select-dropdown-m2o",
    special: ["m2o"],
    readonly: true,
    options: { template: "{{first_name}} {{last_name}}" },
    note: "Set automatically when the translation is approved",
  },
  schema: { is_nullable: true },
};

export const REVIEWED_AT = {
  field: "reviewed_at",
  type: "timestamp",
  meta: {
    interface: "datetime",
    special: ["cast-timestamp"],
    readonly: true,
    note: "Set automatically when the translation is approved",
  },
  schema: { is_nullable: true },
};

export const REVIEWED_BY_RELATION = {
  collection: "dish_translation",
  field: "reviewed_by",
  related_collection: "directus_users",
  meta: { one_field: null },
  schema: { on_delete: "SET NULL" },
};
