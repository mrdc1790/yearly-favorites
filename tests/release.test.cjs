const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const test = require('node:test');
const { runInNewContext } = require('node:vm');
const model = require('../src/model.js');
const ranking = require('../src/ranking.js');
const sheets = require('../src/sheet-import.js');

const read = file => readFileSync(join(__dirname, '..', file), 'utf8');

test('the offline HTML bundles only the scripts and style approved by its content policy', () => {
  const html = read('index.html');
  const policy = html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)[1];
  const directives = new Map(policy.split('; ').map(line => {
    const [directive, ...sources] = line.split(' ');
    return [directive, sources];
  }));
  assert.deepEqual(directives.get('default-src'), ["'none'"]);
  assert.deepEqual(directives.get('form-action'), ["'none'"]);
  assert.deepEqual(directives.get('base-uri'), ["'none'"]);
  for (const [tag, directive, expectedCount] of [['script', 'script-src', 8], ['style', 'style-src', 1]]) {
    const blocks = [...html.matchAll(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, 'g'))];
    assert.equal(blocks.length, expectedCount);
    assert.deepEqual(directives.get(directive), blocks.map(([, content]) =>
      `'sha256-${createHash('sha256').update(content).digest('base64')}'`));
  }
  assert.doesNotMatch(html, /<(?:script|link|iframe|img)\b[^>]+(?:src|href)=/i);
});

test('fictional examples exercise the placement and sharing paths without source identifiers', () => {
  const archive = model.readArchive(runInNewContext(read('src/sample.js') + '\nJSON.stringify(exampleArchive())', { BoardModel: model }));
  const year = archive.years.find(page => page.year === 2026);
  const movies = year.boards.find(board => board.name === 'Movies');
  const oldMovie = movies.picks.find(pick => pick.originYear < year.year);
  assert.ok(movies.lists.experienced.some(row => row.id === oldMovie.id));
  assert.ok(!movies.lists.origin.some(row => row.id === oldMovie.id));
  const picks = [...archive.years, archive.allTime].flatMap(page => page.boards.flatMap(board => board.picks));
  assert.ok(picks.every(pick => !pick.spotify && !pick.mediaOrigin));

  const trips = year.boards.find(board => board.name === 'Vacations and trips');
  const [trip] = trips.picks;
  const ballot = ranking.readBallot(JSON.stringify(ranking.ballot(year, '')));
  const sharedTrip = ballot.lists.find(list => list.board === trips.name).entries[0];
  assert.deepEqual(sharedTrip, { title: trip.title, credit: '', context: trip.context, tier: null });
  assert.ok(model.yearMarkdown(year).includes(trip.trip.companions.join(', ')));

  const preview = sheets.candidates(read('examples/movies-2026.csv'), 2026, 'release', false);
  assert.deepEqual(preview.rows.map(row => row.placements),
    [{ experienced: 'unranked' }, { experienced: 'unranked', origin: 'unranked' }, { origin: 'unranked' }]);
});

test('the first-use files produce two opposite watches and no shared notes or releases', () => {
  const year = model.makeYear(2026);
  const movies = year.boards.find(board => board.name === 'Movies');
  const { rows } = sheets.candidates(read('examples/movies-2026.csv'), 2026, movies.kind, false);
  assert.equal(sheets.apply(movies, 2026, rows).added, 3);
  for (const { id } of [...movies.lists.experienced]) model.movePick(movies, 'experienced', id, null, 'A');
  const mine = ranking.ballot(year, '');
  assert.equal(mine.lists.length, 1);
  assert.equal(mine.lists[0].lens, 'experienced');
  assert.ok(mine.lists[0].entries.every(entry => !('note' in entry)));
  const guest = ranking.readBallot(read('examples/movies-friend.ballot.json'));
  assert.equal(guest.year, year.year);
  const comparisons = ranking.compare(mine, guest);
  assert.equal(comparisons.length, 1);
  assert.deepEqual(comparisons[0].overlap.map(item => [item.yours, item.theirs]), [[1, 2], [2, 1]]);
});
