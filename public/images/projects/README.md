# Project screenshots

Place project screenshots here when they are available. Use a 16:9 aspect ratio,
ideally 1280 × 720 pixels or larger, and export as WebP, PNG, or JPEG.
Do not include private client data, credentials, or personal information.

Suggested filenames:

- salesthread.webp
- morph.webp
- poptastic-booking.webp
- salesthread-app.webp
- initiate.webp
- poptastic-operations.webp

Files in this folder are publicly served at `/images/projects/<filename>`.

Project content currently lives in
[SelectedWork.tsx](../../../src/components/SelectedWork.tsx).
When an image is ready, add `image: { src: '/images/projects/salesthread.webp',
alt: 'SalesThread sales coaching dashboard' }` to its project entry.
Leave `image` omitted to display the existing placeholder.

[ProjectCard.tsx](../../../src/components/ProjectCard.tsx) is a reusable,
presentation-only component. It receives title, summary, contribution, image,
link, and technologies through props. A future backend can supply the same data
without changing the card layout. No backend or content editor is implemented yet.

The technology list is provisional; confirm it before publication.
