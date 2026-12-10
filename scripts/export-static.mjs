import { readFile, writeFile, mkdir, rm } from 'node:fs/promises';
import { pinyin } from 'pinyin-pro';
import { parseCharacterNames } from '../src/lib/character-names.js';
import { createStoryArtworkResolver } from '../src/features/scenes/story-art.js';
import { readStoryCatalog } from '../src/lib/story-catalog.js';
const read = async (p) => JSON.parse(await readFile(p, 'utf8'));
const write = async (p, data) => writeFile(p, JSON.stringify(data));
// Export only public, reproducible content, never local notes or configuration.
const out = 'public/data';
const { catalog, directory: source } = await readStoryCatalog();
const lock = await read('config/data-source.json');
if (catalog.snapshot.id !== lock.sha256)
  throw Error('Data snapshot differs from config/data-source.json; run data:bootstrap');
await mkdir(`${out}/chapters`, { recursive: true });
await rm(`${out}/story-music.json`, { force: true });
const operators = catalog.operators ?? [];
const { dates: releaseDates } = await read('config/operator-release-dates.json');
const tagLabels = new Set(catalog.events.map(({ name }) => name).filter(Boolean));
if (operators.length) await mkdir(`${out}/operators`, { recursive: true });
for (const operator of operators) {
  if (!/^char_[0-9a-zA-Z_]+$/.test(operator.id)) throw Error('Invalid operator ID');
  const path = `operators/${operator.id}.json`;
  const profile = await read(`${source}/${path}`);
  if (
    profile.id !== operator.id ||
    profile.name !== operator.name ||
    Boolean(profile.archive.length) !== operator.hasArchive ||
    Boolean(profile.modules.length) !== operator.hasModules
  )
    throw Error(`Operator profile does not match catalog: ${operator.id}`);
  if (Object.hasOwn(releaseDates, operator.id)) operator.releaseDate = releaseDates[operator.id];
  for (const facet of ['professions', 'birthplaces', 'races']) {
    for (const label of operator[facet] ?? []) tagLabels.add(label);
  }
  await write(`${out}/${path}`, profile);
}
catalog.operatorTagInitials = Object.fromEntries(
  [...tagLabels].map((label) => {
    const initials = pinyin(label.normalize('NFKC'), { pattern: 'first', toneType: 'none' });
    return [label, initials.match(/[a-z0-9]/i)?.[0].toUpperCase() ?? ''];
  }),
);
const records = await read(`${source}/search.json`);
const speakersWithLines = new Set();
for (const { speaker, text } of records) {
  if (speaker && text.trim()) speakersWithLines.add(speaker);
}
catalog.speakersWithLines = [...speakersWithLines].sort();
catalog.characterNames = [
  ...parseCharacterNames(await readFile('config/character-names.txt', 'utf8')),
]
  .filter(([, enabled]) => enabled)
  .map(([name]) => name);
await write(`${out}/catalog.json`, catalog);

const coverSource = await read('config/story-cover-source.json');
const coverBase = `https://raw.githubusercontent.com/${coverSource.repo}/${coverSource.commit}/${coverSource.directory}/`;
const reviewCovers = new Map(
  coverSource.files.map((path) => [
    path.split('/').at(-1).slice(0, -4).toLowerCase(),
    coverBase + path,
  ]),
);
const reviewCover = (ref) => (typeof ref === 'string' ? reviewCovers.get(ref.toLowerCase()) : null);
const sceneArtwork = createStoryArtworkResolver(await read('config/scene-source.json'));
const readingEvents = new Map(
  catalog.events.map(({ id, name, type, raw }) => {
    const episode = type === 'MAINLINE' && /^main_(\d+)$/.exec(id);
    const cover =
      reviewCover(raw?.storyPicId) ??
      reviewCover(raw?.storyEntryPicId) ??
      (episode
        ? sceneArtwork({ kind: 'image', ref: `avg_ep${episode[1].padStart(2, '0')}` })
        : null);
    return [id, { name, cover }];
  }),
);
const recordIds = new Set(operators.flatMap(({ recordChapters }) => recordChapters ?? []));
await write(
  `${out}/reading-covers.json`,
  catalog.chapters
    .filter(({ id }) => !recordIds.has(id))
    .map(({ id, sha256, lineCount, eventId, refs, code, title, tag }) => {
      const event = readingEvents.get(eventId);
      const storyRef = refs.find((ref) => ref.eventId === eventId && ref.raw?.storyPic);
      const cover = reviewCover(storyRef?.raw.storyPic) ?? event?.cover;
      const chapterLabel = [event?.name !== title && event?.name, code, title, tag]
        .filter(Boolean)
        .join(' · ');
      return { id, sha256, lineCount, chapterLabel, cover };
    }),
);

for (const chapter of catalog.chapters) {
  await write(
    `${out}/chapters/${chapter.id}.json`,
    await read(`${source}/chapters/${chapter.id}.json`),
  );
}
// Compact tuples reduce transfer size and worker memory substantially.
const shards = [];
for (let i = 0; i < records.length; i += 20000) {
  const name = `search-${shards.length}.json`;
  await write(
    `${out}/${name}`,
    records.slice(i, i + 20000).map((r) => [r.chapter, r.index, r.speaker, r.text]),
  );
  shards.push(name);
}
await write(`${out}/search-manifest.json`, { snapshot: catalog.snapshot.id, shards });
await write('public/figure-source.json', await read('config/figure-source.json'));
console.log(
  `Exported ${catalog.chapters.length} chapters and ${records.length} searchable lines (${shards.length} shards).`,
);
