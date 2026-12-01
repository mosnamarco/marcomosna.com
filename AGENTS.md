# Project instructions

These rules apply throughout this repository.

## Authorization

- Do not write or modify code unless the user explicitly asks for implementation or changes.
- Do not run any Git commands unless the user has approved them or explicitly requested the relevant Git operation.
- When the user asks a question, answer it. Do not treat a question as permission to implement changes.

## Environment file access

- All files whose names match `.env*` are barred from being read, at any directory depth, except files named exactly `.env.example` under the sanitization rule below. A file mention or attachment alone does not grant permission to read other environment files.
- Whenever `.env.example` is added or changed, inspect and sanitize it before committing. Keep only clearly fake placeholders, empty secret values, and safe example URLs; remove real credentials, tokens, connection strings, and private deployment details. Review the staged version before committing. Reading or editing `.env.example` for this purpose is allowed; never populate it from other environment files.
- Do not open, search, parse, source, copy, or extract variable names or values from other environment files, even with intended redaction. Exclude `.env*` from all content searches and bulk file reads; inspect `.env.example` separately when sanitizing it.
- Do not bypass this restriction by inspecting process environments, logs, generated copies, or other outputs to recover their values. Never print or reproduce environment secrets.
- If troubleshooting requires environment information, ask the user for a non-secret description or sanitized diagnostic result instead.

## Versioning

- Only bump the project version in [package.json](./package.json) when preparing an explicitly authorized commit whose changes have passed the relevant verification checks, following the `MAJOR.MINOR.PATCH` rules in [README.md](./README.md). Do not bump for uncommitted work or when required checks fail or remain unrun.
- Increment **MAJOR** for breaking changes or major portfolio revisions, **MINOR** for new features or sections that preserve existing functionality, and **PATCH** for bug fixes or small content, styling, documentation, or project-instruction updates.
- Include one bump in the same verified commit as the changes, choosing the highest applicable level across that commit. Reset minor and patch to zero for a major bump, and patch to zero for a minor bump.
- If no project version exists yet, initialize it to `0.0.1` for the first verified patch commit. Keep any existing copies of the project version in sync, including lockfile metadata where present; do not change dependency versions.
- When a version is bumped, report the old and new versions and the verification performed. Version bumps do not authorize Git commands, commits, tags, or publishing.

## Reuse components before adding code

- Before implementing a feature, inspect the relevant code and existing components, styles, utilities, and dependencies. Reuse an existing solution when it meets the requirement.
- Check a component's callers before changing its props or behavior. Update affected callers and tests as part of the same change.
- Put reusable UI components in `src/components/`. Use focused, typed props for content and behavior rather than embedding page-specific data in reusable presentation components.
- Existing examples include `SectionDivider` for labeled section breaks and `ProjectCard` for project previews, links, technology icons, and descriptions. Use these for matching UI instead of duplicating their markup.
- Keep content data separate from presentation so future API data can supply the same props. Do not add a backend, fetch layer, schema framework, or content editor before it is requested.
- Extract shared patterns when there is a concrete reuse case. A small, one-off element can stay in its parent; do not create abstractions or configuration options for hypothetical future needs.
- Prefer existing dependencies and platform features. Do not add a package for behavior that a few clear lines can provide.

## Semantic HTML and accessibility

- Use native semantic elements first: headings for hierarchy, landmarks for page structure, anchors for navigation, buttons for actions, and native inputs for controls.
- Give interactive elements meaningful accessible names. Prefer visible text and associated `<label>` elements; use `aria-labelledby` or `aria-label` when native labeling is insufficient, including icon-only controls.
- Do not add `aria-label` to every element or duplicate native roles unnecessarily. Accessible names should match visible labels, and ARIA must not contradict native semantics.
- Group related form controls with `<fieldset>` and `<legend>`. Associate instructions and errors using `aria-describedby`; expose invalid, expanded, selected, and other relevant states accurately.
- Provide descriptive `alt` text for meaningful images. Use empty `alt` text for decorative images, and hide purely decorative icons from assistive technology when their meaning is already conveyed by text.
- Ensure keyboard operation, visible focus, logical focus order, readable contrast, and usable layouts on small screens. Do not make essential information or actions available only on hover.
- Announce important dynamic results with an appropriate status or live region without creating unnecessary repeated announcements.
- ARIA supports assistive technology; it is not a substitute for visible content, semantic structure, or search-engine crawlability, and does not guarantee indexing.

## Search engine optimization

Follow [Google's SEO Starter Guide](https://developers.google.com/search/docs/fundamentals/seo-starter-guide) when creating or changing public pages. Consult the current guide for decisions beyond these basics.

- Write useful, accurate, people-first content with descriptive headings and a clear structure. Avoid keyword stuffing and hidden SEO text.
- Give each public route an accurate, descriptive title and a concise, relevant meta description through the project's existing route metadata mechanism.
- Use descriptive URLs and real anchor links with meaningful link text. Ensure important content and its rendering resources are accessible to crawlers.
- Preserve server-rendered public content where supported by the existing framework. Do not require clicks, form submissions, or animations to reveal the only copy of important page content.
- Place meaningful images near relevant text, supply appropriate alternative text, and avoid unnecessarily large assets.
- Avoid duplicate pages and broken links. Use redirects or canonical URLs when duplicate URLs actually exist; do not introduce speculative SEO infrastructure.
- Check that intended public pages are not accidentally blocked from indexing. Never remove intentional privacy or staging restrictions merely to improve SEO.
- Do not promise rankings or indexing from these practices.

## Animation and interaction

- Use CSS transitions or keyframes for small, isolated visual effects, especially hover, focus, and decorative animations used by a single element.
- Use the installed Motion library (`motion/react`) for coordinated, multi-element, scroll-triggered, layout, or enter/exit animations. Do not install a second animation library or import from `framer-motion`.
- Reuse existing animation patterns. Do not introduce Motion for a simple effect CSS already handles clearly.
- Interaction state and animation are separate concerns: use React state for functional behavior such as linked sliders, form state, or changing recommendations. CSS-only animation does not replace application logic.
- Prefer animating transforms and opacity over properties that repeatedly trigger layout. Do not use scale transforms to resize a design when actual dimensions and spacing should change.
- Respect `prefers-reduced-motion` in CSS and use Motion's reduced-motion support. Keep content and controls usable when motion is reduced.
- Keep effects purposeful and brief. Preserve keyboard access, focus visibility, and readable content throughout animations.

## Verification

- Verify the behavior affected by the change. Add focused tests for non-trivial interaction logic, especially linked state, boundaries, and recommendation rules.
- Check responsive layouts and keyboard behavior for UI changes. Run relevant existing checks and report what was actually verified.
- Do not claim unrun checks passed. Clearly identify placeholders, disconnected backend features, and material limitations.

## **Post-Implementation Audit**

After completing an implementation, audit all changes for:

- **Requirements Compliance** — Verify that the implementation satisfies all requirements and acceptance criteria.
- **Functional Correctness** — Check business logic, edge cases, and unintended behavior.
- **Security** — Check authorization, input validation, data exposure, and vulnerabilities.
- **Data Integrity** — Check database constraints, transactions, race conditions, and duplicate operations.
- **Error Handling** — Verify failure scenarios, recovery mechanisms, and meaningful errors.
- **Performance** — Identify unnecessary queries, expensive operations, and resource inefficiencies.
- **Maintainability** — Check readability, separation of concerns, duplication, and unnecessary complexity.
- **Consistency** — Ensure adherence to existing architecture, conventions, and coding patterns.
- **Regression Risks** — Identify affected dependencies, existing features, and unintended changes.
- **Test Coverage** — Verify critical paths, edge cases, and failure scenarios.
- **Scope Compliance** — Ensure no unrelated changes, unnecessary abstractions, or undocumented assumptions.
- **Documentation** — Update affected documentation, API contracts, and configuration requirements.

### **Audit Rules**

- Review the complete diff and affected dependencies.
- Run relevant tests, linting, type checking, and builds.
- Classify findings as `Critical`, `High`, `Medium`, or `Low`.
- Resolve in-scope Critical and High findings, then re-audit affected changes.
- Report unresolved findings, risks, assumptions, and verification limitations.
- Do not introduce unrelated refactoring during remediation.
- Never claim verification without supporting evidence.

**Audit depth must be proportional to the complexity and risk of the implementation.** Small changes require focused audits; changes involving payments, authentication, databases, or public APIs require deeper audits.
