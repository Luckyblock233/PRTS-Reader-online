import { sitePath } from '../src/lib/routes.js';

export const RECORD_READER_READY = 'terra:record-ready';
export const RECORD_READER_RETURN = 'terra:record-return';

export function operatorRecordChapters(operator, chapters) {
  return (operator?.recordChapters ?? []).map((id) => chapters.get(id)).filter(Boolean);
}

export function operatorRecordParts(chapter, operator, chapters) {
  return operatorRecordChapters(operator, chapters).filter((part) => part.title === chapter.title);
}

export function recordReaderUrl(chapterId, index, keyword) {
  const params = new URLSearchParams({ chapter: chapterId });
  if (Number.isInteger(index) && index >= 0) params.set('line', String(index));
  if (keyword) params.set('keyword', keyword);
  return `${sitePath('reader/record/')}#${params}`;
}

export function recordReaderRequest(hash) {
  const params = new URLSearchParams(hash.slice(1));
  const line = params.get('line');
  const index = line !== null && /^\d+$/.test(line) ? Number(line) : null;
  return {
    chapterId: params.get('chapter'),
    index: Number.isSafeInteger(index) ? index : null,
    keyword: params.get('keyword') ?? '',
  };
}
