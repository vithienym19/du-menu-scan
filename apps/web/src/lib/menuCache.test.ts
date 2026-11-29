import { fixtureMenus, type MenuView } from "@du-menu-scan/shared";
import { beforeEach, describe, expect, it } from "vitest";

import {
  clearCachedMenu,
  findCachedDish,
  getTodayIsoDate,
  isCachedMenuFromOtherDate,
  isMenuView,
  menuCacheKey,
  readCachedMenu,
  writeCachedMenu,
} from "./menuCache";

function cloneMainHall(): MenuView {
  return structuredClone(fixtureMenus["main-hall"]!);
}

describe("lib/menuCache (UI-10 hardening)", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("round-trips valid fixture menus and clears them", () => {
    for (const [code, menu] of Object.entries(fixtureMenus)) {
      writeCachedMenu(code, menu);
      expect(readCachedMenu(code)).toEqual(menu);

      clearCachedMenu(code);
      expect(readCachedMenu(code)).toBeNull();
    }
  });

  it("rejects corrupt JSON and non-object values", () => {
    const key = menuCacheKey("main-hall");
    for (const bad of ["{not-valid-json", "null", "[]", "42", '"hello"', "{}"]) {
      window.localStorage.setItem(key, bad);
      expect(readCachedMenu("main-hall")).toBeNull();
    }
  });

  it("rejects cached menu belonging to another cafeteria", () => {
    const dormMenu = structuredClone(fixtureMenus.dorm!);
    window.localStorage.setItem(menuCacheKey("main-hall"), JSON.stringify(dormMenu));

    expect(readCachedMenu("main-hall")).toBeNull();
  });

  it("refuses to write a menu under a mismatched cafeteria code", () => {
    const dormMenu = structuredClone(fixtureMenus.dorm!);
    writeCachedMenu("main-hall", dormMenu);

    expect(window.localStorage.getItem(menuCacheKey("main-hall"))).toBeNull();
  });

  it("rejects menus with invalid date, meal, status, or openingHours", () => {
    const cases: Array<(menu: Record<string, unknown>) => void> = [
      (m) => {
        m.date = "2026-02-31";
      },
      (m) => {
        m.date = "not-a-date";
      },
      (m) => {
        m.meal = "breakfast";
      },
      (m) => {
        m.status = "draft";
      },
      (m) => {
        (m.cafeteria as Record<string, unknown>).openingHours = null;
      },
      (m) => {
        (m.cafeteria as Record<string, unknown>).id = "";
      },
    ];

    for (const mutate of cases) {
      const candidate = cloneMainHall() as unknown as Record<string, unknown>;
      mutate(candidate);
      window.localStorage.setItem(menuCacheKey("main-hall"), JSON.stringify(candidate));
      expect(readCachedMenu("main-hall")).toBeNull();
    }
  });

  it("rejects menus with malformed corners or items", () => {
    const badCorners: Array<(menu: MenuView) => unknown> = [
      (m) => ({ ...m, corners: "not-an-array" }),
      (m) => ({ ...m, corners: [null] }),
      (m) => ({ ...m, corners: [{ ...m.corners[0]!, id: "" }] }),
      (m) => ({ ...m, corners: [{ ...m.corners[0]!, name: { en: "No Korean" } }] }),
      (m) => ({ ...m, corners: [{ ...m.corners[0]!, items: "wrong" }] }),
      (m) => ({
        ...m,
        corners: [
          { ...m.corners[0]!, items: [{ dish: m.corners[0]!.items[0]!.dish, price: "5000" }] },
        ],
      }),
      (m) => ({
        ...m,
        corners: [
          {
            ...m.corners[0]!,
            items: [{ price: 5000, dish: { ...m.corners[0]!.items[0]!.dish, id: "" } }],
          },
        ],
      }),
      (m) => ({
        ...m,
        corners: [
          {
            ...m.corners[0]!,
            items: [{ price: 5000, dish: { ...m.corners[0]!.items[0]!.dish, spiceLevel: 9 } }],
          },
        ],
      }),
      (m) => ({
        ...m,
        corners: [
          {
            ...m.corners[0]!,
            items: [
              { price: 5000, dish: { ...m.corners[0]!.items[0]!.dish, dietTags: ["unknown-tag"] } },
            ],
          },
        ],
      }),
      (m) => ({
        ...m,
        corners: [
          {
            ...m.corners[0]!,
            items: [
              {
                price: 5000,
                dish: { ...m.corners[0]!.items[0]!.dish, allergensConfirmed: "yes" },
              },
            ],
          },
        ],
      }),
      (m) => ({
        ...m,
        corners: [
          {
            ...m.corners[0]!,
            items: [
              {
                price: 5000,
                dish: {
                  ...m.corners[0]!.items[0]!.dish,
                  ingredients: [{ name: { ko: "두부" }, isMain: "true", isHidden: false }],
                },
              },
            ],
          },
        ],
      }),
      (m) => ({
        ...m,
        corners: [
          {
            ...m.corners[0]!,
            items: [
              {
                price: 5000,
                dish: {
                  ...m.corners[0]!.items[0]!.dish,
                  allergens: [{ code: "", name: { ko: "대두" } }],
                },
              },
            ],
          },
        ],
      }),
      (m) => ({
        ...m,
        corners: [
          {
            ...m.corners[0]!,
            items: [
              {
                price: 5000,
                dish: {
                  ...m.corners[0]!.items[0]!.dish,
                  name: { ko: "된장찌개", en: 123 },
                },
              },
            ],
          },
        ],
      }),
    ];

    for (const buildBad of badCorners) {
      const bad = buildBad(cloneMainHall());
      expect(isMenuView(bad)).toBe(false);
      window.localStorage.setItem(menuCacheKey("main-hall"), JSON.stringify(bad));
      expect(readCachedMenu("main-hall")).toBeNull();
    }
  });

  it("computes today's date in Asia/Seoul (D-024) and flags older cached dates", () => {
    // 2026-11-29 16:00 UTC === 2026-11-30 01:00 KST
    const kstNextDay = new Date("2026-11-29T16:00:00Z");
    expect(getTodayIsoDate(kstNextDay)).toBe("2026-11-30");

    expect(isCachedMenuFromOtherDate({ date: "2026-11-30" }, "2026-11-30")).toBe(false);
    expect(isCachedMenuFromOtherDate({ date: "2026-11-29" }, "2026-11-30")).toBe(true);
    expect(isCachedMenuFromOtherDate({ date: "2026-11-25" }, "2026-11-30")).toBe(true);
  });

  it("finds cached dish details from cached menus without a second cache", () => {
    const mainMenu = cloneMainHall();
    writeCachedMenu("main-hall", mainMenu);

    const match = findCachedDish("dish-doenjang-jjigae");
    expect(match).not.toBeNull();
    expect(match?.dish.name.ko).toBe("된장찌개");
    expect(match?.menuDate).toBe("2026-11-25");
    expect(match?.cafeteriaCode).toBe("main-hall");

    expect(findCachedDish("dish-does-not-exist")).toBeNull();
  });

  it("ignores corrupt or mismatched cafeteria entries when looking up a cached dish", () => {
    const mainMenu = cloneMainHall();
    // Corrupt entry under dorm
    window.localStorage.setItem(menuCacheKey("dorm"), "{broken");
    // Mismatched cafeteria code under engineering
    window.localStorage.setItem(menuCacheKey("engineering"), JSON.stringify(mainMenu));

    expect(findCachedDish("dish-doenjang-jjigae")).toBeNull();
  });

  it("prefers matching date or newest cached menu when the same dish exists in multiple caches", () => {
    const olderMenu = cloneMainHall();
    olderMenu.date = "2026-11-24";
    writeCachedMenu("main-hall", olderMenu);

    const newerDormMenu: MenuView = {
      ...cloneMainHall(),
      cafeteria: structuredClone(fixtureMenus.dorm!.cafeteria),
      date: "2026-11-28",
    };
    writeCachedMenu("dorm", newerDormMenu);

    expect(findCachedDish("dish-doenjang-jjigae")?.menuDate).toBe("2026-11-28");
    expect(findCachedDish("dish-doenjang-jjigae", "2026-11-24")?.menuDate).toBe("2026-11-24");
  });
});
