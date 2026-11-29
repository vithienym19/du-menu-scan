import { useEffect, useLayoutEffect, useRef } from "react";
import { useLocation, useNavigationType } from "react-router-dom";

const STORAGE_KEY = "du-menu-scan:scroll";
const KEY_PREFIX = "key:";
const PATH_PREFIX = "path:";
const MAX_ENTRIES = 30;
const RESTORE_TIMEOUT_MS = 1000;

interface TrackedLocation {
  key: string;
  path: string;
}

interface ScrollLocationState {
  restoreScroll?: boolean;
}

type ScrollEntry = [string, number];

function readEntries(): ScrollEntry[] {
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is ScrollEntry =>
        Array.isArray(item) &&
        item.length === 2 &&
        typeof item[0] === "string" &&
        typeof item[1] === "number" &&
        Number.isFinite(item[1]) &&
        item[1] >= 0,
    );
  } catch {
    return [];
  }
}

function readScroll(entryKey: string): number | null {
  const entries = readEntries();
  for (let i = entries.length - 1; i >= 0; i -= 1) {
    const entry = entries[i];
    if (entry && entry[0] === entryKey) {
      return entry[1];
    }
  }
  return null;
}

function writeLocationScroll(loc: TrackedLocation, y: number): void {
  const roundedY = Math.max(0, Math.round(y));
  const keyEntry = `${KEY_PREFIX}${loc.key}`;
  const pathEntry = `${PATH_PREFIX}${loc.path}`;
  try {
    const entries = readEntries().filter(([k]) => k !== keyEntry && k !== pathEntry);
    entries.push([keyEntry, roundedY], [pathEntry, roundedY]);
    const bounded =
      entries.length > MAX_ENTRIES ? entries.slice(entries.length - MAX_ENTRIES) : entries;
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(bounded));
  } catch {
    // Ignore storage errors (e.g. quota exceeded or restricted browsing mode)
  }
}

function safeScrollTo(y: number): void {
  try {
    window.scrollTo(0, y);
  } catch {
    // Ignore in environments without scrollTo support
  }
}

function getMaxScrollY(): number | null {
  const doc = document.documentElement;
  if (!doc) return null;
  // Environments without a layout engine (e.g. jsdom with unmocked dimensions) report 0.
  if (doc.scrollHeight === 0 && doc.clientHeight === 0) return null;
  const viewportHeight = window.innerHeight || doc.clientHeight;
  return Math.max(0, doc.scrollHeight - viewportHeight);
}

function canScrollTo(y: number): boolean {
  if (y <= 0) return true;
  const maxScrollY = getMaxScrollY();
  return maxScrollY === null || maxScrollY >= y;
}

function getEffectiveTargetY(y: number): number {
  const rounded = Math.max(0, Math.round(y));
  const maxScrollY = getMaxScrollY();
  return maxScrollY === null ? rounded : Math.min(rounded, maxScrollY);
}

function focusMainHeading(): void {
  const heading = document.querySelector("header h1, main h1, h1");
  if (heading instanceof HTMLElement) {
    if (!heading.hasAttribute("tabindex")) {
      heading.setAttribute("tabindex", "-1");
    }
    heading.focus({ preventScroll: true });
  }
}

/**
 * Manages scroll position and heading focus across route transitions.
 * - PUSH / REPLACE: scrolls to top and moves focus to the main heading (h1) without scrolling.
 * - POP (or navigation with `state.restoreScroll`): restores the saved scroll position.
 */
export function ScrollManager() {
  const location = useLocation();
  const navigationType = useNavigationType();
  const currentPath = `${location.pathname}${location.search}`;

  const activeLocationRef = useRef<TrackedLocation>({
    key: location.key,
    path: currentPath,
  });
  const isFirstRenderRef = useRef(true);
  const isTransitioningRef = useRef(false);
  const programmaticTargetYRef = useRef<number | null>(null);

  useEffect(() => {
    if ("scrollRestoration" in window.history) {
      window.history.scrollRestoration = "manual";
    }

    const handleScroll = () => {
      if (isTransitioningRef.current) {
        return;
      }

      const currentY = Math.max(0, Math.round(window.scrollY));
      if (programmaticTargetYRef.current !== null) {
        const expectedY = programmaticTargetYRef.current;
        programmaticTargetYRef.current = null;
        if (currentY === expectedY) {
          return;
        }
      }

      writeLocationScroll(activeLocationRef.current, currentY);
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", handleScroll);
    };
  }, []);

  useLayoutEffect(() => {
    if (isFirstRenderRef.current) {
      isFirstRenderRef.current = false;
      activeLocationRef.current = { key: location.key, path: currentPath };
      return;
    }

    const nextLocation: TrackedLocation = { key: location.key, path: currentPath };
    const state = location.state as ScrollLocationState | null;
    const isRestore = navigationType === "POP" || Boolean(state?.restoreScroll);

    if (!isRestore) {
      isTransitioningRef.current = true;
      programmaticTargetYRef.current = 0;
      safeScrollTo(0);
      activeLocationRef.current = nextLocation;
      isTransitioningRef.current = false;
      focusMainHeading();
      return;
    }

    const savedY =
      readScroll(`${KEY_PREFIX}${location.key}`) ?? readScroll(`${PATH_PREFIX}${currentPath}`);
    const targetY = savedY ?? 0;

    let cancelled = false;
    let rafId: number | null = null;
    const startTime = performance.now();

    const applyRestore = () => {
      if (cancelled) return;
      isTransitioningRef.current = true;
      programmaticTargetYRef.current = getEffectiveTargetY(targetY);
      safeScrollTo(targetY);
      activeLocationRef.current = nextLocation;
      isTransitioningRef.current = false;
    };

    if (canScrollTo(targetY)) {
      applyRestore();
      return;
    }

    isTransitioningRef.current = true;

    const retryRestore = () => {
      if (cancelled) return;
      if (canScrollTo(targetY) || performance.now() - startTime >= RESTORE_TIMEOUT_MS) {
        applyRestore();
        return;
      }
      rafId = window.requestAnimationFrame(retryRestore);
    };

    rafId = window.requestAnimationFrame(retryRestore);

    return () => {
      cancelled = true;
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
      isTransitioningRef.current = false;
    };
  }, [currentPath, location.key, location.state, navigationType]);

  return null;
}
