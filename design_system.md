# Design System: indiegeeker (Direction A — Editorial Tactile Studio)

## Architecture & Visual Language
- **Framework:** Astro 7.4.14 (SSR via `@astrojs/node`), React 19 Islands, Tailwind CSS v4 (`@tailwindcss/vite`), GSAP 3 (`ScrollTrigger`), Lenis smooth scroll, Three.js (lazy-loaded WebGL monument).
- **Rhythm:** High-contrast alternating light paper (`.band-light`) and deep ink dark (`.band-dark`) chapters (`editorial` mode by default; also supports `light` and `dark` full-site modes).
- **Surface Textures:** Configurable from `/admin/settings` — `dotted` (default 22px architectural dot-grid), `grain` (fine paper noise), or `clean`.
- **Brand Syntax Motif:** Geometric `/` slash prefix and trailing accent `.` period used across navigation active states, eyebrows, section headings, card hover reveals, and the 3D hero wireframe monument.

## Configurable Theme Presets (`/admin/settings`)
All tokens resolve server-side from SQLite (`site_settings`) via `resolveThemeTokens()` in `src/lib/content/settings.ts` with automatic WCAG contrast adjustment (`>= 4.6:1`) when custom hex accents are used.

| Preset ID | Label | Paper Ground | Dark Ground | Accent (Dark) | Accent (Light Text) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `signal-orange` (Default) | 国际信号橙 · 暖纸编辑 | `#F4F3EF` | `#0A0B0F` | `#FF4D1A` | `#C9350A` |
| `electric-mint` | 电光薄荷 · 瑞士深海 | `#F8F9FA` | `#080C21` | `#00E5B0` | `#007458` |
| `cobalt-studio` | 钴蓝墨水 · 冷静纸感 | `#F5F6F8` | `#0B0E17` | `#3B82F6` | `#1D4ED8` |
| `amber-atelier` | 琥珀黄铜 · 暖砂工坊 | `#F3EFE6` | `#12110E` | `#F59E0B` | `#A15C04` |
| `vermilion-press` | 朱砂绯红 · 画册骨白 | `#F6F4F2` | `#0D0B0E` | `#FB3B5C` | `#B81434` |
| `monochrome-gallery` | 纯粹黑白 · 美术馆 | `#FFFFFF` | `#0A0A0A` | `#FFFFFF` | `#111111` |

## Typography
- **Display:** `Inter Tight` + `Noto Sans SC` (tight tracking `-0.04em` EN / `-0.025em` ZH)
- **Body:** `Inter` + `Noto Sans SC`
- **Monospace Labels:** `JetBrains Mono`

## Signature Interactions
1. **Cursor-tracking Radial Fill & Text-Roll Buttons** (`.studio-btn` + `.text-roll`)
2. **Sibling Focus-Blur Grids** (`.focus-grid` + `.focus-card`)
3. **Collapsing Capsule Header & Numbered Fullscreen Menu** (`(00)–(06)`)
4. **Inverted-Radius Sticky Bottom Dock** (`.notched-dock`) on case studies & articles
5. **Interactive Process Orbital Dial** (`ProcessDial.tsx`, steps `01–05`)
6. **Sticky 2-Column Single-Open FAQ** (`FaqAccordion.tsx`)
7. **Contextual Desktop Cursor Pill** (`[data-cursor]`)
8. **Optional Web Audio Micro-Tones** (OFF by default, toggleable in header & footer)
9. **Full Reduced-Motion Support** (`prefers-reduced-motion` + explicit `MOTION: ON / REDUCED` toggle)

## Bilingual SEO Routing
- Canonical trees: `/zh/...` (`zh-CN`) and `/en/...` (`en`) with reciprocal `hreflang="zh-CN"`, `hreflang="en"`, `hreflang="x-default"` and `xhtml:link` sitemap entries.
- Unprefixed/legacy URLs (`/`, `/project`, `/detail/[slug]`, `/blog`, `/about`, etc.) return `302` with `Vary` headers based on: `site_locale` cookie > proxy geo country header (`CN`/`HK`/`MO`/`TW` -> `zh-CN`, else `en`) > `Accept-Language` fallback.
