# Planorama Design System

Status: official documentation for the existing interface. Values marked **Verified** are present in the repository. Values marked **Proposed** are guidance for future work and do not change the current UI.

## Design principles

Planorama is a warm, playful, neo-brutalist planner. Preserve the cream canvas, strong dark outlines, offset shadows, colorful actions, compact information hierarchy, and usable touch layouts.

## Verified color tokens

The current root tokens are defined in `app/globals.css`:

| Token | Value | Role |
| --- | --- | --- |
| `--bg` | `#fff4e2` | Application background |
| `--surface` | `#fff` | Primary cards and surfaces |
| `--surface-2` | `#fffaf0` | Secondary cream surface |
| `--ink` | `#111` | Text, borders, and shadows |
| `--muted` | `#3f3f3f` | Secondary text |
| `--line` | `#111` | Border color |
| `--shadow` | `#111` | Offset shadow color |
| `--pink` | `#ff3d8b` | Primary action and selected states |
| `--lime` | `#b8f04a` | Success and completion |
| `--orange` | `#ff7a1a` | Orange accent |
| `--yellow` | `#ffe14d` | Highlights and hover accents |
| `--blue` | `#3b5bff` | Focus and information accent |
| `--purple` | `#b98cff` | Secondary accent |
| `--sky` | `#7cc4ff` | Light information accent |

Additional verified neutrals are used in existing components, including `#71695f`, `#777066`, `#eee7db`, `#e8dfd1`, and `#d9cfbf`. Reuse a token before adding another literal.

## Dopamine Dashboard extension

The colorful Your Spaces tiles use this existing feature palette:

| Tile | Value |
| --- | --- |
| My Planner orange | `#f59a23` |
| My Progress lavender | `#dca4eb` |
| My Habits green | `#268c56` |
| Focus Zone coral | `#f46a38` |

These colors complement the core palette and should remain scoped to expressive dashboard surfaces.

## Dopamine Life Planner secondary palette

The following additive palette is approved for expressive dashboard surfaces and widget customization. It does not replace the warm cream light theme or recolor existing components automatically.

| Semantic token | HEX | Role | Widget swatch |
| --- | --- | --- | --- |
| `--dopamine-peach` | `#ffc6a5` | Friendly, soft surface | Available |
| `--dopamine-yellow` | `#ffe14d` | Energy and emphasis; reuses `--yellow` | Available |
| `--dopamine-lavender` | `#dca4eb` | Progress and creative surfaces | Existing swatch |
| `--dopamine-orange` | `#f59a23` | Planner and action surfaces | Existing swatch |
| `--dopamine-coral` | `#f46a38` | Focus and momentum surfaces | Existing swatch |
| `--dopamine-green` | `#268c56` | Habits and growth surfaces | Existing swatch |
| `--dopamine-electric-blue` | `#3b5bff` | Focus and information accent; reuses `--blue` | Available |
| `--dopamine-pink` | `#ff3d8b` | Primary expressive accent; reuses `--pink` | Available |
| `--dopamine-charcoal` | `#2b2730` | High-contrast decorative surface | Not selectable yet |

Charcoal remains documented but is excluded from widget-background swatches until widgets can choose a contrasting foreground without changing nested task cards, controls, or semantic status colors. Widget color swatches are grouped as Core, Soft, and Vibrant, deduplicated by HEX value, and sourced from the shared palette registry. Existing widget and Your Spaces defaults remain unchanged.

Color customization must use stable widget IDs and the validated `dashboardWidgetColors` preference map. New colors should be added to the palette registry rather than hardcoded in individual components.

## Verified typography

- Display: Bricolage Grotesque, loaded through `@fontsource`, weights 700 and 800.
- Body: Lexend, loaded through `@fontsource`, weights 400, 500, 600, and 700.
- Existing large headings use approximately `31–44px`.
- Standard section headings commonly use `26px`.
- Widget headings commonly use `15–22px`.
- Body text commonly uses `11–14px`.
- Metadata and compact labels commonly use `10–12px`.

These ranges are verified usage guidance, not a replacement for existing component styles.

## Proposed spacing and shape standards

The following scale is proposed for future components. Existing layouts do not need to be refactored to adopt it automatically.

```text
4, 8, 12, 16, 20, 24, 32px
```

Verified shape conventions include a `14px` standard radius, `10px` compact radius, and borders between `1px` and `2.5px`. The primary token is `2.5px solid var(--line)`.

Verified shadows are dark offset shadows, commonly between `1px` and `6px`. New components should use a small, medium, or large offset consistently with their visual importance.

## Responsive conventions

The current CSS uses several established breakpoints from approximately `340px` through `1440px`. Do not consolidate them casually. New work must preserve:

- Single-column mobile readability.
- No horizontal overflow.
- Touch-friendly controls.
- Safe-area spacing for fixed mobile navigation.
- Desktop layouts that retain natural card heights.

## Theme and token rules

1. Reuse existing CSS variables whenever possible.
2. Do not change a shared token to solve a component-local issue.
3. Add a new token only when the semantic role is genuinely new and repeated.
4. Keep feature-specific colors scoped to their feature.
5. Preserve light-theme contrast and the existing brand identity.
6. Document any approved token additions before implementation.
