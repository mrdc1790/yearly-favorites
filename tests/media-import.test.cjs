const assert = require('node:assert/strict');
const test = require('node:test');
const media = require('../src/media-import.js');
const model = require('../src/model.js');

test('IMDb keeps rating dates as evidence and filters type, year, and duplicates', () => {
  const csv = '\uFEFFConst,Title,Title Type,Date Rated,Your Rating,Year\r\n' +
    'tt1000001,"Movie, part two",Movie,2026-11-03,8,2024\r\n' +
    'tt1000001,Repeated,Movie,2026-11-03,8,2024\r\n' +
    'tt1000002,Series,TV Series,2026-11-03,7,2025\r\n' +
    'tt1000003,Old rating,Movie,2025-12-31,9,2020\r\n';
  const preview = media.candidates(csv, 'Movies', 2026);
  assert.equal(preview.rows[0].title, 'Movie, part two');
  assert.equal(preview.rows[0].mediaOrigin.date, '2026-11-03');
  assert.equal(preview.repeated, 1);
  assert.equal(preview.wrongType, 1);
  assert.equal(preview.outsideYear, 1);
  assert.equal(media.candidates(csv, 'TV shows', 2026).rows[0].title, 'Series');

  const archive = model.emptyArchive();
  const year = model.makeYear(2026);
  archive.years.push(year);
  const board = year.boards[0];
  model.savePick(board, 2026, null, { title: 'Movie, part two', note: 'Manual entry' }, { experienced: 'A' });
  assert.equal(model.addImportedMedia(board, 2026, preview.rows).length, 1);
  assert.equal(model.addImportedMedia(board, 2026, preview.rows).length, 0);
  assert.equal(board.picks[0].note, 'Manual entry');
  const restored = model.readArchive(JSON.stringify(archive));
  assert.equal(restored.years[0].boards[0].picks[1].mediaOrigin.id, 'tt1000001');
  assert.match(model.yearMarkdown(year), /IMDb 8\/10 · rated 2026-11-03/);
});

test('Goodreads uses Date Read and keeps missing dates and ratings distinct', () => {
  const csv = 'Book Id,Title,Date Read,My Rating,Year Published\n' +
    '1,Read book,2026/12/01,0,2001\n2,Unknown date,,5,2003\n3,Future,2027/01/01,4,2022\n';
  const result = media.candidates(csv, 'Books', 2026);
  assert.deepEqual(result.rows, [{ title: 'Read book', originYear: 2001,
    mediaOrigin: { provider: 'goodreads', id: '1', date: '2026-12-01', rating: null } }]);
  assert.equal(result.missingDate, 1);
  assert.equal(result.outsideYear, 1);
  assert.throws(() => media.candidates('Title\nOnly a title', 'Books', 2026), /Missing CSV column/);
});

test('Letterboxd uses Watched Date and preserves half-star ratings through archive reload', () => {
  const csv = 'Date,Name,Year,Letterboxd URI,Rating,Rewatch,Tags,Watched Date\n' +
    '2027-01-01,Watched earlier,2025,https://boxd.it/Example,3.5,,,2026-12-30\n' +
    '2026-12-30,Watched twice,2025,https://boxd.it/ExampleAgain,,Yes,,2026-12-31\n' +
    '2026-12-30,No watch date,2025,https://boxd.it/Missing,4,,,\n' +
    '2026-12-30,Invalid link,2025,https://example.org/film/1,4,,,2026-12-30\n';
  const preview = media.candidates(csv, 'Movies', 2026);
  assert.deepEqual(preview.rows.map(row => row.mediaOrigin), [
    { provider: 'letterboxd', id: 'boxd.it/Example', date: '2026-12-30', rating: 3.5 },
    { provider: 'letterboxd', id: 'boxd.it/ExampleAgain', date: '2026-12-31', rating: null },
  ]);
  assert.equal(preview.missingDate, 1);
  assert.equal(preview.invalid, 1);
  assert.throws(() => media.candidates('Date,Name,Year,Letterboxd URI,Rating\n', 'Movies', 2026), /Watched Date/);
  const archive = model.emptyArchive();
  const year = model.makeYear(2026);
  archive.years.push(year);
  assert.equal(model.addImportedMedia(year.boards[0], 2026, preview.rows).length, 2);
  assert.equal(model.addImportedMedia(year.boards[0], 2026, preview.rows).length, 0);
  const restored = model.readArchive(JSON.stringify(archive));
  assert.match(model.yearMarkdown(restored.years[0]), /Letterboxd 3\.5\/5 · watched 2026-12-30/);
});
