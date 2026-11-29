import { createApi, DEFAULT_PREFS } from "@du-menu-scan/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AppRoutes } from "../App";
import { api } from "../lib/api";
import { changeAppLanguage } from "../lib/i18n";
import { writePrefs } from "../lib/prefs";

function LocationDisplay() {
  const location = useLocation();
  return <output data-testid="location">{`${location.pathname}${location.search}`}</output>;
}

function renderWithRouter(initialEntries: string[]) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return {
    queryClient,
    ...render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={initialEntries}>
          <AppRoutes />
          <LocationDisplay />
        </MemoryRouter>
      </QueryClientProvider>,
    ),
  };
}

function setWindowScrollY(y: number) {
  Object.defineProperty(window, "scrollY", {
    value: y,
    writable: true,
    configurable: true,
  });
}

function setViewportAndScrollHeight(viewportHeight: number, scrollHeight: number) {
  Object.defineProperty(window, "innerHeight", {
    value: viewportHeight,
    writable: true,
    configurable: true,
  });
  Object.defineProperty(document.documentElement, "clientHeight", {
    value: viewportHeight,
    writable: true,
    configurable: true,
  });
  Object.defineProperty(document.documentElement, "scrollHeight", {
    value: scrollHeight,
    writable: true,
    configurable: true,
  });
}

function dispatchRealScroll(y: number) {
  setWindowScrollY(y);
  window.dispatchEvent(new Event("scroll"));
}

describe("UI-13 ScrollManager", () => {
  const mockApi = createApi({ baseUrl: "", useMock: true });
  let scrollToSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(async () => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    writePrefs({ ...DEFAULT_PREFS, onboarded: true });
    await changeAppLanguage("en");
    vi.spyOn(api, "getTodayMenu").mockImplementation((code) => mockApi.getTodayMenu(code));
    vi.spyOn(api, "getDish").mockImplementation((id) => mockApi.getDish(id));
    vi.spyOn(api, "listCafeterias").mockImplementation(() => mockApi.listCafeterias());
    setViewportAndScrollHeight(0, 0);
    setWindowScrollY(0);
    scrollToSpy = vi.spyOn(window, "scrollTo").mockImplementation((_x, y) => {
      if (typeof y !== "number") return;
      const doc = document.documentElement;
      const hasLayout = doc.scrollHeight > 0 || doc.clientHeight > 0;
      const maxScrollY = hasLayout
        ? Math.max(0, doc.scrollHeight - (window.innerHeight || doc.clientHeight))
        : y;
      const nextY = Math.max(0, Math.min(y, maxScrollY));
      const changed = nextY !== window.scrollY;
      setWindowScrollY(nextY);
      if (changed) {
        queueMicrotask(() => {
          window.dispatchEvent(new Event("scroll"));
        });
      }
    });
  });

  afterEach(() => {
    window.history.replaceState(null, "");
    setViewportAndScrollHeight(0, 0);
    vi.restoreAllMocks();
  });

  it("scrolls to top and moves focus to main heading on PUSH from S2 to S3", async () => {
    const user = userEvent.setup();
    renderWithRouter(["/r/main-hall/today"]);

    const dishLink = await screen.findByRole("link", { name: /Soybean paste stew/i });

    dispatchRealScroll(480);
    scrollToSpy.mockClear();

    await user.click(dishLink);

    await waitFor(() => {
      expect(screen.getByTestId("location")).toHaveTextContent("/dish/dish-doenjang-jjigae");
    });

    expect(scrollToSpy).toHaveBeenCalledWith(0, 0);
    expect(window.scrollY).toBe(0);

    const heading = screen.getByRole("heading", { level: 1 });
    expect(heading).toHaveFocus();
  });

  it("restores S2 scroll position on POP navigation (header Back button)", async () => {
    const user = userEvent.setup();
    renderWithRouter(["/r/main-hall/today"]);

    const dishLink = await screen.findByRole("link", { name: /Soybean paste stew/i });

    dispatchRealScroll(520);
    await user.click(dishLink);

    await waitFor(() => {
      expect(screen.getByTestId("location")).toHaveTextContent("/dish/dish-doenjang-jjigae");
    });

    // Header Back button checks window.history.state?.idx before calling navigate(-1)
    window.history.replaceState({ idx: 1 }, "");
    scrollToSpy.mockClear();

    const headerBack = screen.getByRole("button", { name: "Back" });
    await user.click(headerBack);

    await waitFor(() => {
      expect(screen.getByTestId("location")).toHaveTextContent("/r/main-hall/today");
    });

    expect(scrollToSpy).toHaveBeenCalledWith(0, 520);
    expect(window.scrollY).toBe(520);
  });

  it("restores S2 (y=700) -> S3 -> Back to menu even with async S2 render and transition scroll events", async () => {
    const user = userEvent.setup();
    setViewportAndScrollHeight(700, 1600);

    const { queryClient } = renderWithRouter(["/r/main-hall/today"]);
    const dishLink = await screen.findByRole("link", { name: /Soybean paste stew/i });

    // User scrolls S2 to 700
    dispatchRealScroll(700);

    // Navigate S2 -> S3; simulate browser clamping scrollY to 0 when S3 (shorter) mounts
    setViewportAndScrollHeight(700, 700);
    await user.click(dishLink);

    await waitFor(() => {
      expect(screen.getByTestId("location")).toHaveTextContent("/dish/dish-doenjang-jjigae");
    });

    // Wait for any microtask scroll event from scrollTo(0, 0)
    await act(async () => {
      await Promise.resolve();
    });
    expect(window.scrollY).toBe(0);

    // Force S2 to re-fetch async when returning so skeleton (short height) renders first
    queryClient.removeQueries({ queryKey: ["todayMenu"] });
    let resolveMenu!: (value: Awaited<ReturnType<typeof mockApi.getTodayMenu>>) => void;
    vi.spyOn(api, "getTodayMenu").mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveMenu = resolve;
        }),
    );

    scrollToSpy.mockClear();
    const backToMenu = await screen.findByRole("button", { name: "Back to menu" });
    await user.click(backToMenu);

    await waitFor(() => {
      expect(screen.getByTestId("location")).toHaveTextContent("/r/main-hall/today");
    });

    // While S2 is still loading (scrollHeight=700, maxScrollY=0), it must not clamp-restore to 0
    expect(window.scrollY).toBe(0);

    // Resolve S2 menu and expand document height to allow y=700
    const menuData = await mockApi.getTodayMenu("main-hall");
    await act(async () => {
      setViewportAndScrollHeight(700, 1600);
      resolveMenu(menuData);
    });

    await waitFor(() => {
      expect(window.scrollY).toBe(700);
    });
    expect(scrollToSpy).toHaveBeenCalledWith(0, 700);

    // Verify S3 never got polluted with S2's scroll position and S2 wasn't overwritten with 0
    const raw = window.sessionStorage.getItem("du-menu-scan:scroll");
    const entries = JSON.parse(raw ?? "[]") as Array<[string, number]>;
    const dishEntries = entries.filter(([k]) => k.includes("/dish/dish-doenjang-jjigae"));
    expect(dishEntries.every(([, y]) => y === 0)).toBe(true);
    const menuPathEntry = entries.find(([k]) => k === "path:/r/main-hall/today");
    expect(menuPathEntry?.[1]).toBe(700);
  });

  it("bounds sessionStorage scroll entries to the last 30 entries", async () => {
    const user = userEvent.setup();
    renderWithRouter(["/r/main-hall/today"]);
    await screen.findByRole("link", { name: /Soybean paste stew/i });

    // Navigate back and forth across > 20 steps to generate > 30 key/path entries
    for (let i = 0; i < 20; i += 1) {
      dispatchRealScroll(100 + i);
      const dishLink = await screen.findByRole("link", { name: /Soybean paste stew/i });
      await user.click(dishLink);
      await waitFor(() => {
        expect(screen.getByTestId("location")).toHaveTextContent("/dish/dish-doenjang-jjigae");
      });

      dispatchRealScroll(200 + i);
      const backToMenu = await screen.findByRole("button", { name: "Back to menu" });
      await user.click(backToMenu);
      await waitFor(() => {
        expect(screen.getByTestId("location")).toHaveTextContent("/r/main-hall/today");
      });
    }

    const raw = window.sessionStorage.getItem("du-menu-scan:scroll");
    const entries = JSON.parse(raw ?? "[]") as Array<[string, number]>;
    expect(entries.length).toBeLessThanOrEqual(30);
    expect(entries.length).toBeGreaterThan(0);
  });

  it("navigates to state.from with restoreScroll even when idx > 0 and previous history entry is not S2", async () => {
    const user = userEvent.setup();
    renderWithRouter(["/r/main-hall/today"]);

    const dishLink = await screen.findByRole("link", { name: /Soybean paste stew/i });
    dispatchRealScroll(700);
    await user.click(dishLink);

    await waitFor(() => {
      expect(screen.getByTestId("location")).toHaveTextContent("/dish/dish-doenjang-jjigae");
    });

    // Simulate S2 -> S3 -> /settings -> Back (to S3) where idx > 0 and history[-1] is /settings
    window.history.replaceState({ idx: 2 }, "");
    scrollToSpy.mockClear();

    const backToMenu = await screen.findByRole("button", { name: "Back to menu" });
    await user.click(backToMenu);

    await waitFor(() => {
      expect(screen.getByTestId("location")).toHaveTextContent("/r/main-hall/today");
    });

    expect(scrollToSpy).toHaveBeenCalledWith(0, 700);
    expect(window.scrollY).toBe(700);
  });

  it("never writes clamped scroll values back to storage while restoring or after retry timeout", async () => {
    const user = userEvent.setup();
    setViewportAndScrollHeight(700, 1600);

    const { queryClient } = renderWithRouter(["/r/main-hall/today"]);
    const dishLink = await screen.findByRole("link", { name: /Soybean paste stew/i });

    dispatchRealScroll(700);
    setViewportAndScrollHeight(700, 700);
    await user.click(dishLink);

    await waitFor(() => {
      expect(screen.getByTestId("location")).toHaveTextContent("/dish/dish-doenjang-jjigae");
    });

    // Return to S2 while S2 stays short (maxScrollY = 400 < 700) until timeout
    queryClient.removeQueries({ queryKey: ["todayMenu"] });
    vi.spyOn(api, "getTodayMenu").mockImplementation(() => new Promise(() => {}));

    // Advance performance.now past RESTORE_TIMEOUT_MS on subsequent rAF ticks
    let now = 1000;
    vi.spyOn(performance, "now").mockImplementation(() => {
      now += 600;
      return now;
    });

    setViewportAndScrollHeight(700, 1100); // maxScrollY = 400 < 700
    const backToMenu = await screen.findByRole("button", { name: "Back to menu" });
    await user.click(backToMenu);

    await waitFor(() => {
      expect(screen.getByTestId("location")).toHaveTextContent("/r/main-hall/today");
    });

    // Simulate a clamped scroll event during restore
    dispatchRealScroll(200);

    // Wait for the timeout-triggered clamped scrollTo(700) -> window.scrollY = 400 + microtask scroll
    await waitFor(() => {
      expect(window.scrollY).toBe(400);
    });
    await act(async () => {
      await Promise.resolve();
    });

    const raw = window.sessionStorage.getItem("du-menu-scan:scroll");
    const entries = JSON.parse(raw ?? "[]") as Array<[string, number]>;
    const menuPathEntry = entries.find(([k]) => k === "path:/r/main-hall/today");
    expect(menuPathEntry?.[1]).toBe(700);
  });
});
