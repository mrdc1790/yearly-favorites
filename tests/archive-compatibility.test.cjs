const assert = require('node:assert/strict');
const test = require('node:test');
const { readArchive } = require('../src/model.js');

// Use wire data independent of today's board constructors. The shared reader
// accepts these fields even when an older writer did not emit every one.
function backup(schemaVersion) {
  const layout = { name: 'Movies', kind: 'release', color: 'plum', format: 'ranked' };
  const board = {
    ...layout,
    picks: [
      { id: 4, title: 'Lighthouse', note: '', originYear: 2026, experiencedYear: 2026, rating: 0 },
      { id: 9, title: 'Cloud Pier', note: 'Rewatch', originYear: 2026, experiencedYear: 2026,
        rating: 8.25, mediaOrigin: { provider: 'letterboxd', id: 'boxd.it/Example', date: '2026-12-30', rating: 3.5 } },
    ],
    lists: {
      experienced: [{ id: 9, tier: 'A' }, { id: 4, tier: 'A' }],
      origin: [{ id: 4, tier: 'S' }, { id: 9, tier: schemaVersion === 7 ? 'unranked' : 'D' }],
    },
  };
  const data = {
    schemaVersion,
    years: [{ year: 2026, title: 'Fictional year', intro: '', boards: [board] }],
    templates: [{ name: 'Film year', boards: [layout] }],
  };
  if (schemaVersion >= 4) {
    const trip = { start: '2026-05-14', end: '2026-05-17', companions: ['River'] };
    data.years[0].boards.push({
      name: 'Trips', kind: 'experience', format: 'ranked', color: 'gold',
      picks: [{ id: 1, title: 'The coast', note: '', experiencedYear: 2026, originYear: null, trip }],
      lists: { experienced: [{ id: 1, tier: 'B' }], origin: [] },
    });
  }
  if (schemaVersion >= 5) {
    const spotify = { album: 'a'.repeat(22), playlists: [{ id: 'b'.repeat(22), name: 'Mix' }] };
    data.years[0].boards.push({
      name: 'Albums', kind: 'release', format: 'ranked', color: 'rose',
      picks: [{ id: 1, title: 'North', note: '', experiencedYear: 2026, originYear: null, spotify }],
      lists: { experienced: [{ id: 1, tier: 'A' }], origin: [] },
    });
  }
  if (schemaVersion >= 6) {
    board.picks[1].ranking = { name: 'Scenes', entries: ['Finale', 'Opening'] };
  }
  if (schemaVersion >= 3) {
    const lifetime = structuredClone(board);
    lifetime.lists.origin = [];
    lifetime.lists.experienced.reverse();
    data.allTime = { year: null, title: 'Lifetime', intro: '', boards: [lifetime] };
  }
  return data;
}

for (const version of [2, 3, 4, 5, 6, 7]) {
  test(`v${version} backup preserves independent order, tiers and ratings after v7 reopen`, () => {
    const input = backup(version);
    const expected = { allTime: null, ...input, schemaVersion: 7 };
    const opened = readArchive(JSON.stringify(input));
    assert.deepEqual(opened, expected);
    assert.deepEqual(readArchive(JSON.stringify(opened)), expected);
  });
}

test('a modern board cannot be relabeled as a legacy category or an unknown format', () => {
  const data = backup(7);
  assert.throws(() => readArchive(JSON.stringify({ ...data, schemaVersion: 1 })), /categories/);
  assert.throws(() => readArchive(JSON.stringify({ ...data, schemaVersion: 8 })), /Unsupported archive/);
});
