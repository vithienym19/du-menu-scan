import "./index.css";
import "./lib/i18n";

import { notifyManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";

import { AppRoutes } from "./App";
import { PwaUpdatePrompt } from "./components/PwaUpdatePrompt";
import { api } from "./lib/api";

notifyManager.setScheduler(queueMicrotask);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
    },
  },
});

const initialTodayMatch = /^\/r\/([^/]+)\/today\/?$/.exec(window.location.pathname);
if (initialTodayMatch?.[1]) {
  try {
    const initialCode = decodeURIComponent(initialTodayMatch[1]).trim();
    if (initialCode) {
      void queryClient.prefetchQuery({
        queryKey: ["todayMenu", initialCode],
        queryFn: () => api.getTodayMenu(initialCode),
      });
    }
  } catch {
    // Ignore malformed URI component in pathname; router will handle it.
  }
}

const rootElement = document.getElementById("root");
if (!rootElement) {
  throw new Error("Root element #root not found");
}

createRoot(rootElement).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <PwaUpdatePrompt />
        <AppRoutes />
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
);

if (typeof window !== "undefined") {
  const loadFonts = () => {
    void import("pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css");
  };
  if (typeof window.requestIdleCallback === "function") {
    window.requestIdleCallback(loadFonts);
  } else {
    setTimeout(loadFonts, 1);
  }
}
