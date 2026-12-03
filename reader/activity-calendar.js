const beijingDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Shanghai',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function groupActivityReleases(events) {
  const dated = events.filter(
    ({ type, startTime }) =>
      (type === 'ACTIVITY' || type === 'MINI_ACTIVITY') &&
      Number.isSafeInteger(startTime) &&
      startTime > 0,
  );
  dated.sort((a, b) => b.startTime - a.startTime);

  const byYear = new Map();
  for (const event of dated) {
    const opened = new Date(event.startTime * 1000);
    if (!Number.isFinite(opened.getTime())) continue;
    const { year, month, day } = Object.fromEntries(
      beijingDate.formatToParts(opened).map(({ type, value }) => [type, value]),
    );
    // A millisecond timestamp from the game era lands beyond year 9999 if read as seconds.
    if (year.length !== 4) continue;
    if (!byYear.has(year)) byYear.set(year, []);
    byYear.get(year).push({ event, date: `${month}-${day}` });
  }
  return Array.from(byYear, ([year, events]) => ({ year, events }));
}
