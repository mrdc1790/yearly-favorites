const test = require('node:test');
const assert = require('node:assert/strict');
const model = require('../src/model.js');
const sheets = require('../src/sheet-import.js');
const ranking = require('../src/ranking.js');

function fixture() {
  const archive = model.emptyArchive();
  const year = model.makeYear(2026);
  archive.years.push(year);
  const board = year.boards[0];
  for (const [title, tier] of [['Amber', 'D'], ['Quartz', model.unranked], ['Ruby', 'S']]) {
    model.savePick(board, 2026, null, { title, note: 'Source note', rating: 9, originYear: 2026,
      ranking: { name: 'Chapters', entries: ['One', 'Two'] } }, { experienced: tier, origin: 'B' });
  }
  return { archive, board, year };
}

test('unranked placements are independent, excluded from voting and exported without a number', () => {
  const { board, year } = fixture();
  const cards = structuredClone(board.picks);
  const origin = structuredClone(board.lists.origin);
  assert.deepEqual(model.filteredList(board, 'experienced', { unrankedOnly: true }).map(p => p.id), [2]);
  assert.deepEqual(ranking.ballot(year, '').lists[0].entries.map(p => p.title), ['Amber', 'Ruby']);
  assert.match(model.yearMarkdown(year), /2\. \*\*Ruby\*\*[\s\S]*#### Unranked\s+- \*\*Quartz\*\*/);
  assert.throws(() => model.reorderSubset(board, 'experienced', [1, 2], [2, 1]));
  model.reorderSubset(board, 'experienced', [1, 3], [3, 1]);
  assert.deepEqual(board.lists.experienced.map(p => p.id), [3, 2, 1]);
  assert.ok(model.movePick(board, 'experienced', 2, null, null));
  assert.deepEqual(model.orderedList(board, 'experienced').map(p => p.id), [3, 1, 2]);
  assert.ok(model.movePick(board, 'experienced', 2, null, model.unranked));
  model.changeFormat(board, 'tiers');
  assert.ok(model.movePick(board, 'experienced', 2, null, 'D'));
  assert.ok(model.movePick(board, 'experienced', 2, null, model.unranked));
  model.changeFormat(board, 'ranked');
  assert.deepEqual(board.lists.experienced.map(item => item.tier), ['S', 'D', 'unranked']);
  assert.deepEqual(board.lists.origin, origin);
  assert.deepEqual(board.picks, cards);
});

test('legacy tiers survive load, explicit unranked placements merge and round-trip', () => {
  const { archive, board } = fixture();
  const read = data => model.readArchive(JSON.stringify(data));
  assert.deepEqual(read(archive), archive);
  const legacy = structuredClone(archive);
  legacy.schemaVersion = 6;
  assert.throws(() => read(legacy), /unknown pick/);
  legacy.years[0].boards[0].lists.experienced[1].tier = 'D';
  assert.deepEqual(read(legacy).years, legacy.years);
  const merged = model.mergeArchive(model.emptyArchive(), archive).archive;
  assert.deepEqual(read(merged), merged);
  assert.deepEqual(merged.years[0].boards[0].picks, board.picks);
  assert.deepEqual(model.orderedList(merged.years[0].boards[0], 'experienced').map(p => p.tier), ['D','S','unranked']);
  assert.deepEqual(model.mergeArchive(merged, legacy).archive, merged);
  board.lists.origin[1].tier = 'unknown';
  assert.throws(() => read(archive), /unknown pick/);
});

test('source scores stay independent of tier choice on spreadsheet and provider imports', () => {
  const year = model.makeYear(2026);
  const movies = year.boards[0];
  const rows = sheets.candidates('Title,Year watched,Score / 10,Tier\nFable,2026,10,\nRiver,2026,9,D\nLake,2026,7,S tier', 2026, 'release', false).rows;
  sheets.apply(movies, 2026, rows);
  assert.deepEqual(movies.lists.experienced.map(i => i.tier), ['unranked', 'D', 'S']);
  assert.deepEqual(movies.picks.map(p => p.rating), [10, 9, 7]);
  const books = year.boards.find(b => b.name === 'Books');
  const mediaOrigin = { provider: 'goodreads', id: '12345', rating: 5, date: '2026-01-01' };
  model.addImportedMedia(books, 2026, [{ title: 'Hills', mediaOrigin }]);
  assert.equal(books.lists.experienced[0].tier, model.unranked);
  model.movePick(books, 'experienced', 1, null, null);
  model.movePick(books, 'experienced', 1, null, model.unranked);
  assert.deepEqual(books.picks[0].mediaOrigin, mediaOrigin);
});

test('one historical snapshot previews raw evidence without assigning dates, ratings or ranks', () => {
  const headers = 'Title,Credit,source_id,page_or_region,source_row,category,rank_as_written,tie_or_tier,score_as_written,rubric_reference,date_as_written,date_precision,verified_date_or_range,candidate_id';
  const first = '"North, By Lantern",Artist,Demo,A,1,Movies,1,Tied,0/5,Legacy,December,day,2025-12-25,first';
  const second = 'East,Artist,Demo,A,4,Movies,1,Tied,4/5,Legacy,December,day,2025-12-25,second';
  const csv = [headers, first, second].join('\n');
  const read = text => sheets.candidates(text, null, 'release', false);
  const archive = model.emptyArchive();
  archive.allTime = model.makeAllTime();
  const board = archive.allTime.boards[0];
  model.savePick(board, null, null, { title: 'East', credit: 'Artist', note: 'Retain', rating: 9,
    experiencedYear: null, originYear: null }, { experienced: 'S' });
  const preserved = structuredClone(board.picks[0]);
  const { rows, snapshot } = read(csv);
  assert.equal(snapshot.category, 'Movies');
  assert.equal(rows[0].evidence.score_as_written, '0/5');
  assert.equal(rows[0].pick.title, 'North, By Lantern');
  assert.equal(sheets.apply(board, null, rows).added, 1);
  assert.deepEqual(board.picks[0], preserved);
  assert.equal(board.picks[1].experiencedYear, null);
  assert.equal(board.picks[1].rating, undefined);
  assert.equal(board.lists.experienced[1].tier, model.unranked);
  const baseline = JSON.stringify(archive);
  assert.equal(sheets.apply(board, null, read(csv).rows).existing, 2);
  assert.equal(JSON.stringify(archive), baseline);
  assert.deepEqual(model.readArchive(baseline), archive);
  assert.throws(() => sheets.candidates(csv, 2026, 'release', true), /All-time/);
  for (const altered of ['2025-02-29', '2025-12-24']) {
    assert.throws(() => read(csv.replace('2025-12-25', altered)), /snapshot/);
  }
  assert.throws(() => read(csv.replace('second', 'first')), /repeated/);
  assert.throws(() => read(csv.replace('Demo,A,4', 'Demo,A,1')), /repeated/);
  assert.throws(() => read(csv.replace('Title,Credit', 'Title,Tier')), /complete/);
});
