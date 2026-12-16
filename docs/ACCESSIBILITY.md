# Planorama Accessibility Standards

Planorama targets WCAG 2.2 AA. This document defines the target and verification process. It does not claim that the entire application currently conforms.

## Contrast

- Normal text should meet a 4.5:1 contrast ratio.
- Large text should meet a 3:1 ratio.
- User-interface boundaries and focus indicators should remain distinguishable.
- Check muted labels, metadata, colored tiles, disabled controls, and calendar states against their actual backgrounds.
- Never use color as the only indication of completion, priority, selection, or error.

## Keyboard access

- Every action must be reachable by keyboard.
- Use semantic buttons, links, form controls, and headings.
- Preserve logical tab order.
- Keep dialogs, menus, drag-and-drop alternatives, and floating controls operable without a pointer.
- Do not remove the browser focus outline without providing an equally visible `:focus-visible` treatment.

## Focus-visible standard

Use a clear outline or equivalent high-contrast treatment that is not clipped by the component. The existing application commonly uses blue or yellow focus accents. New components should follow the surrounding context and preserve at least a 2px visible distinction.

## Touch targets and responsive readability

- Prefer approximately 44px minimum touch targets for primary interactive controls.
- Keep icon-only controls labelled with accessible names.
- Avoid text below a practical reading size for the task context.
- Test at narrow mobile widths without horizontal overflow.
- Keep fixed controls above mobile navigation and safe-area insets.

## Motion

- Respect `prefers-reduced-motion: reduce`.
- Avoid essential information being conveyed only through animation.
- Do not use rapid or repeating motion that distracts from task completion.
- Keep countdown interfaces quiet for assistive technology and avoid announcing every timer tick.

## Screen readers and semantics

- Give every meaningful image an accessible name or mark decorative images as hidden.
- Use headings in hierarchical order.
- Label progress indicators with their purpose and value where appropriate.
- Announce important asynchronous results through an appropriate live region without duplicating visible content.
- Ensure dialogs expose their title and purpose.
- Provide an accessible alternative for visual drag-and-drop interactions.

## Verification checklist

Before approving a UI change, verify:

- Keyboard-only navigation reaches all controls.
- Focus remains visible and does not become trapped unexpectedly.
- Screen-reader names describe actions and state.
- Contrast has been measured for new colors and states.
- Mobile touch targets are usable.
- No horizontal overflow exists at supported widths.
- Reduced-motion behavior works.
- Loading, disabled, error, empty, and completed states remain understandable.

Record unverified items as Needs Verification. Do not claim WCAG compliance based only on a successful build or visual inspection.
