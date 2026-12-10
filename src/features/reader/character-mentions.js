import { normalizeCharacterName } from '../../lib/character-names.js';
import { operatorForSpeaker } from '../operators/operator-library.js';

const singleHan = /^\p{Script=Han}$/u;
const wordCharacter = /[\p{L}\p{N}\p{M}_]/u;
const latinWordCharacter = /[\p{Script=Latin}\p{Script=Cyrillic}\p{N}\p{M}_]/u;

export function createCharacterMatcher(catalog) {
  const allowed = new Set(catalog.characterNames ?? []);
  const operators = catalog.operators ?? [];
  const targets = new Map();
  const speakers =
    catalog.speakersWithLines ?? catalog.chapters.flatMap((chapter) => chapter.speakers);
  for (const speaker of speakers) {
    const name = normalizeCharacterName(speaker);
    if (allowed.has(name) && (!targets.has(name) || speaker === name)) {
      targets.set(name, { speaker });
    }
  }
  for (const name of allowed) {
    const operator = operatorForSpeaker(operators, name);
    if (operator) targets.set(name, { ...targets.get(name), id: operator.id });
  }

  const namesByInitial = new Map();
  for (const [name, target] of targets) {
    const initial = name[0];
    if (!namesByInitial.has(initial)) namesByInitial.set(initial, []);
    namesByInitial.get(initial).push({
      name,
      target,
      startsLatinWord: latinWordCharacter.test(initial),
      endsLatinWord: latinWordCharacter.test(name.at(-1)),
    });
  }
  for (const candidates of namesByInitial.values()) {
    candidates.sort((left, right) => right.name.length - left.name.length);
  }
  const segmenter =
    typeof Intl.Segmenter === 'function' && new Intl.Segmenter('zh-CN', { granularity: 'word' });

  return function* findMentions(text, chapterSpeakers = []) {
    let words;
    for (let index = 0; index < text.length; index++) {
      const candidates = namesByInitial.get(text[index]);
      if (!candidates) continue;
      const before = text[index - 1] ?? '';
      const match = candidates.find(
        ({ name, startsLatinWord, endsLatinWord }) =>
          text.startsWith(name, index) &&
          (!startsLatinWord || !latinWordCharacter.test(before)) &&
          (!endsLatinWord || !latinWordCharacter.test(text[index + name.length] ?? '')),
      );
      if (!match) continue;
      const { name, target } = match;
      if (
        singleHan.test(name) &&
        (wordCharacter.test(before) || wordCharacter.test(text[index + name.length] ?? ''))
      ) {
        // In running prose, a single ideograph may be part of a word or another name.
        if (!segmenter || !chapterSpeakers.includes(name)) continue;
        words ??= segmenter.segment(text);
        if (words.containing(index)?.segment !== name) continue;
      }
      yield { index, name, target };
      index += name.length - 1;
    }
  };
}
