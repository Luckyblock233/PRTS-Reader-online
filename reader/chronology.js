export const undatedStoryYear = 'undated';

export function indexStoryChronology(chapters, markers = []) {
  const chaptersById = new Map(chapters.map((chapter) => [chapter.id, chapter]));
  const dated = [];
  for (const marker of markers) {
    const chapter = chaptersById.get(marker.chapterId);
    if (
      !chapter ||
      !Number.isInteger(marker.index) ||
      marker.index < 0 ||
      marker.index >= chapter.lineCount
    )
      continue;
    if (
      !Number.isInteger(marker.year) ||
      !Number.isInteger(marker.endYear) ||
      marker.endYear < marker.year
    )
      continue;
    dated.push({ ...marker, chapter });
  }
  dated.sort(
    (a, b) => a.year - b.year || (a.month ?? 13) - (b.month ?? 13) || (a.day ?? 32) - (b.day ?? 32),
  );
  const years = [...new Set(dated.flatMap(({ year, endYear }) => [year, endYear]))].sort(
    (a, b) => a - b,
  );
  const datedChapters = new Set(dated.map(({ chapter }) => chapter.id));
  const undated = new Map();
  for (const chapter of chapters) {
    if (datedChapters.has(chapter.id)) continue;
    if (!undated.has(chapter.eventId)) undated.set(chapter.eventId, []);
    undated.get(chapter.eventId).push(chapter);
  }
  return { dated, years, undated };
}

export function chronologyYears(markers, filter) {
  const groups = new Map();
  if (filter === undatedStoryYear) return groups;
  const year = Number(filter);
  for (const marker of markers) {
    if (year && (year < marker.year || year > marker.endYear)) continue;
    const group = year || marker.year;
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group).push(marker);
  }
  return groups;
}
