---
name: ui-ux-craft
description: Reusable UI/UX engineering skill combining Apple HIG, Laws of UX, fluid spring motion, mobile-first ergonomics, and anti-slop polish checks for web apps.
---

# UI/UX Craft & Fluid Interface Skill

> **Design Consistency Rule (Mandatory):** Before editing or improving any UI, inspect the project's existing design tokens, typography, and installed components. **Never** invent a new visual style, color palette, or competing UI library on every change—apply these craft rules strictly within the project's established design system.

## 0. Setup & AI Activation (For Any Project)

- **Automatic Discovery:** Save this file as `.agents/skills/ui-ux-craft/SKILL.md` in your project root so AI agents discover it automatically.
- **Keep Existing Design Locked:** Add this line to your project's `AGENTS.md`, `GEMINI.md`, or `.cursorrules`:
  `Follow .agents/skills/ui-ux-craft/SKILL.md for all UI/UX work; preserve our existing design tokens, typography, and components.`

---

## 1. Laws of UX (Decision & Layout Rules)

- **Hick's Law:** Minimize choices per screen. Use progressive disclosure (bottom sheets, steppers, drawers) instead of crowding one view.
- **Fitts's Law:** Every interactive control must have a minimum **`44px × 44px`** touch target (`min-h-[44px] min-w-[44px]`). Keep primary CTAs in the bottom thumb zone on mobile.
- **Jakob's Law:** Use familiar patterns (sticky checkout bars, standard tab pills, native-feeling dismissible sheets) so users never have to re-learn navigation.
- **Miller's Law:** Group content into **3–4 scannable chunks** per section with clear visual hierarchy.
- **Doherty Threshold (`< 400ms`):** Give instant feedback on every tap using optimistic UI updates, tactile press states, and layout-matched skeletons.
- **Aesthetic-Usability Effect:** Clean spacing, crisp typography, and calm motion build immediate user trust.

---

## 2. Apple-Style Motion & Fluid Interactions

- **Library:** Use **Motion** (`import { ... } from "motion/react"`). Never import `framer-motion`.
- **Springs & Easing Curves:**
  - **Sheets, popovers & segmented pills (`layoutId`):** Crisp zero-bounce springs (`type: "spring", bounce: 0, duration: 0.24–0.34`).
  - **Menus / Popovers opening:** Fast start, soft landing (`ease-out` or crisp spring), anchored with `origin-top-right` / `origin-top-left` so menus grow from the trigger button rather than appearing out of thin air.
  - **Modals / Sheets closing:** Dismiss slightly faster than they entered (`exit` ~`0.18s` vs `0.28s` open).
  - **State changes / Shrinking bars:** Smooth `ease-in-out`.
- **Interruptible Bottom Sheets (Mobile):**
  - Support drag-to-dismiss (`drag="y"`, `dragConstraints={{ top: 0, bottom: 0 }}`, `dragElastic={{ top: 0.05, bottom: 0.45 }}`).
  - **Prevent bottom-edge gap on upward over-drag:** Add bottom bleed (`-mb-12` + `pb-[calc(1.75rem+3rem)]`) so swiping the sheet slightly up never reveals the page behind it.
  - Lock background scroll cleanly and reset drag state cleanly when reopened.
- **Tactile Feedback:** Use `whileTap={{ scale: 0.97 }}` or `active:scale-[0.97]` on primary buttons and interactive cards, paired with a subtle top `inset` highlight (`inset 0 1px 0 rgba(255,255,255,0.35)`) on primary CTAs so presses feel physical.
- **GPU-Only Properties:** Animate **only `transform` and `opacity`** (never `width`, `height`, `top`, `left`, or `margin`) so animations stay at 60fps+.
- **Reduced Motion:** Always respect `useReducedMotion()` and keep `@media (prefers-reduced-motion: reduce)` fallbacks.

---

## 3. Mobile-First & Touch Ergonomics

- **Viewport Height:** Use `min-h-dvh` or `min-h-svh`—**never `100vh`**—so mobile browser address bars don't cause page jumps.
- **Baseline Width:** Design for **`390px`** mobile first, scaling cleanly to tablet and desktop without horizontal overflow (`overflow-x-hidden` where appropriate).
- **Prevent Accidental Taps:**
  - On scrollable lists/cards, separate **browse/detail tap areas** cleanly from **primary action steppers (`+` / `-`)** so scrolling never triggers unintended cart/order changes.
  - Never let button labels wrap (`whitespace-nowrap` on compact pills and action buttons).
- **Browser History & Mobile Back Button:**
  - Use `router.replace()` after checkout/auth/redirect flows so pressing the phone's hardware Back button never loops users back into a completed payment or login screen.

---

## 4. Visual Polish & Anti-Slop Checklist

- **Semantic Tokens & Blended Borders:** Never hardcode raw hex/RGB colors or Tailwind palette classes (`bg-white`, `text-gray-500`). Route all colors through semantic theme variables and use semi-transparent borders (`border-white/15` or alpha tokens) so surfaces blend cleanly in dark/light/dim modes.
- **Nested Radii & Layered Lighting:** Match nested corners with `innerRadius = outerRadius - padding` (e.g., `24px` card with `10px` padding → `14px` inner button). Prefer 2–3 stacked faint shadows (tinted on colored surfaces) over one heavy drop shadow.
- **Typography & Optical Alignment:**
  - Never use thin font weights (`font-light` / `300`) on small body/caption text.
  - Use `tabular-nums` on all prices, countdown timers, quantities, and counters so numbers never jitter.
  - Use `text-balance` (`text-wrap: balance`) on multi-line headings and empty-state titles to prevent single orphan words on the last line.
  - Trust optical alignment over pure math for asymmetric icons (e.g., nudge a play triangle 1–2px right so it looks visually centered).
- **Layout-Matched Skeletons:** Every loading skeleton must mirror the **exact geometry, spacing, and card count** of the real component so there is zero layout shift (CLS) when data arrives.
- **Empty, Loading & Error States:** Every async view must have an intentional empty state, visible loading state, and recoverable error state.
- **Status & Urgency:** Never rely on color alone (e.g., red text). Pair status with clear words and icons (e.g., `"Sold out"`, `"Closing soon"`, `"2:04:10 · closes 11:10 AM"`).
- **Accessibility & Logical Layout:**
  - Use real `<button>`, `<label>`, and `<input>` elements with accessible names.
  - **Never remove focus rings**—always preserve `focus-visible:ring-2`.
  - Prefer logical properties (`ms`/`me`, `ps`/`pe`, `text-start`/`text-end`) for clean LTR/RTL support.
- **Scroller Edge Fades:** Soften internal vertical and horizontal scroller edges (progressive top/side fade or blur) rather than hard-clipping content so users know there is more to swipe.

---

## 5. Production Media & Sharing

- **Images:** Use WebP/AVIF assets with `next/image` (lazy loading + explicit aspect ratios) and clean fallbacks.
- **Social / WhatsApp Previews:** Always configure `metadata.openGraph` and `metadata.twitter` with title, description, and preview image in the root layout.

---

## 6. Recommended UI Libraries (AI Selection Guide)

> **AI Rule:** Never mix competing component/icon/animation systems in the same project. Check `package.json` first and reuse the installed stack below.

### A. Primary UI & Motion Stack (Preferred Default)
- **BoardUI** (`https://www.boardui.com/`): Source-owned React + Tailwind CSS v4 + React Aria components with semantic color tokens and dark/light mode support.
- **Tailwind CSS v4** (`https://tailwindcss.com/`) + **tailwind-merge** (`https://github.com/dcastil/tailwind-merge`): Utility styling and conflict-free class merging (`cx()`).
- **React Aria Components** (`https://react-spectrum.adobe.com/react-aria/`): Accessible keyboard, focus, and RTL-aware primitives powering forms and overlays.
- **Radix UI Primitives** (`https://www.radix-ui.com/primitives`): `@radix-ui/react-dialog`, `react-alert-dialog`, `react-select` for accessible modals, sheets, and selects.
- **Motion** (`https://motion.dev/`): `motion/react` for zero-bounce springs, `AnimatePresence`, `layoutId`, and drag-to-dismiss gestures.
- **Lenis** (`https://lenis.darkroom.engineering/`): Smooth inertia scrolling for showcase/landing pages.
- **Remix Icon** (`https://remixicon.com/`): `@remixicon/react` for consistent UI icons.
- **TanStack Table** (`https://tanstack.com/table`): Headless, sortable/filterable data tables for admin/ops views.
- **Recharts** (`https://recharts.org/`): Responsive SVG charts for owner/admin revenue dashboards.

### B. Top Complementary Libraries (Not Used Here — Great for Other Projects)
- **shadcn/ui** (`https://ui.shadcn.com/`): Source-owned Tailwind + Radix/Base UI component registry. Use as the primary UI kit when starting a project without BoardUI.
- **Base UI** (`https://base-ui.com/`): Modern unstyled, accessible React primitives (strong alternative to Radix UI).
- **Vaul** (`https://vaul.emilkowal.ski/`): Dedicated iOS-style draggable bottom drawer for mobile-first React apps (use when you want native-feeling mobile drawers out of the box).
- **Sonner** (`https://sonner.emilkowal.ski/`): Stackable, swipe-to-dismiss toast notifications (use if the project has no built-in toast system).
- **Lucide React** (`https://lucide.dev/`): Clean stroke-based icon library (use if not using Remix Icon).
- **cmdk** (`https://cmdk.paco.me/`): Fast `⌘K` command menu for keyboard-heavy SaaS/admin apps.
- **Magic UI** (`https://magicui.design/`) / **Aceternity UI** (`https://ui.aceternity.com/`): High-impact animated blocks for **marketing & landing pages only**—avoid on high-speed checkout or operational dashboards.

---

## 7. Competitive Benchmarking & Reference Workflow

When starting or polishing a UI, study **2–3 top real-world products** in that domain before designing:

- **What to borrow (UX & Craft):**
  - Screen flow & step count (e.g., QR scan → check-in → menu → cart → UPI → live tracker)
  - Thumb-zone placement, sticky checkout bars, and stepper ergonomics
  - How they communicate urgency, sold-out states, and empty/error states
  - Checkout speed and zero-friction recovery (e.g., pending payment polling vs false failures)
- **What NEVER to copy:**
  - Their brand colors, fonts, or copy verbatim—always adapt patterns to your own **semantic design tokens** and product voice.
- **Examples by Domain (adapt per project):**
  - **Commerce / Ordering:** Swiggy, Airbnb, Stripe Checkout (instant cart/summary feedback, clear steppers, zero-friction recovery).
  - **SaaS / Dashboards:** Linear, Vercel, Notion (crisp hierarchy, keyboard speed, calm density).

---

## 8. Reference Links

- Apple Human Interface Guidelines: https://developer.apple.com/design/human-interface-guidelines/
- Laws of UX: https://lawsofux.com/
- Motion for React: https://motion.dev/docs/react-quick-start
- Web Interface Guidelines: https://vercel.com/design/guidelines