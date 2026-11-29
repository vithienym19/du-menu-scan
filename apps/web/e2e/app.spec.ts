import { expect, type Page, test } from "@playwright/test";

// Relative source imports: Playwright's ESM loader cannot load @du-menu-scan/shared
// (languages.json needs an import attribute there).
import { fixtureDishes } from "../../../packages/shared/src/fixtures";
import type { Prefs } from "../../../packages/shared/src/types";

const PREFS_STORAGE_KEY = "du-menu-scan:prefs";
const LANGUAGE_STORAGE_KEY = "du-menu-scan:lang";

const ONBOARDED_EN_PREFS: Prefs = {
  lang: "en",
  avoidTags: [],
  avoidAllergens: [],
  spiceTolerance: 4,
  dietType: "none",
  onboarded: true,
};

async function seedOnboardedPrefs(page: Page, overrides: Partial<Prefs> = {}): Promise<void> {
  const prefs: Prefs = {
    ...ONBOARDED_EN_PREFS,
    ...overrides,
  };
  await page.addInitScript(
    ({ prefsKey, langKey, value }) => {
      window.localStorage.setItem(prefsKey, JSON.stringify(value));
      window.localStorage.setItem(langKey, value.lang);
    },
    { prefsKey: PREFS_STORAGE_KEY, langKey: LANGUAGE_STORAGE_KEY, value: prefs },
  );
}

test.describe("DU-Menu Scan student E2E flows", () => {
  test("QR /r/main-hall -> S2 -> S3 -> Back returns to the same cafeteria and date", async ({
    page,
  }) => {
    await seedOnboardedPrefs(page);

    await page.goto("/r/main-hall");
    await expect(page).toHaveURL(/\/r\/main-hall\/today$/);

    await expect(
      page.getByRole("heading", { level: 1, name: "Student Union Cafeteria" }),
    ).toBeVisible();
    const dateElement = page.locator('time[datetime="2026-11-25"]');
    await expect(dateElement).toBeVisible();

    await page.getByTestId("dish-card-dish-doenjang-jjigae").click();
    await expect(page).toHaveURL(/\/dish\/dish-doenjang-jjigae\?date=2026-11-25$/);
    await expect(page.getByRole("heading", { level: 2, name: "된장찌개" })).toBeVisible();

    await page.getByRole("button", { name: "Back to menu" }).click();
    await expect(page).toHaveURL(/\/r\/main-hall\/today$/);
    await expect(
      page.getByRole("heading", { level: 1, name: "Student Union Cafeteria" }),
    ).toBeVisible();
    await expect(page.locator('time[datetime="2026-11-25"]')).toBeVisible();
  });

  test("first visit -> S0 -> S4 (set halal) -> S2 shows Avoid labels and sorts Avoid last", async ({
    page,
  }) => {
    await page.goto("/r/main-hall");
    await expect(page).toHaveURL(/\/welcome\?next=%2Fr%2Fmain-hall%2Ftoday$/);

    await page.getByRole("button", { name: "English", exact: true }).click();
    await page.getByRole("link", { name: "Set my diet" }).click();
    await expect(page).toHaveURL(/\/settings\?next=%2Fr%2Fmain-hall%2Ftoday$/);

    const halalRadio = page.locator('input[name="dietType"][value="halal"]');
    await halalRadio.check();

    const porkCheckbox = page.locator('input[name="avoid-pork"]');
    await expect(porkCheckbox).toBeChecked();
    await expect(porkCheckbox).toBeDisabled();

    await page.getByRole("button", { name: "Save" }).click();
    await expect(page).toHaveURL(/\/r\/main-hall\/today$/);

    // Pork dishes must have Avoid status and show the Avoid badge
    for (const porkDishId of ["dish-jeyuk-bokkeum", "dish-donkkaseu", "dish-japchae"]) {
      const card = page.getByTestId(`dish-card-${porkDishId}`);
      await expect(card).toHaveAttribute("data-status", "avoid");
      await expect(card.getByText("Avoid")).toBeVisible();
    }

    // Within every corner, dishes must be sorted in non-decreasing order of status priority
    // (OK -> Caution -> Not verified -> Avoid), placing Avoid dishes last.
    const statusOrder: Record<string, number> = {
      ok: 0,
      caution: 1,
      unverified: 2,
      avoid: 3,
    };

    for (const cornerId of ["corner-korean", "corner-snack", "corner-side"]) {
      const corner = page.getByTestId(`corner-section-${cornerId}`);
      await expect(corner).toBeVisible();

      const statuses = await corner
        .locator("article[data-status]")
        .evaluateAll((elements) => elements.map((el) => el.getAttribute("data-status") ?? ""));

      expect(statuses.length).toBeGreaterThan(0);
      expect(statuses).toContain("avoid");
      expect(statuses[statuses.length - 1]).toBe("avoid");

      const ranks = statuses.map((s) => statusOrder[s] ?? -1);
      const sortedRanks = [...ranks].sort((a, b) => a - b);
      expect(ranks).toEqual(sortedRanks);
    }
  });

  test("language switch persists across reload", async ({ page }) => {
    await page.goto("/r/main-hall");
    await expect(page).toHaveURL(/\/welcome\?next=%2Fr%2Fmain-hall%2Ftoday$/);

    await page.getByRole("button", { name: "English", exact: true }).click();
    await page.getByRole("button", { name: "Skip for now" }).click();
    await expect(page).toHaveURL(/\/r\/main-hall\/today$/);
    await expect(
      page.getByRole("heading", { level: 1, name: "Student Union Cafeteria" }),
    ).toBeVisible();

    await page.getByRole("button", { name: /Language: English/ }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Tiếng Việt" }).click();
    await expect(dialog).toBeHidden();

    await expect(
      page.getByRole("heading", { level: 1, name: "Căn tin Hội sinh viên" }),
    ).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("lang", "vi");

    await page.reload();

    await expect(
      page.getByRole("heading", { level: 1, name: "Căn tin Hội sinh viên" }),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: /Ngôn ngữ: Tiếng Việt/ })).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("lang", "vi");
  });

  test("invalid code shows the cafeteria list", async ({ page }) => {
    await seedOnboardedPrefs(page);

    await page.goto("/r/unknown-cafeteria");
    await expect(
      page.getByRole("heading", { name: "We couldn't find this cafeteria" }),
    ).toBeVisible();

    for (const cafeteriaName of [
      "Student Union Cafeteria",
      "Dormitory Cafeteria",
      "Engineering Cafeteria",
    ]) {
      await expect(page.getByRole("link", { name: cafeteriaName })).toBeVisible();
    }
  });

  test("S3 safety footer is visible on every fixture dish", async ({ page }) => {
    await seedOnboardedPrefs(page);

    expect(fixtureDishes.length).toBeGreaterThan(0);

    for (const dish of fixtureDishes) {
      await page.goto(`/dish/${encodeURIComponent(dish.id)}?date=2026-11-25`);
      await expect(page.getByRole("heading", { level: 2, name: dish.name.ko })).toBeVisible();

      const footer = page.getByTestId("safety-footer");
      await expect(footer).toBeVisible();
      await expect(footer).toContainText("Please confirm with staff if you have a severe allergy.");

      if (dish.verifiedAt) {
        await expect(footer).toContainText(/Last verified/);
      } else {
        await expect(footer).toContainText("Not verified yet");
      }
    }
  });
});
