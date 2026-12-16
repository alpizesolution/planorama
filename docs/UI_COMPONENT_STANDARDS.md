# Planorama UI Component Standards

These standards describe the existing visual language and safe guidance for future components. They preserve current behavior rather than requiring a redesign.

## Buttons

- Use semantic `<button>` elements for actions.
- Use existing pink, yellow, lime, white, and transparent variants.
- Keep dark borders and compact offset shadows where the surrounding component uses them.
- Preserve visible hover, active, disabled, and `:focus-visible` states.
- Do not make icon-only controls smaller than a usable touch target.
- Keep labels concise and action-oriented.

## Cards and dashboard widgets

- Prefer `var(--surface)` or `var(--surface-2)` on `var(--bg)`.
- Use the existing dark outline and neo-brutalist shadow language.
- Preserve natural content height. Do not add arbitrary fixed heights.
- Keep internal sections separated by consistent spacing rather than decorative clutter.
- Dashboard widgets must preserve saved visibility, ordering, resizing, and drag-and-drop behavior.

## Inputs and selects

- Use white surfaces, dark borders, readable labels, and clear focus treatment.
- Keep controls large enough for touch interaction.
- Preserve native semantics and keyboard operation.
- Do not remove visible labels in favor of placeholder-only instructions.

## Modals

- Use a surface card with a dark border, rounded corners, and an offset shadow.
- Keep modal content scrollable on smaller screens.
- Provide a labelled close control and predictable keyboard focus behavior.
- Do not place essential actions outside the accessible modal structure.

## Navigation and sidebars

- Preserve the existing sticky header, sidebar, mobile navigation, and expanded/collapsed states.
- Use the established brand alignment and responsive fallbacks.
- Keep current view names and navigation behavior stable.
- Fixed controls must account for mobile navigation and safe-area insets.

## Badges and progress indicators

- Use compact rounded badges with strong text contrast.
- Use lime or green for completion and success where the current feature already does so.
- Progress tracks should remain visually subordinate to their values.
- Do not communicate status by color alone.

## Floating controls

- Use a white surface, dark border, offset shadow, and accessible label.
- Keep controls visible while scrolling without covering important content.
- Preserve the dashboard settings gear and Pomodoro floating timer clearances.

## Interaction states

Every interactive component should define or inherit:

- Resting state
- Hover state where pointing exists
- Active/pressed state
- Disabled state
- Loading state when asynchronous work occurs
- Visible keyboard focus state
- Responsive state
- Reduced-motion behavior where movement is used

## Change boundaries

Future UI work must reuse existing task, calendar, habit, Pomodoro, preference, and navigation behavior. A visual improvement must not create duplicate state, bypass persistence, or alter unrelated views.
