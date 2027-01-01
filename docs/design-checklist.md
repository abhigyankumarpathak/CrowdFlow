# Design checklist

CrowdFlow follows the `apple-design` skill. This page goes through every item in the skill's Quick Reference table, says where it is applied or why it doesn't fit, and lists the checks run on 2026-12-31.

## Quick Reference

| Need | Where it is applied |
|---|---|
| Default UI spring, no overshoot | The view switch thumb slides in 320 ms with an ease-out curve and no bounce. Popovers, such as the catalog (Add to the venue), grow in 220 ms the same way. Both are CSS transitions, which start from the current on-screen value. |
| Momentum or flick spring | Doesn't fit yet. There are no sheets to flick away. Floor-plan objects deliberately settle onto the grid without momentum or bounce, because placing them needs precision (`CLAUDE.md`). |
| Gesture to spring velocity | Doesn't fit yet, for the same reason: nothing is thrown. It will apply if sheets are added. |
| Flick landing point | Doesn't fit yet. As above. |
| Interrupt cleanly | Every transition starts from where it is on screen. Playback never blocks input: jumping along the progress bar runs in short chunks between frames, and you can drag again or press Play at any moment. |
| Avoid a reversal "brick wall" | CSS transitions retarget from their current value, so switching views back and forth mid-slide doesn't jump. |
| Decide reverse or commit | Doesn't fit: no gesture ends in two possible states. |
| 1:1 drag | Moving an object on the floor plan uses Pointer Events with `setPointerCapture`, tracks the pointer exactly and keeps the offset from where it was grabbed (`src/editor/FloorPlan.jsx`). The progress bar tracks the pointer as it is dragged. |
| Feedback on pointer-down | Buttons, scenario cards, menu items and the view switch respond on press (a 3% scale and a darker fill). Picking an object on the plan selects it on pointer-down. The progress bar moves on press. |
| Rubber-band at boundaries | Dragging an object past the venue edge meets growing resistance instead of a hard stop, then settles inside. |
| Translucent chrome | The header on every screen is a translucent layer with blur; content scrolls under it. Only one such layer is ever stacked. It turns solid with reduced transparency or higher contrast. |
| Size-specific type tracking | Large headings use −0.022em (h1) and −0.012em (h2) with tight leading; big numbers use tight tracking; body text stays at 0. Sizes are in `rem`, so the layout grows with the browser's text size. |
| Reduced motion | Button and card press scaling, the view switch slide, popover growth, the brand mark's opening motion and the 3D camera easing all turn off with `prefers-reduced-motion`. Playback of the crowd itself is the simulation, not decoration, so it stays. |

## Checks run

| Check | How | Result |
|---|---|---|
| Keyboard only | Tabbed through the plans page and a plan; opened a plan with Enter | Focus moves in reading order (header, event, visitors, places) and every stop shows a focus ring. |
| Larger text | Browser text at 125% on a 390-pixel-wide screen | Text reflows; nothing is cut off and the page doesn't scroll sideways. |
| Phone-sized screen | 390 × 844 | Panels stack in one column; the progress bar and speed controls wrap. |
| Light and dark | `prefers-color-scheme` light and dark | Surfaces, text, tints and selected controls follow the system. The floor plan keeps its own colors, like a printed map. |
| Reduced motion | `prefers-reduced-motion: reduce` | The motion listed above is off. |
| Reduced transparency | `prefers-reduced-transparency: reduce` | The header is solid. |
| Higher contrast | `prefers-contrast: more` | The header is solid, and panels and buttons get darker borders. |

## States

- **Loading:** the brand mark with "Loading…" or "Loading plan…".
- **Empty:** the plans page explains that each example gives a working plan to change.
- **Offline:** after two seconds without a connection, a bar under the header says so. Changes are sent when the connection comes back.
- **Errors:** saving failures show "Not saved" with "Try saving again"; invalid fields explain themselves as you type; anything unexpected shows the error screen with a way back.
- **About the results:** at the foot of the results, it lists the main assumptions and says to follow the venue's rules and the fire code.
