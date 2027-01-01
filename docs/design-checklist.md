# Design checklist

CrowdFlow follows the `apple-design` skill. This page goes through every item in the skill's Quick Reference table, says where it is applied or why it doesn't fit, and lists the checks run on 2026-12-31. The checks were run twice: after the first design pass, and again after the venue builder, Lifelike visitors, the layout search and the seven examples were added.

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
| Translucent chrome | The header on every screen is a translucent layer with blur; content scrolls under it. Only one such layer is ever stacked. It turns solid with reduced transparency or higher contrast. On phone-sized screens, where it wraps onto several rows, it scrolls away with the page instead of covering a third of the screen. |
| Size-specific type tracking | Large headings use −0.022em (h1) and −0.012em (h2) with tight leading; big numbers use tight tracking; body text stays at 0. Sizes are in `rem`, so the layout grows with the browser's text size. |
| Reduced motion | Button and card press scaling, the view switch slide, popover growth, the brand mark's opening motion and the 3D camera easing all turn off with `prefers-reduced-motion`. Playback of the crowd itself is the simulation, not decoration, so it stays. |

## Checks run

| Check | How | Result |
|---|---|---|
| Keyboard only | Tabbed through the plans page and a plan; opened a plan with Enter | Focus moves in reading order (header, event, visitors, places) and every stop shows a focus ring. |
| Keyboard, venue builder | Opened the catalog, chose an item, placed it, changed the colors, followed a person, all without a mouse | The catalog opens into its search field. Choosing an item moves focus to **Put one in a free spot**, which places it. Escape closes the catalog and **Size and look** and returns focus to the button that opened them. **Follow someone** picks a person in the venue, so following doesn't need a pointer. Objects move with the arrow keys and turn with R. Shaping a line by hand needs taps on the plan; the keyboard way is to let the line form on its own. |
| Names, contrast and target size | A script checked every control and every piece of text on the plans page, a plan, the catalog, **Size and look**, every setting opened, and the results, in light and dark, at 1280 and 390 pixels wide | Every control has a name. All text meets WCAG AA contrast (4.5:1, or 3:1 for large text). Every control is at least 24 × 24 pixels; the plan names on the plans page were 21 pixels tall and were fixed. |
| Narrowest screen | 320 pixels wide with text at 125% | Nothing scrolls sideways. The zoom buttons sit in a row under the floor plan, so they never hide a corner of the venue. |
| Larger text | Browser text at 125% on a 390-pixel-wide screen | Text reflows; nothing is cut off and the page doesn't scroll sideways. |
| Phone-sized screen | 390 × 844 | Panels stack in one column; the progress bar and speed controls wrap. |
| Light and dark | `prefers-color-scheme` light and dark | Surfaces, text, tints and selected controls follow the system. The floor plan keeps its own colors, like a printed map. |
| Reduced motion | `prefers-reduced-motion: reduce` | The motion listed above is off. |
| Reduced transparency | `prefers-reduced-transparency: reduce` | The header is solid. |
| Higher contrast | `prefers-contrast: more` | The header is solid, and panels and buttons get darker borders. |

## Less scrolling

- **Plan settings** are one panel with four tabs: Event, Visitors, Places and Paths. On wide screens it stays in view beside the venue and scrolls on its own. Problems in red show above the tabs, and the tab with the problem gets a red dot.
- **Visitor paths:** one visitor group is open at a time; the others read as one line ("Families · 40% · 7 stops"). Inside it, each stop is one line ("2. Food trucks or Food stand · 80% stop here") with ↑ and ↓ beside it, and opens for editing one at a time.
- **Behavior numbers** show one topic at a time, picked from a menu.
- **Results** have tabs: Summary, Charts, By place and Behavior. Tabs follow the usual keyboard pattern: arrow keys, Home and End move between them.

## States

- **Loading:** the brand mark with "Loading…" or "Loading plan…".
- **Empty:** the plans page explains that each example gives a working plan to change.
- **Offline:** two seconds after the browser goes offline, or the connection to the database drops, a bar under the header says so. Changes are sent when the connection comes back, and the save status says Saving… until they are.
- **Not found:** a plan that was deleted, or that needs another account, says so and offers Sign in and All plans. A view link that was turned off says so and links to CrowdFlow.
- **Long work:** comparing staffing and looking for a better layout show progress and can be stopped; the 3D view and the charts show a loading line while they download.
- **Errors:** saving failures show "Not saved" with "Try saving again"; invalid fields explain themselves as you type; anything unexpected shows the error screen with a way back.
- **About the results:** at the foot of the results, it lists the main assumptions (including that staff work without breaks, and that a shorter wait can mean more people gave up) and says to follow the venue's rules and the fire code. The printable summary carries the same note.
