import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

import en from "./src/i18n/en.json" with { type: "json" };

const __dirname = dirname(fileURLToPath(import.meta.url));
const themeCss = readFileSync(
  resolve(__dirname, "../../packages/shared/src/design/theme.css"),
  "utf8",
);

function readThemeToken(name: string): string {
  const match = themeCss.match(new RegExp(`${name}:\\s*(#[0-9a-fA-F]{6})\\s*;`));
  if (!match?.[1]) {
    throw new Error(`Design token ${name} not found in packages/shared/src/design/theme.css`);
  }
  return match[1];
}

const brandColor = readThemeToken("--color-brand");
const canvasColor = readThemeToken("--color-canvas");

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: "prompt",
      injectRegister: null,
      includeAssets: [
        "favicon.svg",
        "apple-touch-icon.png",
        "pwa-192x192.png",
        "pwa-512x512.png",
        "pwa-maskable-512x512.png",
      ],
      manifest: {
        name: en.common.appName,
        short_name: en.common.appName,
        description: en.welcome.subtitle,
        start_url: "/",
        scope: "/",
        display: "standalone",
        orientation: "portrait",
        theme_color: brandColor,
        background_color: canvasColor,
        icons: [
          {
            src: "pwa-192x192.png",
            sizes: "192x192",
            type: "image/png",
            purpose: "any",
          },
          {
            src: "pwa-512x512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "any",
          },
          {
            src: "pwa-maskable-512x512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },
      workbox: {
        cleanupOutdatedCaches: true,
        globPatterns: ["**/*.{js,css,html,ico}"],
        navigateFallback: "/index.html",
        navigateFallbackDenylist: [/^\/du\//, /^\/items\//, /^\/assets\//],
        runtimeCaching: [
          {
            // Network-first for API/menu requests; never serve a cached menu as current while online.
            urlPattern: ({ url, request }) =>
              request.method === "GET" &&
              (/^\/du\//.test(url.pathname) ||
                /^\/items\/(cafeteria|daily_menu|dish)/.test(url.pathname)),
            handler: "NetworkFirst",
            options: {
              cacheName: "du-menu-api-v1",
              expiration: {
                maxEntries: 50,
                maxAgeSeconds: 60 * 60 * 24,
              },
              cacheableResponse: {
                statuses: [200],
              },
              plugins: [
                {
                  cachedResponseWillBeUsed: async ({ cachedResponse }) =>
                    self.navigator.onLine ? null : (cachedResponse ?? null),
                },
              ],
            },
          },
          {
            // Cache-first for static assets (Pretendard font subsets, styles, scripts).
            urlPattern: ({ request }) =>
              request.destination === "font" ||
              request.destination === "style" ||
              request.destination === "script",
            handler: "CacheFirst",
            options: {
              cacheName: "du-menu-static-v1",
              expiration: {
                maxEntries: 100,
                maxAgeSeconds: 60 * 60 * 24 * 365,
              },
              cacheableResponse: {
                statuses: [200],
              },
            },
          },
          {
            // Cache-first for dish photos so previously viewed dishes keep photos offline.
            urlPattern: ({ request }) => request.destination === "image",
            handler: "CacheFirst",
            options: {
              cacheName: "du-menu-images-v1",
              expiration: {
                maxEntries: 100,
                maxAgeSeconds: 60 * 60 * 24 * 7,
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
        ],
      },
    }),
  ],
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
    exclude: ["e2e/**", "**/node_modules/**", "**/dist/**"],
  },
});
