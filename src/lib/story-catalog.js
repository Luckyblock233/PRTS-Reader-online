import { readFile } from 'node:fs/promises';

export async function readStoryCatalog() {
  for (const directory of ['data/generated', 'reader/data']) {
    try {
      const catalog = JSON.parse(await readFile(`${directory}/catalog.json`, 'utf8'));
      return { catalog, directory };
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  }
  throw new Error('Story catalog is missing. Run npm run data:bootstrap.');
}
