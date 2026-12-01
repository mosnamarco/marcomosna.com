export function getCurrentSection(
  sections: ReadonlyArray<{ id: string; top: number }>,
  scrollY: number,
  viewportHeight: number,
  pageHeight: number,
) {
  if (scrollY <= 0) return sections[0]?.id
  if (scrollY + viewportHeight >= pageHeight - 1) return sections.at(-1)?.id

  const threshold = scrollY + viewportHeight / 3
  for (let index = sections.length - 1; index >= 0; index--) {
    if (sections[index].top <= threshold) return sections[index].id
  }
}
