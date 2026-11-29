import { createApi, DEFAULT_PREFS } from "@du-menu-scan/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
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
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={initialEntries}>
        <AppRoutes />
        <LocationDisplay />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function setWindowScrollY(y: number) {
  Object.defineProperty(window, "scrollY", {
    value: y,
    writable: true,
    configurable: true,
  });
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
    setWindowScrollY(0);
    scrollToSpy = vi.spyOn(window, "scrollTo").mockImplementation((_x, y) => {
      if (typeof y === "number") {
        setWindowScrollY(y);
      }
    });
  });

  afterEach(() => {
    window.history.replaceState(null, "");
    vi.restoreAllMocks();
  });

  it("scrolls to top and moves focus to main heading on PUSH from S2 to S3", async () => {
    const user = userEvent.setup();
    renderWithRouter(["/r/main-hall/today"]);

    const dishLink = await screen.findByRole("link", { name: /Soybean paste stew/i });

    // Simulate user scrolling down on S2
    setWindowScrollY(480);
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

    setWindowScrollY(520);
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

  it("restores S2 scroll position when clicking S3 Back to menu button", async () => {
    const user = userEvent.setup();
    renderWithRouter(["/r/main-hall/today"]);

    const dishLink = await screen.findByRole("link", { name: /Soybean paste stew/i });

    setWindowScrollY(640);
    await user.click(dishLink);

    await waitFor(() => {
      expect(screen.getByTestId("location")).toHaveTextContent("/dish/dish-doenjang-jjigae");
    });

    scrollToSpy.mockClear();

    const backToMenu = await screen.findByRole("button", { name: "Back to menu" });
    await user.click(backToMenu);

    await waitFor(() => {
      expect(screen.getByTestId("location")).toHaveTextContent("/r/main-hall/today");
    });

    expect(scrollToSpy).toHaveBeenCalledWith(0, 640);
    expect(window.scrollY).toBe(640);
  });
});
