import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { changeAppLanguage } from "../lib/i18n";
import { PwaUpdatePrompt } from "./PwaUpdatePrompt";

const mockUpdateServiceWorker = vi.fn<() => Promise<void>>(() => Promise.resolve());
const mockSetNeedRefresh = vi.fn();
let mockNeedRefresh = false;
let capturedOnRegisteredSW:
  ((swUrl: string, registration: ServiceWorkerRegistration | undefined) => void) | undefined;

vi.mock("virtual:pwa-register/react", () => ({
  useRegisterSW: (options?: {
    onRegisteredSW?: (swUrl: string, registration: ServiceWorkerRegistration | undefined) => void;
  }) => {
    capturedOnRegisteredSW = options?.onRegisteredSW;
    return {
      needRefresh: [mockNeedRefresh, mockSetNeedRefresh] as const,
      offlineReady: [false, vi.fn()] as const,
      updateServiceWorker: mockUpdateServiceWorker,
    };
  },
}));

describe("PwaUpdatePrompt (UI-10)", () => {
  beforeEach(async () => {
    mockNeedRefresh = false;
    capturedOnRegisteredSW = undefined;
    mockUpdateServiceWorker.mockClear();
    mockSetNeedRefresh.mockClear();
    await changeAppLanguage("en");
  });

  it("renders nothing when no update is waiting", () => {
    render(<PwaUpdatePrompt />);
    expect(screen.queryByTestId("pwa-update-prompt")).not.toBeInTheDocument();
  });

  it("shows update prompt when a new version is ready and triggers reload on Update", async () => {
    const user = userEvent.setup();
    mockNeedRefresh = true;

    render(<PwaUpdatePrompt />);

    const prompt = screen.getByTestId("pwa-update-prompt");
    expect(prompt).toHaveAttribute("role", "status");
    expect(prompt).not.toHaveClass("fixed");
    expect(prompt).toHaveTextContent("A new version is available.");

    const updateBtn = screen.getByRole("button", { name: "Update" });
    expect(updateBtn).toHaveClass("min-h-11");
    await user.click(updateBtn);
    expect(mockUpdateServiceWorker).toHaveBeenCalledWith(true);

    const closeBtn = screen.getByRole("button", { name: "Close" });
    expect(closeBtn).toHaveClass("min-h-11", "min-w-11");
    await user.click(closeBtn);
    expect(mockSetNeedRefresh).toHaveBeenCalledWith(false);
  });

  it("renders translated copy from i18n keys when language changes", async () => {
    mockNeedRefresh = true;
    await changeAppLanguage("ko");

    render(<PwaUpdatePrompt />);

    const prompt = screen.getByTestId("pwa-update-prompt");
    expect(prompt).toHaveTextContent("새 버전이 있어요.");
    expect(screen.getByRole("button", { name: "업데이트" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "닫기" })).toBeInTheDocument();
  });

  it("checks for service worker updates when the browser regains connectivity", () => {
    const update = vi.fn(() => Promise.resolve());
    render(<PwaUpdatePrompt />);

    capturedOnRegisteredSW?.("/sw.js", { update } as unknown as ServiceWorkerRegistration);

    act(() => {
      window.dispatchEvent(new Event("online"));
    });

    expect(update).toHaveBeenCalledTimes(1);
  });
});
