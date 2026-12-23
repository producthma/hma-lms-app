# UI guide

Visual standards for the KPI-Linked Training app. Tokens live in `src/lib/ui-tokens.ts`. Use the existing Tailwind and shadcn/ui components. Do not add another UI library.

Phase 11 part 1 applies these rules on the course library, course detail, and employee Training list. Other pages keep their current markup until a later part.

## Headings

- One `h1` per page: `text-2xl font-semibold`, normal letter spacing (`tracking-normal`).
- Section headings are `h2`: `text-lg font-semibold`.
- Card titles are `h3`: `text-base font-medium`.
- Keep heading order. Do not skip from `h1` to `h3`.

Use `PageHeader` and `SectionHeading`.

## Spacing

- Page sections use `space-y-4` on every page, including dashboards.
- Dashboard pages are not converted in this part. The spacing rule is defined here for later work.
- Cards use one padding: `p-4`.

## Radius

Cards, buttons, and inputs share one corner radius: `rounded-lg`.

## Buttons

Use the shared `Button` from `src/components/ui/button.tsx`.

- Sizes: `sm` (small) and `default`.
- Variants: `primary` (same as `default`), `secondary`, and `ghost`.
- Keep visible focus rings and keyboard operation.

## Status

Status text uses `StatusBadge`. Colour is never the only indicator: the badge always includes a text label.

## Lists

List pages offer Table and Cards. Both views show the same fields. `ViewToggle` stores the choice in the URL (`view=table` or `view=cards`) and in `localStorage`, wrapped in try/catch.

Tables use `DataTable`: real `<table>` semantics, sticky header, consistent row height, empty/loading/error states, and horizontal scroll on small screens.

Cards use `CardGrid` and `Card`.

Empty lists use `EmptyState`. Route loading uses skeletons.

## Accessibility

- Visible focus on controls.
- Labelled form fields.
- Keyboard-operable toggles and buttons.
- Sufficient contrast for text and status badges.
