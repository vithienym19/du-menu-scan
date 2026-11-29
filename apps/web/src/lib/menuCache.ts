import {
  DIET_TAGS,
  SPICE_LEVELS,
  type AllergenView,
  type CafeteriaView,
  type CornerView,
  type DietTag,
  type DishView,
  type IngredientView,
  type LocalizedText,
  type MenuItemView,
  type MenuView,
  type OpeningHours,
  type SpiceLevel,
} from "@du-menu-scan/shared";

const MENU_CACHE_PREFIX = "du-menu-scan:last-menu:";
const MENU_TIMEZONE = "Asia/Seoul";

export function menuCacheKey(code: string): string {
  return `${MENU_CACHE_PREFIX}${code}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isValidIsoDate(value: unknown): value is string {
  if (typeof value !== "string") return false;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(value);
}

function isLocalizedText(value: unknown): value is LocalizedText {
  if (!isRecord(value)) return false;
  if (typeof value.ko !== "string") return false;
  for (const [key, entry] of Object.entries(value)) {
    if (key === "ko") continue;
    if (entry !== undefined && typeof entry !== "string") return false;
  }
  return true;
}

function isOpeningHours(value: unknown): value is OpeningHours {
  if (!isRecord(value)) return false;
  if (value.lunch !== undefined && typeof value.lunch !== "string") return false;
  if (value.dinner !== undefined && typeof value.dinner !== "string") return false;
  return true;
}

function isCafeteriaView(value: unknown): value is CafeteriaView {
  if (!isRecord(value)) return false;
  if (typeof value.id !== "string" || value.id.length === 0) return false;
  if (typeof value.code !== "string" || value.code.length === 0) return false;
  if (!isLocalizedText(value.name)) return false;
  if (!isOpeningHours(value.openingHours)) return false;
  return true;
}

function isAllergenView(value: unknown): value is AllergenView {
  if (!isRecord(value)) return false;
  if (typeof value.code !== "string" || value.code.length === 0) return false;
  if (!isLocalizedText(value.name)) return false;
  return true;
}

function isIngredientView(value: unknown): value is IngredientView {
  if (!isRecord(value)) return false;
  if (!isLocalizedText(value.name)) return false;
  if (typeof value.isMain !== "boolean") return false;
  if (typeof value.isHidden !== "boolean") return false;
  return true;
}

function isDietTag(value: unknown): value is DietTag {
  return typeof value === "string" && (DIET_TAGS as readonly string[]).includes(value);
}

function isSpiceLevel(value: unknown): value is SpiceLevel {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    (SPICE_LEVELS as readonly number[]).includes(value)
  );
}

function isDishView(value: unknown): value is DishView {
  if (!isRecord(value)) return false;
  if (typeof value.id !== "string" || value.id.length === 0) return false;
  if (!isLocalizedText(value.name)) return false;
  if (value.description !== undefined && !isLocalizedText(value.description)) return false;
  if (value.photoUrl !== null && typeof value.photoUrl !== "string") return false;
  if (!isSpiceLevel(value.spiceLevel)) return false;
  if (!Array.isArray(value.ingredients) || !value.ingredients.every(isIngredientView)) {
    return false;
  }
  if (!Array.isArray(value.allergens) || !value.allergens.every(isAllergenView)) {
    return false;
  }
  if (!Array.isArray(value.dietTags) || !value.dietTags.every(isDietTag)) return false;
  if (typeof value.allergensConfirmed !== "boolean") return false;
  if (value.verifiedAt !== null && typeof value.verifiedAt !== "string") return false;
  return true;
}

function isMenuItemView(value: unknown): value is MenuItemView {
  if (!isRecord(value)) return false;
  if (!isDishView(value.dish)) return false;
  if (value.price !== null && (typeof value.price !== "number" || !Number.isFinite(value.price))) {
    return false;
  }
  return true;
}

function isCornerView(value: unknown): value is CornerView {
  if (!isRecord(value)) return false;
  if (typeof value.id !== "string" || value.id.length === 0) return false;
  if (!isLocalizedText(value.name)) return false;
  if (!Array.isArray(value.items) || !value.items.every(isMenuItemView)) return false;
  return true;
}

export function isMenuView(value: unknown): value is MenuView {
  if (!isRecord(value)) return false;
  if (!isValidIsoDate(value.date)) return false;
  if (value.meal !== "lunch" && value.meal !== "dinner") return false;
  if (value.status !== "published" && value.status !== "empty" && value.status !== "closed") {
    return false;
  }
  if (!isCafeteriaView(value.cafeteria)) return false;
  if (!Array.isArray(value.corners) || !value.corners.every(isCornerView)) return false;
  return true;
}

/** Today's calendar date (YYYY-MM-DD) in MENU_TIMEZONE (Asia/Seoul, D-024). */
export function getTodayIsoDate(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: MENU_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const year = parts.find((part) => part.type === "year")?.value ?? "";
  const month = parts.find((part) => part.type === "month")?.value ?? "";
  const day = parts.find((part) => part.type === "day")?.value ?? "";
  return `${year}-${month}-${day}`;
}

/** True when the cached menu's date is not today (in Asia/Seoul). */
export function isCachedMenuFromOtherDate(
  menu: Pick<MenuView, "date">,
  todayIso: string = getTodayIsoDate(),
): boolean {
  return menu.date !== todayIso;
}

export function readCachedMenu(code: string): MenuView | null {
  if (typeof window === "undefined" || !code) return null;
  try {
    const raw = window.localStorage.getItem(menuCacheKey(code));
    if (raw === null) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!isMenuView(parsed)) return null;
    if (parsed.cafeteria.code !== code) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function writeCachedMenu(code: string, menu: MenuView): void {
  if (typeof window === "undefined" || !code) return;
  if (!isMenuView(menu) || menu.cafeteria.code !== code) return;
  try {
    window.localStorage.setItem(menuCacheKey(code), JSON.stringify(menu));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export function clearCachedMenu(code: string): void {
  if (typeof window === "undefined" || !code) return;
  try {
    window.localStorage.removeItem(menuCacheKey(code));
  } catch {
    // Ignore storage errors
  }
}

export interface CachedDishMatch {
  dish: DishView;
  menuDate: string;
  cafeteriaCode: string;
}

/**
 * Looks up a dish from cached menus stored via writeCachedMenu().
 * Builds on the existing per-cafeteria menu cache (D-025) without creating a second cache.
 */
export function findCachedDish(
  dishId: string,
  preferredDate?: string | null,
): CachedDishMatch | null {
  if (typeof window === "undefined" || !dishId) return null;

  let bestMatch: CachedDishMatch | null = null;
  try {
    const storage = window.localStorage;
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (!key || !key.startsWith(MENU_CACHE_PREFIX)) continue;
      const code = key.slice(MENU_CACHE_PREFIX.length);
      const menu = readCachedMenu(code);
      if (!menu) continue;

      for (const corner of menu.corners) {
        for (const item of corner.items) {
          if (item.dish.id !== dishId) continue;

          const candidate: CachedDishMatch = {
            dish: item.dish,
            menuDate: menu.date,
            cafeteriaCode: menu.cafeteria.code,
          };

          if (preferredDate && menu.date === preferredDate) {
            return candidate;
          }
          if (!bestMatch || candidate.menuDate > bestMatch.menuDate) {
            bestMatch = candidate;
          }
        }
      }
    }
  } catch {
    return null;
  }

  return bestMatch;
}
