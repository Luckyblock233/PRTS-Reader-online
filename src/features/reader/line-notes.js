export const notesStorageKey = (snapshotId) => 'terra-source-notes-' + snapshotId;

export function readLineNotes(snapshotId) {
  const saved = JSON.parse(localStorage.getItem(notesStorageKey(snapshotId)) || '[]');
  return Array.isArray(saved) ? saved : [];
}

export function writeLineNotes(snapshotId, records) {
  localStorage.setItem(notesStorageKey(snapshotId), JSON.stringify(records));
}

export function createLineNote(chapter, line) {
  return {
    chapterId: chapter.id,
    index: line.index,
    sourceId: line.sourceId,
    pointer: line.pointer,
    member: chapter.member,
    sha256: chapter.sha256,
    quote: line.text,
    speaker: line.speaker,
    note: '',
    bookmark: false,
    updatedAt: new Date().toISOString(),
  };
}
