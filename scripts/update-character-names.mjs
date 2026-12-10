import { appendFile, readFile } from 'node:fs/promises';
import { characterNamesAppendix } from '../src/lib/character-names.js';
import { readStoryCatalog } from '../src/lib/story-catalog.js';

const path = 'config/character-names.txt';
const source = await readFile(path, 'utf8');
const { catalog } = await readStoryCatalog();
const speakers = catalog.chapters.flatMap((chapter) => chapter.speakers);
const appendix = characterNamesAppendix(source, speakers);
if (appendix) {
  await appendFile(path, appendix, 'utf8');
  console.log(`Appended new speaker names to ${path}.`);
} else {
  console.log('No new speaker names to append.');
}
