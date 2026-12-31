const assert = require('node:assert/strict');
const test = require('node:test');
const media = require('../src/media-import.js');
const model = require('../src/model.js');

const movieCsv = 'Const,Title,Title Type,Date Rated,Your Rating,Year,Release Date\n' +
  'tt1234567,Winter Ferry,Movie,2026-12-11,7,2026,2026-02-04';

for (const [first, second] of [['origin', 'experienced'], ['experienced', 'origin']]) {
  test(`IMDb ${first} then ${second} adds one unranked placement without changing the first`, () => {
    const page = model.makeYear(2026);
    const board = page.boards[0];
    const rows = lens => media.candidates(movieCsv, 'Movies', 2026, lens).rows;
    model.addImportedMedia(board, 2026, rows(first), first);
    board.lists[first][0].tier = 'S';
    Object.assign(board.picks[0], { note: 'Keep', rating: 9.5, title: 'My title' });
    const before = structuredClone(board.picks[0]);
    const incoming = rows(second);
    incoming[0].mediaOrigin.rating = 3;
    assert.deepEqual(model.addImportedMedia(board, 2026, incoming, second), [1]);
    assert.deepEqual(board.picks, [{ ...before, experiencedYear: 2026 }]);
    assert.deepEqual(board.lists[first], [{ id: 1, tier: 'S' }]);
    assert.deepEqual(board.lists[second], [{ id: 1, tier: 'unranked' }]);
    assert.deepEqual(model.addImportedMedia(board, 2026, incoming, second), []);
    const archive = { ...model.emptyArchive(), years: [page] };
    assert.deepEqual(model.readArchive(JSON.stringify(archive)), archive);
  });
}

test('conflicting years and duplicate IDs cannot add an IMDb placement', () => {
  const board = model.makeYear(2026).boards[0];
  const rows = media.candidates(movieCsv, 'Movies', 2026, 'origin').rows;
  model.addImportedMedia(board, 2026, rows, 'origin');
  board.picks[0].experiencedYear = 2025;
  assert.deepEqual(model.addImportedMedia(board, 2026, rows), []);
  board.picks[0].experiencedYear = null;
  board.picks.push({ ...board.picks[0], id: 2 });
  board.lists.origin.push({ id: 2, tier: 'B' });
  assert.deepEqual(model.addImportedMedia(board, 2026, rows), []);
  assert.deepEqual(board.lists.experienced, []);
});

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
    { provider: 'letterboxd', id: 'boxd.it/Example', date: '2026-12-30', rating: 3.5, loggedDate: '2027-01-01' },
    { provider: 'letterboxd', id: 'boxd.it/ExampleAgain', date: '2026-12-31', rating: null, loggedDate: '2026-12-30' },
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

const diary = 'Date,Name,Year,Letterboxd URI,Rating,Watched Date,Date Rated,Review Date\n' +
  '2026-12-15,Winter Ferry,2026,https://boxd.it/Boat,4.5,2026-12-10,2026-12-12,2026-12-14';

for (const [first, second] of [[movieCsv, diary], [diary, movieCsv]]) {
  test('reviewed movie links preserve both sources starting with ' + first.split(',')[0], () => {
    const page = model.makeYear(2026);
    const board = page.boards[0];
    const archive = { ...model.emptyArchive(), years: [page] };
    const rows = csv => media.candidates(csv, 'Movies', 2026).rows;
    model.addImportedMedia(board, 2026, rows(first));
    board.lists.experienced[0].tier = 'S';
    Object.assign(board.picks[0], { rating: 0, note: 'Keep', credit: 'Edited' });
    const before = structuredClone(archive);
    assert.equal(model.planImportedMedia(board, 2026, rows(second), 'experienced')[0].status, 'attach');
    assert.deepEqual(model.addImportedMedia(board, 2026, rows(second)), [1]);
    assert.deepEqual(board.picks, [{ ...before.years[0].boards[0].picks[0], secondOrigin: rows(second)[0].mediaOrigin }]);
    assert.deepEqual(model.addImportedMedia(board, 2026, rows(second)), []);
    const merged = model.mergeArchive(before, archive);
    assert.equal(merged.linked, 1);
    assert.deepEqual(merged.archive, archive);
    assert.equal(model.mergeArchive(merged.archive, archive).linked, 0);
    model.savePick(board, 2026, 1, { title: 'My edit', note: 'Keep', rating: 0, originYear: 2026 }, { experienced: 'S' });
    assert.deepEqual(model.readArchive(JSON.stringify(archive)), archive);
    assert.deepEqual(board.lists, before.years[0].boards[0].lists);
    const text = model.yearMarkdown(page);
    assert.match(text, /IMDb 7\/10 · rated 2026-12-11/);
    assert.match(text, /Letterboxd 4.5\/5 · watched 2026-12-10 · rated 2026-12-12 · reviewed 2026-12-14 · logged 2026-12-15/);
    board.picks[0].secondOrigin = board.picks[0].mediaOrigin;
    assert.throws(() => model.readArchive(JSON.stringify(archive)), /second source/);
  });
}

test('ambiguous movie titles and competing IDs cannot claim a saved pick', () => {
  const board = model.makeYear(2026).boards[0];
  const rows = media.candidates(diary, 'Movies', 2026).rows;
  model.addImportedMedia(board, 2026, media.candidates(movieCsv, 'Movies', 2026).rows);
  const other = structuredClone(rows[0]);
  other.mediaOrigin.id = 'boxd.it/Another';
  assert.deepEqual(model.addImportedMedia(board, 2026, [...rows, other]), []);
  board.picks.push({ ...board.picks[0], id: 2 });
  assert.deepEqual(model.addImportedMedia(board, 2026, rows), []);
  assert.match(model.mediaOriginLabel({ ...other.mediaOrigin, rating: null }), /no score imported/);
});

const filmsHeader = 'Title,Release year,IMDb ID,IMDb / 10,IMDb date rated,Letterboxd URL,Letterboxd / 5,Letterboxd date rated,Last watched (Letterboxd)';
const film = 'Winter Ferry,2026,tt1234567,8,2027-01-05,https://boxd.it/Boat,4.5,2026-12-14,';

test('Films ratings can cross years without adding placements, creating watches or overwriting edits', () => {
  const page = model.makeYear(2026);
  const board = page.boards[0];
  model.savePick(board, 2026, null, { title: 'Winter Ferry', note: 'Keep', rating: 0 }, { origin: 'A' });
  const rows = media.filmRatings(['Report', filmsHeader, film, 'Not on this board,2026'].join('\n'));
  const before = structuredClone(board);
  const plan = model.planFilmRatings(board, rows);
  assert.equal(plan.length, 1);
  assert.deepEqual(model.applyFilmRatings(board, plan), [1]);
  const { mediaOrigin, secondOrigin, ...rest } = board.picks[0];
  assert.deepEqual(rest, before.picks[0]);
  assert.deepEqual(board.lists, before.lists);
  assert.equal(model.mediaOriginLabel(mediaOrigin), 'IMDb 8/10 · rated 2027-01-05');
  assert.equal(model.mediaOriginLabel(secondOrigin), 'Letterboxd 4.5/5 · rated 2026-12-14');
  assert.deepEqual(model.planFilmRatings(board, rows), []);
  const archive = { ...model.emptyArchive(), years: [page] };
  assert.deepEqual(model.readArchive(JSON.stringify(archive)), archive);
  assert.throws(() => model.readArchive(JSON.stringify(archive).replace('2026-12-14', '2026-13-14')), /date/);
});

test('Films holds ambiguous matches, source collisions and repeated claims', () => {
  const board = model.makeYear(2026).boards[0];
  model.addImportedMedia(board, 2026, media.candidates(movieCsv, 'Movies', 2026).rows);
  const plan = (...lines) => model.planFilmRatings(board, media.filmRatings([filmsHeader, ...lines].join('\n')));
  assert.equal(plan(film, film)[0].status, 'hold');
  assert.equal(plan(film.replace('tt1234567', 'tt7654321'))[0].status, 'hold');
  assert.equal(plan(film, film.replace('Winter Ferry', 'Other'))[0].status, 'hold');
  assert.deepEqual(plan(film.replace('2026,tt', '2025,tt')), []);
  model.applyFilmRatings(board, plan(film));
  assert.equal(board.picks[0].mediaOrigin.rating, 7);
  assert.equal(board.picks[0].secondOrigin.rating, 4.5);
});

test('movie director review preserves joint credits and existing metadata on a second placement', () => {
  const csv = movieCsv.replace('Release Date', 'Release Date,Directors') + ',"Aster Gray, Sunny Pine"';
  const movie = media.candidates(csv, 'Movies', 2026).rows[0];
  assert.equal(movie.credit, 'Aster Gray, Sunny Pine');
  const board = model.makeYear(2026).boards[0];
  model.addImportedMedia(board, 2026, [movie]);
  board.picks[0].credit = 'My credit';
  const other = media.candidates(csv, 'Movies', 2026, 'origin').rows;
  model.addImportedMedia(board, 2026, other, 'origin');
  assert.equal(board.picks[0].credit, 'My credit');
  assert.equal(board.picks.length, 1);
  assert.equal(model.addImportedMedia(board, 2026, other, 'origin').length, 0);
  assert.throws(() => media.candidates(csv.replace('Directors', 'Directors,Directors'), 'Movies', 2026), /Duplicate/);
});
