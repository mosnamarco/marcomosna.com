# Visual Ambience Design

## Goal

Give every route a subtle dotted canvas and distinctive, oversized corner framing without obscuring page content or adding a visual-effects dependency.

## Design

- Render a low-contrast dotted grid behind the page on every route.
- On pointer-capable devices, darken the dots within a soft 250px radius centered on the cursor. Keep the effect decorative and behind all content.
- Add thin, offset corner rules around the main content containers and at the viewport edges. Make each horizontal stroke longer than its vertical stroke.
- Keep the grid subtle on touch devices, where there is no cursor focus.
- Disable cursor-following decoration when reduced motion is requested.

## Implementation direction

Use CSS gradients and pseudo-elements for the grid, cursor highlight, and corner rules. Update pointer coordinates through a small, passive pointer-move handler and CSS custom properties; do not use canvas or add a package. Decoration must not intercept pointer events or affect document flow.

## Validation

Check all routes, narrow and wide layouts, pointer tracking, touch/no-pointer fallback, and reduced-motion behavior. Run the existing formatting, lint, and production build checks that cover the changes.
