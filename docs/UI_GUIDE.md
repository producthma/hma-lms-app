# UI guide

Visual standards for HMA Training. Tokens live in `src/lib/ui-tokens.ts` and `src/app/globals.css`. Use the existing Tailwind and shadcn/ui components. Icons come from lucide-react. Do not add another UI library.

## Type

- Display headings use Fraunces via `next/font`. Use it for the H1 page title, welcome banners, and big stat numbers only.
- Everything else uses Plus Jakarta Sans via `next/font`.
- Tables, forms, and dense data stay sans and use tabular numbers (`tabular-nums`).
- One `h1` per page: `font-heading text-3xl font-semibold`, normal letter spacing (`tracking-normal`).
- Section headings are `h2`: `text-lg font-semibold`.
- Card titles are `h3`: `text-base font-medium`.
- Keep heading order. Do not skip from `h1` to `h3`. Welcome banners use a paragraph, not a second H1.

Use `PageHeader` and `SectionHeading`.

## Colour

- Deep green `#032E2F` for primary buttons, sidebar accents, headings, and banners. White text sits on deep green.
- Leaf green `#77A33B` for accents, highlights, active states, progress fills, and icon tiles. Leaf green is never used as text on white, and white text never sits on leaf green. Text on a leaf green fill is deep green.
- Tints `#F3F7EC` and `#E6F0D3`.
- Page background `#F6F8F4` with white cards.
- Warm cream `#FBF6E9` may highlight one card on a page.
- Darker green `#4F7A1F` for green text or links on white.
- Status colours stay, harmonised with the brand. Status is never colour alone: `StatusBadge` always includes a text label and looks the same on every screen.

`StatusBadge` colours:

| Status | Tone |
|---|---|
| Assigned, Not started | Info |
| In progress | Progress |
| Completed, On track, Published, Active | Success |
| Pending review, At risk, Partial | Warning |
| Overdue, Failed, Critical | Danger |

Keep the STAGING banner.

## Spacing and shape

- Page sections use `space-y-6`.
- Cards are white, 16–20px radius (`rounded-[18px]`), light border, and a very soft shadow. Padding is `p-5`.
- Buttons are pills.
- Gentle hover lift lasts about 150ms and is skipped when the user prefers reduced motion.
- Detail pages use `PageHeader` with a back link, and a two-column layout when related lists sit beside the main record.
- Sign-in, forgot-password, and reset-password use a split layout: a deep green brand panel with the HMA logo and “Prescribed For Doctors”, and a white form panel.

## Shared pieces

- `StatCard`, `IconTile`, `ProgressBar`, `ProgressRing`, and `Banner`.
- Sidebar nav items sit in grouped sections. The active item is a rounded tinted pill.
- The HMA logo lives in `public/hma-logo.png` and is shown with `next/image`. The source PNG has a white background, so it sits on a white rounded tile on dark surfaces.
- Every number on a dashboard comes from data the page already loads.

## Buttons

Use the shared `Button` from `src/components/ui/button.tsx`.

- Sizes: `sm` (small) and `default`.
- Variants: `primary` (same as `default`), `secondary`, and `ghost`.
- Keep visible focus rings and keyboard operation.

## Forms

Inputs, native selects, and date pickers use `uiTokens.control`. Labels stay visible.

## Status

Status text uses `StatusBadge`. Assignment source uses `SourceBadge`.

## Lists

List pages offer Table and Cards. Both views show the same fields. `ViewToggle` stores the choice in the URL (`view=table` or `view=cards`) and in `localStorage`, wrapped in try/catch.

Tables use `DataTable`: real `<table>` semantics, sticky header, consistent row height, empty/loading/error states, and horizontal scroll on small screens.

Wide KPI grids (heatmap and result entry) put KPIs in rows by default, keep the first column and header sticky, and switch to one card per person on a phone. Empty cells use a quiet dash with a tooltip.

Cards use `CardGrid` and `Card`.

Empty lists use `EmptyState`. Route loading uses skeletons. Every route group has a loading screen and an error screen with a Try again button.

## Shell

The sidebar shows the HMA logo, grouped menu sections, and a user chip. The skip link, labelled controls, and keyboard operation stay in place. On a phone-sized screen the sidebar collapses to a menu button, tables scroll horizontally, and controls are at least 44px tall.

## Accessibility

- Visible focus on controls.
- Labelled form fields.
- Keyboard-operable toggles, dialogs, and buttons.
- Sufficient contrast for text and status badges.
- Leaf green is a fill and accent, not body text on white.
