# Shoppp Storefront — DESIGN.md

> **Design North Star:** *Apple-grade structural restraint × Fellow-grade DTC conversion clarity × COS-grade gallery whitespace.*
>
> This document is the single visual, interaction, and tone-of-voice constitution for `apps/storefront`. Every new or refactored storefront page, section, and component must conform to these rules rather than legacy Crafto template overrides.

---

## 1. Design Philosophy (5 Core Principles)

1. **Photography Is the Hero (画廊式留白)**
   - The product image carries the visual weight. Surfaces stay quiet (`#FFFFFF` / `#F7F7F5`), borders stay hairline (`1px`), and decorative noise (marquees, flashing badges, heavy drop shadows, loud banners) is banned.
2. **Typography Establishes Hierarchy (排印即秩序)**
   - Separate hierarchy through scale, weight, and optical letter-spacing—not by stacking background boxes, colored badges, or thick dividers.
3. **Radical Color Restraint (极致克制色板)**
   - 95% neutral canvas and ink; at most **one** primary action emphasis and semantic states for availability/error. No multi-accent collisions (retire legacy lime `#ccff35`, template yellow `#fee300`, and uncoordinated teal).
4. **Zero-Anxiety Purchase Flow (零焦虑购买决策)**
   - Borrow Apple Store and Fellow's clarity: price, variant availability, shipping timing, and return policy are truthful, scannable, and positioned directly where purchase decisions happen.
5. **Honest Boundaries Over Fake Chrome (宁缺毋滥)**
   - Never render dead links, non-functional forms, disabled-by-default placeholder actions, `"Not available"` metadata dumps, or internal engineering copy to shoppers.

---

## 2. Semantic Design Tokens

Base tokens live in `packages/design/tokens.json` and map to CSS custom properties under `[data-storefront-theme]`. Templates (`fashion-store`, `decor-store`) share the exact same layout, typography scale, and interaction grammar, adjusting only surface warmth and aspect ratios.

### 2.1 Color System

| Semantic Token | Default (`fashion-store` — Crisp Gallery) | `decor-store` (Warm Tactile) | Usage |
| --- | --- | --- | --- |
| `--sf-bg-canvas` | `#FFFFFF` | `#FAF9F6` | Page background |
| `--sf-bg-subtle` | `#F5F5F7` | `#F2EFE9` | Image frames, secondary panels, assurance box |
| `--sf-bg-elevated` | `#FFFFFF` | `#FFFFFF` | Drawers, dialogs, sticky bars |
| `--sf-bg-glass` | `rgba(255, 255, 255, 0.82)` | `rgba(250, 249, 246, 0.84)` | Sticky translucent header (`backdrop-filter: saturate(180%) blur(20px)`) |
| `--sf-ink-primary` | `#111111` | `#171614` | Primary headings, product titles, prices |
| `--sf-ink-secondary` | `#525252` | `#5C5852` | Body copy, descriptions, specs |
| `--sf-ink-muted` | `#767676` | `#7A756E` | Captions, breadcrumbs, secondary metadata (WCAG AA compliant) |
| `--sf-border-hairline` | `rgba(17, 17, 17, 0.10)` | `rgba(23, 22, 20, 0.11)` | Dividers, accordion rules, card edges |
| `--sf-border-strong` | `rgba(17, 17, 17, 0.28)` | `rgba(23, 22, 20, 0.28)` | Selected swatches, input borders on hover |
| `--sf-action-primary-bg` | `#111111` | `#1C1917` | Primary CTA (`Add to bag`, `Checkout`) |
| `--sf-action-primary-fg` | `#FFFFFF` | `#FAF9F6` | Primary CTA label |
| `--sf-action-primary-hover` | `#2B2B2B` | `#332E2A` | Primary CTA hover |
| `--sf-accent-link` | `#0066CC` | `#1D4ED8` | Inline text links / active focus accent (used sparingly) |
| `--sf-state-success` | `#166534` | `#166534` | In-stock dot, free-shipping unlocked, added confirmation |
| `--sf-state-warning` | `#9A3412` | `#9A3412` | Low stock (`Only 3 left`) |
| `--sf-state-danger` | `#B42318` | `#B42318` | Validation errors, out-of-stock alerts |

### 2.2 Typography Scale

Consolidate from 3 legacy web fonts (`Outfit`, `Figtree`, `Plus Jakarta Sans`) down to **1 primary neo-grotesque sans-serif** (`Inter` or `Plus Jakarta Sans`, falling back cleanly to `-apple-system, BlinkMacSystemFont, "SF Pro Text", system-ui, sans-serif`) with `font-feature-settings: "cv02", "cv03", "cv04", "cv11"`.

| Role | Size (Desktop / Mobile) | Weight | Line Height | Tracking |
| --- | --- | --- | --- | --- |
| `display` (Hero H1) | `clamp(2.5rem, 5vw, 4rem)` | `500`–`600` | `1.06` | `-0.035em` |
| `title-page` (PDP H1) | `clamp(1.75rem, 2.5vw, 2.25rem)` | `500` | `1.18` | `-0.025em` |
| `title-section` (H2) | `clamp(1.375rem, 2vw, 1.75rem)` | `500` | `1.24` | `-0.02em` |
| `price-pdp` | `1.25rem` (20px) | `500` | `1.3` | `-0.01em` (`tabular-nums`) |
| `body` | `0.9375rem` (15px) | `400` | `1.6` | `0` |
| `label` (Form / Option) | `0.8125rem` (13px) | `500` | `1.4` | `0.01em` |
| `caption` (Breadcrumb / Micro) | `0.75rem` (12px) | `400`–`500` | `1.4` | `0.02em` |

### 2.3 Spacing, Grid & Radius

- **Base unit:** `4px` (`4, 8, 12, 16, 24, 32, 48, 64, 96`).
- **Max container width:** `1440px` (`padding-inline: clamp(16px, 4vw, 48px)`).
- **Radius discipline:**
  - Buttons & inputs: `6px` (`--sf-radius-control`) — crisp and modern (Fellow/Apple Store), or pill `999px` only for small status tags.
  - Product imagery & media frames: `8px` (`--sf-radius-media`) — subtle, restrained micro-radius (locked decision; never sharp-mixed randomly with `0px` or oversized `24px` corners).
  - Drawers / modals: `12px` on desktop floating modals; `0px` flush on full-height slide-over drawers.
- **Shadow discipline:**
  - Flat by default (`box-shadow: none`).
  - Elevation shadows reserved **only** for floating overlays (Slide-over Bag Drawer, Search Overlay, Lightbox, Mobile Sticky Bar): `0 12px 32px rgba(17, 17, 17, 0.10)`.

---

## 3. Interaction & Motion Discipline

- **Duration & Easing:**
  - Micro-states (hover, swatch select, focus): `150ms cubic-bezier(0.2, 0, 0, 1)`.
  - Panels & drawers (Slide-over Bag, Accordion expand): `260ms cubic-bezier(0.32, 0.72, 0, 1)` (Apple-like damped deceleration).
  - Always honor `@media (prefers-reduced-motion: reduce)`.
- **Touch & Focus:**
  - Minimum interactive hit target on mobile: `44px × 44px`.
  - Focus ring: `2px solid var(--sf-ink-primary)` with `2px` offset (`:focus-visible` only).
- **Zero Layout Shift (CLS ≈ 0):**
  - Every product image frame locks an explicit `aspect-ratio` (`3 / 4` for `fashion-store`, `4 / 5` or `1 / 1` for `decor-store`) with `background: var(--sf-bg-subtle)` placeholder.

---

## 4. Blueprint: Product Detail Page (PDP — First Showcase)

The PDP combines **COS's editorial left gallery** with **Fellow / Apple Store's high-clarity sticky right buy box**:

1. **Above the Fold (Desktop `>= 1024px`)**
   - **2-column asymmetric grid** (`minmax(0, 1.35fr) minmax(360px, 460px)`, gap `48px`–`64px`).
   - **Left — Gallery:** Clean stacked editorial frames (or primary image + crisp thumbnail rail) with `aspect-ratio: 3 / 4`, subtle zoom/lightbox on click, zero overlapping badges or clutter.
   - **Right — Sticky Buy Box (`position: sticky; top: 96px`):**
     1. Minimal breadcrumb (`Home / Collection`)
     2. Product title (`title-page`) + concise 1-line subtitle/material highlight (if present)
     3. Price (`tabular-nums`, compare-at price struck through in `--sf-ink-muted` only when discounted) + truthful rating summary **only** when published reviews exist
     4. Variant selectors:
        - **Color:** Circular swatches (`28px` visual inside `44px` hit target) with selected ring + active color name beside the label (`Color: Espresso`)
        - **Size:** Clean rectangular grid buttons (`min-height: 44px`), clear out-of-stock strikethrough state
     5. Primary Purchase Row: Full-width high-contrast `Add to bag` button (`height: 52px`) + compact quantity stepper when relevant. Clicking `Add to bag` shows crisp `Adding…` state and opens the **Slide-over Bag Drawer** on success.
     6. **Minimal Assurance Strip** (directly under CTA, hairline top border): 2–3 calm, truthful lines with 16px outline icons (e.g., *Estimated delivery · Free shipping threshold · 30-day returns*) — **never** render `"Not available"` if a field is unset.
     7. **Details Accordion** (replaces bulky 4-tab row): Collapsible hairline rows for *Description & Materials*, *Sizing & Care*, *Shipping & Returns* (first section open by default).
     8. Lightweight Share button (native `navigator.share` / copy link with inline `Copied` confirmation) — no dead/greyed-out buttons.
2. **Mobile (`< 768px`)**
   - Edge-to-edge swipeable gallery with minimal pagination dots (`1 / 5`).
   - Clean vertical buy box followed by accordion details.
   - **Sticky Bottom Add-to-Bag Bar** appears once the primary CTA scrolls out of view, showing price + selected variant + `Add to bag`.
3. **Below the Fold**
   - Optional Editorial Story / Material Callout block (only when authored content exists).
   - Reviews section (only when published reviews exist or review submission is enabled).
   - Related Products: 4-column clean gallery grid (`2-column` on mobile) using the refined `ProductCard`.

---

## 5. Tone of Voice & Copy Rules

- **Write for shoppers, never for engineers.**
  - ✅ `"Final shipping and tax are confirmed before payment."`
  - ❌ `"Availability, price, and delivery are checked again before Stripe opens."`
- **Omit missing data cleanly.**
  - ✅ Hide empty assurance rows or fall back to store-level policy.
  - ❌ `"Delivery timing: Not available"`, `"Tags: Not available"`.
- **Use natural, calm retail language.**
  - **Locked terminology:** Use **`Bag` / `Add to bag`** consistently across Header, PDP, Bag Drawer, and Checkout.
  - Keep microcopy brief (sentence case, no ALL-CAPS shouting except tiny 11px–12px eyebrows when needed).

---

## 6. Explicit Anti-Patterns (Banned in Storefront)

- ❌ Hover-to-close mini-cart dropdowns (must be click-to-open slide-over drawer).
- ❌ Double-text vertical-flip button animations (`btn-switch-text`).
- ❌ Infinite scrolling promotional marquees and loud rainbow badges.
- ❌ Rendering WooCommerce-style `Category: ...` / `Tags: ...` metadata lists inside the PDP buy box.
- ❌ Leaving disabled or no-op links (`Forget your password?`, fake login forms, non-persistent wishlist) visible in live C-end storefront.
- ❌ Adding new overrides to legacy `integration.css` for refactored pages; new/refactored components use scoped semantic CSS tokens.
