export function createStoryCoverResolver(source, resolveArtwork, events) {
  const base = `https://raw.githubusercontent.com/${source.repo}/${source.commit}/${source.directory}/`;
  const reviewCovers = new Map(
    source.files.map((path) => [path.split('/').at(-1).slice(0, -4).toLowerCase(), base + path]),
  );
  const reviewCover = (ref) =>
    typeof ref === 'string' ? reviewCovers.get(ref.toLowerCase()) : null;
  const eventsById = new Map(
    events.map(({ id, name, type, raw }) => {
      const episode = type === 'MAINLINE' && /^main_(\d+)$/.exec(id);
      const roguelike = type === 'ROGUELIKE' && /^rogue_\d+$/.test(id);
      const cover =
        reviewCover(raw?.storyPicId) ??
        reviewCover(raw?.storyEntryPicId) ??
        (episode
          ? resolveArtwork({ kind: 'image', ref: `avg_ep${episode[1].padStart(2, '0')}` })
          : null) ??
        (roguelike ? resolveArtwork({ kind: 'image', ref: `pic_${id}_kv1` }) : null);
      return [id, { name, cover }];
    }),
  );

  return ({ eventId, refs }) => {
    const event = eventsById.get(eventId);
    const storyRef = refs.find((ref) => ref.eventId === eventId && ref.raw?.storyPic);
    return { eventName: event?.name, cover: reviewCover(storyRef?.raw.storyPic) ?? event?.cover };
  };
}
