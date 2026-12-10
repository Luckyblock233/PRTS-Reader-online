import { appendFile, readFile } from 'node:fs/promises';
import { characterNamesAppendix } from '../reader/character-names.js';

const path = 'config/character-names.txt';
const source = await readFile(path, 'utf8');
const catalog = JSON.parse(await readFile('reader/data/catalog.json', 'utf8'));
const speakers = catalog.chapters.flatMap((chapter) => chapter.speakers);
const appendix = characterNamesAppendix(source, speakers);
if (appendix) {
  await appendFile(path, appendix, 'utf8');
  console.log(`Appended new speaker names to ${path}.`);
} else {
  console.log('No new speaker names to append.');
}
