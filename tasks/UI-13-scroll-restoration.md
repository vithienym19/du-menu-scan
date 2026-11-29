# UI-13 — Scroll position on navigation

| Owner | Size | Model | Priority | Stories | Depends on | Status |
|---|---|---|---|---|---|---|
| Antigravity (Gemini) | S | hydrogen | P0 | 3.4 | UI-06, UI-07 | ✅ 2026-11-30 |

## Goal
Opening a screen starts at its top; going back restores where the student was.

## Read first
- GEMINI.md, product/screen-specification.md S2/S3

## Do
- New navigation (PUSH/REPLACE) scrolls to top: S2 → S3 currently opens S3 scrolled to S2's position, hiding the photo and name (found in the browser on 2026-11-27)
- Back (POP), including S3 "Back to menu", restores the previous scroll position on S2 (React Router `ScrollRestoration` or an equivalent for the router setup in use)
- Move focus to the page heading on new navigation for screen-reader users

## Acceptance criteria
- [ ] S2 scrolled down → open a dish → S3 starts at the top
- [ ] Back from S3 returns to the same place in S2

Branch: `fix/ui-13-scroll-restoration`
