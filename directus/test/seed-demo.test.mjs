import { describe, expect, it } from "vitest";
import { CAFETERIAS, DISHES } from "../scripts/seed-demo-data.mjs";
import { loadAllergens, loadIngredients } from "../scripts/seed-lib.mjs";

// The demo data must stay loadable: every name and code it uses must exist in the reference seed,
// and every dish must pass the publish guard (BR1), or `npm run backend:seed:demo` fails halfway.
const ingredientNames = new Set(loadIngredients().map((i) => i.name_ko));
const allergenCodes = new Set(loadAllergens().map((a) => a.code));
const dishes = Object.entries(DISHES);

describe("demo data (BE-22)", () => {
  it.each(dishes)("%s uses only seeded ingredients and allergens", (_key, d) => {
    for (const n of [...(d.main ?? []), ...(d.other ?? []), ...(d.hidden ?? [])])
      expect(ingredientNames, n).toContain(n);
    for (const a of d.allergens ?? []) expect(allergenCodes, a).toContain(a);
  });

  it.each(dishes)("%s can be published (Korean name, spice 0-4, English name)", (_key, d) => {
    expect(d.ko).toBeTruthy();
    expect(Number.isInteger(d.spice) && d.spice >= 0 && d.spice <= 4).toBe(true);
    expect(d.tr.en?.[0]).toBeTruthy();
  });

  it("keeps the two safety examples (BR2 fallback, BR3 not verified)", () => {
    expect(Object.keys(DISHES.japchae.tr)).toEqual(["en"]);
    expect(DISHES.tofu.noVerifiedDate).toBe(true);
  });

  it("menus reference existing corners and dishes", () => {
    for (const c of CAFETERIAS) {
      expect(c.code).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
      for (const items of Object.values(c.menus))
        for (const [corner, dish, price] of items) {
          expect(Object.keys(c.corners)).toContain(corner);
          expect(Object.keys(DISHES)).toContain(dish);
          expect(price === null || (Number.isInteger(price) && price > 0)).toBe(true);
        }
    }
  });
});
