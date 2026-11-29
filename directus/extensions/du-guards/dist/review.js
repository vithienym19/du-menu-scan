// Translation review rules (BE-16, BR7). Pure functions: no database, no Directus imports.
//  - reviewed_by / reviewed_at are set by the server only; a request that contains them is refused.
//  - Approving (draft -> approved) stamps reviewed_by (acting user) and reviewed_at.
//  - Changing the text (name, description) of an approved translation returns it to draft and
//    clears the stamp, so approved text never changes without a new review.
//  - Going back to draft clears the stamp.

export const AUDIT_FIELDS = ["reviewed_by", "reviewed_at"];
const TEXT_FIELDS = ["name", "description"];

const has = (obj, k) => obj != null && Object.prototype.hasOwnProperty.call(obj, k);
const norm = (v) => (v == null ? "" : String(v));

export function textChanged(existing, payload) {
  return TEXT_FIELDS.some((f) => has(payload, f) && norm(payload[f]) !== norm(existing?.[f]));
}

// Calls `fail(reason)` (which throws) when the request tries to write the audit fields by hand.
export function assertNoHandAudit(payload, fail) {
  for (const f of AUDIT_FIELDS) {
    if (has(payload, f)) {
      fail(`dish_translation.${f} is set automatically when a translation is approved.`);
    }
  }
}

const stamp = (user, now) => ({ reviewed_by: user ?? null, reviewed_at: now });
const clear = { reviewed_by: null, reviewed_at: null };

// Payload for a new translation.
export function reviewOnCreate(payload, { user, now }) {
  return payload.status === "approved" ? { ...payload, ...stamp(user, now) } : payload;
}

// Payload for an update of one existing row.
export function reviewOnUpdate(existing, payload, { user, now }) {
  const before = existing.status;
  let after = has(payload, "status") ? payload.status : before;
  if (before === "approved" && textChanged(existing, payload)) after = "draft";
  const out = { ...payload };
  if (after !== before || has(payload, "status")) out.status = after;
  if (after === "approved" && before !== "approved") Object.assign(out, stamp(user, now));
  else if (after !== "approved" && before === "approved") Object.assign(out, clear);
  return out;
}

// Several rows share one payload: all of them must come out the same.
export function reviewOnUpdateMany(rows, payload, ctx, fail) {
  const results = rows.map((r) => reviewOnUpdate(r, payload, ctx));
  const first = JSON.stringify(results[0]);
  if (results.some((r) => JSON.stringify(r) !== first)) {
    fail("Translations in different review states must be updated one at a time.");
  }
  return results[0] ?? payload;
}
