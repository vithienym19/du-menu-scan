import { useEffect, useLayoutEffect, useRef } from "react";
import { useLocation, useNavigationType } from "react-router-dom";

const KEY_PREFIX = "du-menu-scan:scroll:key:";
const PATH_PREFIX = "du-menu-scan:scroll:path:";

interface TrackedLocation {
  key: string;
  path: string;
}

interface ScrollLocationState {
  restoreScroll?: boolean;
}

function readScroll(storageKey: string): number | null {
  try {
    const raw = window.sessionStorage.getItem(storageKey);
    if (raw === null) return null;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
  } catch {
    return null;
  }
}

function writeScroll(storageKey: string, y: number): void {
  try {
    window.sessionStorage.setItem(storageKey, String(Math.max(0, Math.round(y))));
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

  const currentLocationRef = useRef<TrackedLocation>({
    key: location.key,
    path: currentPath,
  });
  const isFirstRenderRef = useRef(true);

  useEffect(() => {
    if ("scrollRestoration" in window.history) {
      window.history.scrollRestoration = "manual";
    }

    const handleScroll = () => {
      const current = currentLocationRef.current;
      writeScroll(`${KEY_PREFIX}${current.key}`, window.scrollY);
      writeScroll(`${PATH_PREFIX}${current.path}`, window.scrollY);
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", handleScroll);
    };
  }, []);

  useLayoutEffect(() => {
    if (isFirstRenderRef.current) {
      isFirstRenderRef.current = false;
      currentLocationRef.current = { key: location.key, path: currentPath };
      return;
    }

    const prev = currentLocationRef.current;
    if (prev.key !== location.key || prev.path !== currentPath) {
      writeScroll(`${KEY_PREFIX}${prev.key}`, window.scrollY);
      writeScroll(`${PATH_PREFIX}${prev.path}`, window.scrollY);
    }

    currentLocationRef.current = { key: location.key, path: currentPath };

    const state = location.state as ScrollLocationState | null;
    const isRestore = navigationType === "POP" || Boolean(state?.restoreScroll);

    if (isRestore) {
      const savedY =
        readScroll(`${KEY_PREFIX}${location.key}`) ?? readScroll(`${PATH_PREFIX}${currentPath}`);
      safeScrollTo(savedY ?? 0);
      return;
    }

    safeScrollTo(0);
    focusMainHeading();
  }, [currentPath, location.key, location.state, navigationType]);

  return null;
}
