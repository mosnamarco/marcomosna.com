# Visual Ambience Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Add a subtle cursor-reactive dotted background and oversized corner framing to every page.

**Architecture:** Add one decorative, pointer-transparent layer to the shared document shell. CSS renders a neutral dotted grid and a masked, darker copy of the dots; a small effect updates viewport pointer coordinates as CSS custom properties. Use CSS pseudo-elements for offset corner rules around the existing content containers and page edges, keeping the decoration out of document flow.

**Tech Stack:** React, TanStack Start, CSS gradients and pseudo-elements, existing npm scripts.

---

### Task 1: Add the shared dotted canvas and pointer focus

**Files:**

- Create: `src/components/DecorativeBackdrop.tsx`
- Modify: `src/routes/__root.tsx`
- Modify: `src/styles.css`

**Steps:**

1. Add a decorative component that renders a single `aria-hidden` element and installs a window `pointermove` listener in an effect. Update CSS custom properties with `clientX` and `clientY`, and remove the listener and properties during cleanup.
2. Mount the component once in the shared root document so it appears on homepage and policy routes.
3. Add a low-contrast repeating dot pattern and a second dot layer masked by a 250px radial gradient centered on the pointer coordinates. Keep the layer fixed to the viewport, behind content, and `pointer-events: none`.
4. Disable pointer tracking on devices that do not support hover/fine pointers and suppress the cursor-following layer under `prefers-reduced-motion: reduce`; retain a subtle static grid in both cases.
5. Run `npm run lint` and `npm run build`; resolve any issues introduced by the component or styles.

### Task 2: Frame page content and viewport edges

**Files:**

- Modify: `src/styles.css`

**Steps:**

1. Add four offset corner marks to `.home-hero`, `.selected-work`, `.contact-section`, and `.policy-page` using non-interactive pseudo-elements.
2. Add matching corner marks anchored to the viewport edges, using horizontal strokes longer than vertical strokes.
3. Keep the corner rules low contrast, outside content bounds, and hidden from assistive technology by using CSS-only decoration.
4. Check wide and narrow layouts to ensure the marks remain visible without covering text, clipping, or introducing horizontal scrolling. Adjust offsets at existing responsive breakpoints if needed.
5. Run `npm run lint`, `npm run check`, and `npm run build`.

### Task 3: Verify interaction and responsive behavior

**Files:**

- No new files.

**Steps:**

1. Run the application and inspect the homepage and both policy routes at desktop and mobile viewport sizes.
2. Move the pointer across the viewport and confirm the dot emphasis follows within a soft 250px radius.
3. Confirm touch/coarse-pointer fallback retains the static grid, reduced-motion preference disables cursor tracking, and the corner rules do not intercept interaction.
4. Report any browser-only visual checks separately from automated lint, formatting, and build results.
