# UI guide

Visual standards for the KPI-Linked Training app. Tokens live in `src/lib/ui-tokens.ts` and `src/app/globals.css`. Use the existing Tailwind and shadcn/ui components. Do not add another UI library.

Phase 11 part 1 applied these rules on the course library, course detail, and employee Training list. Part 2 adds type, colour, and list patterns, and converts the remaining list screens.

## Type

- One self-hosted sans: Inter via `next/font`, weights 400, 500, and 600.
- Tables and numeric values use tabular numbers (`tabular-nums`).
- One `h1` per page: `text-2xl font-semibold`, normal letter spacing (`tracking-normal`).
- Section headings are `h2`: `text-lg font-semibold`.
- Card titles are `h3`: `text-base font-medium`.
- Keep heading order. Do not skip from `h1` to `h3`.

Use `PageHeader` and `SectionHeading`.

## Colour

The repo has no brand logo or palette, so the accent is a calm teal-blue.

- Neutral grey scale for background, cards, borders, and muted text.
- One brand accent for primary buttons, links, focus rings, and progress bars.
- Semantic colours: success, warning, danger, and info. In progress uses a teal info tone.
- Text contrast meets WCAG AA. Status is never colour alone: `StatusBadge` always includes a text label.

`StatusBadge` colours are the same on every screen:

| Status | Tone |
|---|---|
| Assigned, Not started | Info |
| In progress | Progress |
| Completed, On track, Published, Active | Success |
| Pending review, At risk, Partial | Warning |
| Overdue, Failed, Critical | Danger |

Keep the STAGING banner.

## Spacing

- Page sections use `space-y-4` on every page, including dashboards.
- Dashboard pages that are not list screens stay for a later part. The spacing rule is defined here.
- Cards use one padding: `p-4`.

## Radius

Cards, buttons, inputs, selects, and date pickers share one corner radius: `rounded-lg`.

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

Cards use `CardGrid` and `Card`.

Empty lists use `EmptyState`. Route loading uses skeletons.

## Shell

Sidebar, top bar, links, and focus rings use the same tokens. The skip link, labelled controls, and keyboard operation stay in place.

## Accessibility

- Visible focus on controls.
- Labelled form fields.
- Keyboard-operable toggles, dialogs, and buttons.
- Sufficient contrast for text and status badges.
