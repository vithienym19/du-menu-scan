import { describe, expect, it } from "vitest";
import {
  assertNoHandAudit,
  reviewOnCreate,
  reviewOnUpdate,
  reviewOnUpdateMany,
  textChanged,
} from "../extensions/du-guards/dist/review.js";
import { PUBLIC, REVIEWER, STAFF } from "../scripts/permissions-def.mjs";

const ctx = { user: "user-1", now: "2026-11-30T00:00:00.000Z" };
const fail = (reason) => {
  throw new Error(reason);
};
const draftRow = { id: 1, status: "draft", name: "Soup", description: "Hot" };
const approvedRow = {
  ...draftRow,
  status: "approved",
  reviewed_by: "user-0",
  reviewed_at: "2026-01-01T00:00:00.000Z",
};

describe("translation review rules (BR7)", () => {
  it("approving a draft stamps reviewer and time", () => {
    expect(reviewOnUpdate(draftRow, { status: "approved" }, ctx)).toEqual({
      status: "approved",
      reviewed_by: "user-1",
      reviewed_at: ctx.now,
    });
  });

  it("editing and approving a draft in one request is allowed and stamped", () => {
    const out = reviewOnUpdate(draftRow, { name: "Better soup", status: "approved" }, ctx);
    expect(out).toMatchObject({ name: "Better soup", status: "approved", reviewed_by: "user-1" });
  });

  it("editing the text of an approved row returns it to draft and clears the stamp", () => {
    expect(reviewOnUpdate(approvedRow, { name: "Changed" }, ctx)).toEqual({
      name: "Changed",
      status: "draft",
      reviewed_by: null,
      reviewed_at: null,
    });
  });

  it("text edit wins even if the request says status approved", () => {
    const out = reviewOnUpdate(approvedRow, { description: "New", status: "approved" }, ctx);
    expect(out.status).toBe("draft");
    expect(out.reviewed_by).toBeNull();
  });

  it("re-sending identical text of an approved row keeps it approved and the stamp", () => {
    const out = reviewOnUpdate(approvedRow, { name: "Soup", description: "Hot" }, ctx);
    expect(out).toEqual({ name: "Soup", description: "Hot" });
  });

  it("treats null and empty description as the same", () => {
    expect(textChanged({ description: null }, { description: "" })).toBe(false);
  });

  it("unapproving clears the stamp", () => {
    expect(reviewOnUpdate(approvedRow, { status: "draft" }, ctx)).toEqual({
      status: "draft",
      reviewed_by: null,
      reviewed_at: null,
    });
  });

  it("a draft edit without status change adds nothing", () => {
    expect(reviewOnUpdate(draftRow, { name: "Other" }, ctx)).toEqual({ name: "Other" });
  });

  it("a created approved translation is stamped, a draft is not", () => {
    expect(reviewOnCreate({ status: "approved" }, ctx)).toMatchObject({ reviewed_by: "user-1" });
    expect(reviewOnCreate({ status: "draft" }, ctx)).toEqual({ status: "draft" });
  });

  it("audit fields cannot be written by hand", () => {
    expect(() => assertNoHandAudit({ reviewed_by: "x" }, fail)).toThrow(/set automatically/);
    expect(() => assertNoHandAudit({ reviewed_at: "x" }, fail)).toThrow(/set automatically/);
    expect(() => assertNoHandAudit({ name: "x" }, fail)).not.toThrow();
  });

  it("batch updates with diverging outcomes are refused", () => {
    expect(() => reviewOnUpdateMany([draftRow, approvedRow], { name: "X" }, ctx, fail)).toThrow(
      /one at a time/,
    );
    expect(
      reviewOnUpdateMany([draftRow, { ...draftRow, id: 2 }], { status: "approved" }, ctx, fail),
    ).toMatchObject({ status: "approved" });
  });
});

describe("permissions: draft translations stay private (BR7)", () => {
  const rule = (set, collection, action) =>
    set.find((r) => r.collection === collection && r.action === action);

  it("public reads translations only when approved and the dish is published", () => {
    const r = rule(PUBLIC, "dish_translation", "read");
    expect(JSON.stringify(r.permissions)).toContain('"status":{"_eq":"approved"}');
    expect(JSON.stringify(r.permissions)).toContain('"dish_id":{"status":{"_eq":"published"}}');
  });

  it("public cannot read the reviewer identity", () => {
    const r = rule(PUBLIC, "dish_translation", "read");
    expect(r.fields).not.toContain("*");
    expect(r.fields).not.toContain("reviewed_by");
    expect(r.fields).not.toContain("reviewed_at");
  });

  it("public cannot write anything (scans go through POST /du/scans, BE-21)", () => {
    const writes = PUBLIC.filter((r) => r.action !== "read").map((r) => r.collection);
    expect(writes).toEqual([]);
  });

  it("reviewer updates only text, status and the hook-set stamp of a translation", () => {
    const u = rule(REVIEWER, "dish_translation", "update");
    expect(u.fields).toEqual(["name", "description", "status", "reviewed_by", "reviewed_at"]);
    expect(REVIEWER.filter((r) => r.action !== "read")).toHaveLength(1);
    expect(REVIEWER.every((r) => ["dish", "dish_translation"].includes(r.collection))).toBe(true);
  });

  it("staff cannot approve or touch audit fields", () => {
    const c = rule(STAFF, "dish_translation", "create");
    expect(c.validation).toEqual({ status: { _eq: "draft" } });
    const u = rule(STAFF, "dish_translation", "update");
    expect(u.fields).not.toContain("status");
    expect(u.fields).not.toContain("reviewed_by");
  });
});
