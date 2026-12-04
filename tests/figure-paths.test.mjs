import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createFigureResolver } from '../reader/static-figures.js';

const config = (file) => readFileSync(new URL(`../config/${file}`, import.meta.url), 'utf8');
const source = JSON.parse(config('figure-source.json'));
const listing = config('figure-paths.txt');

test('the pinned directory resolves direct, legacy and modern portrait names', () => {
  const resolve = createFigureResolver(source, listing);
  const root = `https://raw.githubusercontent.com/${source.repo}/${source.commit}/${source.directory}/`;
  assert.equal(resolve('CHAR_101_SORA_SUMMER').url, root + 'char_101_sora_summer.png');
  assert.equal(resolve('char_002_amiya_1#2').url, root + 'char_002_amiya_1/char_002_amiya_2.png');
  assert.equal(
    resolve('avg_4065_judge_1#1$1').url,
    root + 'avg_4065_judge_1/avg_4065_judge_1%231%241.png',
  );
  assert.equal(resolve('avg_4065_judge_1#999$1').status, 'missing');
});

test('portrait paths must match the pinned directory tree', () => {
  assert.throws(() => createFigureResolver(source, 'unrelated\nother.png\n'), /资源快照/);
});
