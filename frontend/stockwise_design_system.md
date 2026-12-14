---
name: "StockWise Retail Operations"
description: "A crisp, calm, high-legibility light-mode SaaS design system for Indonesian UMKM inventory and point-of-sale operations."
---

## Overview

StockWise is designed for busy small-business owners and store staff who need clarity under pressure—whether checking daily revenue at a glance or ringing up items at the counter. The visual language is **Corporate / Modern** with a calm, utilitarian SaaS aesthetic: generous breathing room, crisp tabular numerals for Indonesian Rupiah (`Rp`), and unmistakable semantic status indicators so low-stock warnings and cancelled transactions are spotted immediately without visual noise.

The primary workspace uses a **light-mode** palette anchored by a trustworthy deep teal (`#00666B`) on cool, airy slate-tinted surfaces (`#F2FBFF` canvas, `#FFFFFF` elevated cards), ensuring comfortable all-day legibility on both store laptops and mobile devices.

## Colors

The color system pairs a grounded deep teal primary with neutral slate-teal surfaces and strictly semantic status colors (`success`, `warning`, `error`). Status hues are reserved exclusively for stock levels, transaction states, and validation feedback—never for decoration—and are always paired with text labels or icons.

- **Primary:** Deep teal for primary actions, active navigation states, and key interactive controls.
- **Secondary & Tertiary:** Muted olive and slate-blue accents for secondary badges, chart series, and subtle categorization.
- **Semantic Status:** Emerald green (`success`) for completed sales and healthy stock; amber (`warning`) for low-stock alerts (`stock_qty <= min_stock`); crimson (`error`) for critical stockouts, errors, and cancelled transactions.

```yaml
colors:
  light:
    primary: "#00666B"
    on-primary: "#FFFFFF"
    primary-container: "#008287"
    on-primary-container: "#F3FFFF"
    secondary: "#5E6139"
    on-secondary: "#FFFFFF"
    secondary-container: "#E0E3B1"
    on-secondary-container: "#62653D"
    tertiary: "#495E76"
    on-tertiary: "#FFFFFF"
    tertiary-container: "#627690"
    on-tertiary-container: "#FDFCFF"
    error: "#BA1A1A"
    on-error: "#FFFFFF"
    error-container: "#FFDAD5"
    on-error-container: "#930009"
    background: "#F2FBFF"
    on-background: "#101D23"
    surface: "#F2FBFF"
    surface-dim: "#CEDCE3"
    surface-bright: "#F2FBFF"
    surface-container-lowest: "#FFFFFF"
    surface-container-low: "#E7F6FD"
    surface-container: "#E1F0F7"
    surface-container-high: "#DCEBF2"
    surface-container-highest: "#D6E5EC"
    on-surface: "#101D23"
    surface-variant: "#D8E5E5"
    on-surface-variant: "#3D4949"
    outline: "#6D797A"
    outline-variant: "#BCC9C9"
    inverse-surface: "#253238"
    inverse-on-surface: "#E4F3FA"
    inverse-primary: "#6DD6DC"
    shadow: "#000000"
    scrim: "#000000"
    success: "#006D30"
    on-success: "#FFFFFF"
    success-container: "#95F8A7"
    on-success-container: "#00210A"
    warning: "#904D00"
    on-warning: "#FFFFFF"
    warning-container: "#FFDCC3"
    on-warning-container: "#2F1500"
  dark:
    primary: "#6DD6DC"
    on-primary: "#003739"
    primary-container: "#2A9FA5"
    on-primary-container: "#001F20"
    secondary: "#C7CA9A"
    on-secondary: "#303310"
    secondary-container: "#484C26"
    on-secondary-container: "#B9BC8C"
    tertiary: "#B3C8E5"
    on-tertiary: "#1D3249"
    tertiary-container: "#7E92AD"
    on-tertiary-container: "#041B31"
    error: "#FFB4AB"
    on-error: "#690004"
    error-container: "#930009"
    on-error-container: "#FFDAD5"
    background: "#07151A"
    on-background: "#D6E5EC"
    surface: "#07151A"
    surface-dim: "#07151A"
    surface-bright: "#2E3B41"
    surface-container-lowest: "#031015"
    surface-container-low: "#101D23"
    surface-container: "#142127"
    surface-container-high: "#1E2C31"
    surface-container-highest: "#29373C"
    on-surface: "#D6E5EC"
    surface-variant: "#3D4949"
    on-surface-variant: "#BCC9C9"
    outline: "#879394"
    outline-variant: "#3D4949"
    inverse-surface: "#D6E5EC"
    inverse-on-surface: "#253238"
    inverse-primary: "#00696E"
    shadow: "#000000"
    scrim: "#000000"
    success: "#79DB8D"
    on-success: "#003916"
    success-container: "#005323"
    on-success-container: "#95F8A7"
    warning: "#FFB77D"
    on-warning: "#4D2600"
    warning-container: "#6E3900"
    on-warning-container: "#FFDCC3"
```

## Typography

Typography pairs **Hanken Grotesk** for crisp, structured headings and KPI figures with **Manrope** for clean body copy, table cells, and form labels. **Source Code Pro** is used for SKUs, invoice numbers (`INV-...`), and tabular identifiers. All financial figures, quantities, and timestamps must use `tabular-nums` so columns align vertically.

```yaml
typography:
  display-md:
    fontFamily: "Hanken Grotesk"
    fontSize: 36px
    fontWeight: 700
    lineHeight: 44px
    letterSpacing: -0.5px
  display-md-mobile:
    fontFamily: "Hanken Grotesk"
    fontSize: 28px
    fontWeight: 700
    lineHeight: 36px
    letterSpacing: -0.25px
  headline-lg:
    fontFamily: "Hanken Grotesk"
    fontSize: 28px
    fontWeight: 700
    lineHeight: 36px
    letterSpacing: -0.25px
  headline-md:
    fontFamily: "Hanken Grotesk"
    fontSize: 22px
    fontWeight: 600
    lineHeight: 28px
    letterSpacing: -0.15px
  headline-sm:
    fontFamily: "Hanken Grotesk"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: 0px
  title-md:
    fontFamily: "Manrope"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: 0px
  body-lg:
    fontFamily: "Manrope"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 24px
    letterSpacing: 0px
  body-md:
    fontFamily: "Manrope"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Manrope"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 16px
    letterSpacing: 0.1px
  label-lg:
    fontFamily: "Manrope"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0.1px
  label-md:
    fontFamily: "Manrope"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0.2px
  label-sm:
    fontFamily: "Manrope"
    fontSize: 11px
    fontWeight: 600
    lineHeight: 14px
    letterSpacing: 0.3px
  mono-md:
    fontFamily: "Source Code Pro"
    fontSize: 13px
    fontWeight: 500
    lineHeight: 18px
    letterSpacing: 0px
```

## Layout & Spacing

The application shell uses a **persistent left sidebar** (`240px`–`256px` wide) on desktop (`lg:`) paired with a fluid main content area (`surface` `#F2FBFF`) padded consistently (`24px` on desktop, `16px` on mobile). On mobile and tablet viewports, the sidebar collapses behind a clean top header menu toggle so staff can operate the POS or check stock on a phone without horizontal scrolling.

Spacing follows a strict **4px/8px grid**. Cards and data tables sit inside a 12-column CSS Grid with `16px`–`24px` gutters.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 40px
  page-margin: 24px
```

## Elevation & Depth

StockWise uses **tonal layers** and **low-contrast hairline outlines** (`outline-variant` `#BCC9C9`) rather than heavy drop shadows. The page canvas sits at `surface` (`#F2FBFF`), while KPI cards, chart panels, and tables sit at `surface-container-lowest` (`#FFFFFF`) with a crisp `1px` border (`border-light-outline-variant`). Interactive hover states step softly to `surface-container-low` (`#E7F6FD`). Modals and dropdowns use a light ambient shadow combined with `1px` `outline-variant` border.

## Shapes

Corners are friendly yet disciplined—soft enough to feel approachable for UMKM staff, structured enough for dense tables and forms.

```yaml
rounded:
  sm: 6px
  DEFAULT: 8px
  md: 12px
  lg: 16px
  xl: 20px
  full: 9999px
```

## Motion & Micro-interaction

Motion is restrained and functional, prioritizing immediate POS and data-entry responsiveness over decorative animation. Button presses, row hovers, and focus rings respond within `100ms`; drawers and modals enter smoothly over `200ms`. Respect `prefers-reduced-motion` and animate only `transform`, `opacity`, and color.

```yaml
motion:
  state-change:
    duration: 100ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 200ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 150ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

## Voice & Content Strategy

- **Language & Tone:** Clear, plain-spoken **Bahasa Indonesia**—friendly, direct, and free of technical jargon.
- **Capitalisation:** Sentence case for headings, buttons, and table headers (e.g., *"Produk stok rendah"*, *"Buat transaksi"*, *"Tambah produk"*).
- **Action Labels:** Use specific verb-object phrases (*"Simpan produk"*, *"Catat penyesuaian"*, *"Batalkan transaksi"*) instead of generic *"OK"* or *"Submit"*.
- **Currency & Dates:** Format all Indonesian Rupiah amounts using `Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 })` (e.g., `Rp 1.250.000`). Display dates and times in local Indonesian format (e.g., `09 Des 2026, 14:30 WIB`).
- **Status & Errors:** Never rely on color alone. Pair status badges with clear text and icons (e.g., `Stok rendah`, `Selesai`, `Dibatalkan`). Error messages state what went wrong in plain Indonesian and offer a concrete next step (such as *"Muat ulang"* or *"Periksa riwayat transaksi sebelum mengirim ulang"*).

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Table** → `@components/table.html` — `table-standard`, `table-interactive`, `table-selectable`
