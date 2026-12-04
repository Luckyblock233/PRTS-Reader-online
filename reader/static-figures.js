import { readData } from './static-data.js';

const missingFigure = { status: 'missing', message: '固定资源快照中未找到精确对应的立绘。' };

export function createFigureResolver(source, listing) {
  const [tree, ...files] = listing.trimEnd().split(/\r?\n/);
  if (tree !== source.directoryTree || !files.length) throw Error('立绘目录与资源快照不一致');
  const paths = new Map(files.map((file) => [file.toLowerCase(), file]));
  const root = `https://raw.githubusercontent.com/${source.repo}/${source.commit}/`;
  return (ref) => {
    if (typeof ref !== 'string' || !ref) return missingFigure;
    const name = ref + '.png';
    const [base, expression] = ref.split('#', 2);
    const folder = base.split('$', 1)[0];
    const candidates = [name, `${folder}/${name}`];
    if (expression && !ref.includes('$')) {
      candidates.push(`${folder}/${folder.replace(/_[^_]*$/, '')}_${expression}.png`);
      candidates.push(`${folder}/${folder}_${expression}.png`);
    }
    if (!ref.includes('#')) candidates.push(`${folder}/${folder}.png`);
    const path = candidates.map((file) => paths.get(file.toLowerCase())).find(Boolean);
    if (!path) return missingFigure;
    return {
      status: 'ready',
      url: root + `${source.directory}/${path}`.split('/').map(encodeURIComponent).join('/'),
    };
  };
}

let resolverPromise;
async function readFigurePaths() {
  const { default: url } = await import('../config/figure-paths.txt?url');
  const response = await fetch(url);
  if (!response.ok) throw Error('立绘目录暂不可用，请稍后重试');
  return response.text();
}

export async function resolveFigure(ref) {
  resolverPromise ??= Promise.all([readData('figure-source.json'), readFigurePaths()])
    .then(([source, listing]) => createFigureResolver(source, listing))
    .catch((error) => {
      resolverPromise = undefined;
      throw error;
    });
  return (await resolverPromise)(ref);
}
