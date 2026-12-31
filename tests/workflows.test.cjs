const assert = require('node:assert/strict');
const test = require('node:test');
const model = require('../src/model.js');
const ranking = require('../src/ranking.js');
const sheets = require('../src/sheet-import.js');

test('version 2 backups open alongside dated all-time rankings in version 3', () => {
  const archive = model.readArchive(JSON.stringify({ schemaVersion: 2, years: [model.makeYear(2026)], templates: [] }));
  archive.allTime = model.makeAllTime();
  const sets = archive.allTime.boards.find(board => board.kind === 'event');
  model.savePick(sets, null, null, {
    title: 'Night Signal', note: '', context: 'Lantern Field', originYear: 2021, experiencedYear: 2023,
    genres: ['House', 'house', 'Disco'],
  }, { experienced: 'S' });
  assert.deepEqual(model.readArchive(JSON.stringify(archive)), archive);
  assert.deepEqual(sets.lists, { experienced: [{ id: 1, tier: 'S' }], origin: [] });
  assert.equal(sets.picks[0].originYear, 2021);
  assert.equal(sets.picks[0].experiencedYear, 2023);
  assert.deepEqual(sets.picks[0].genres, ['house', 'Disco']);
  assert.match(model.yearMarkdown(archive.allTime), /All-time ranking/);
});

test('reordering a filtered genre swaps only its ranking slots and keeps each annual list independent', () => {
  const board = model.makeYear(2026).boards[0];
  for (const [title, genre, originYear] of [
    ['New house', 'House', 2026], ['New folk', 'Folk', 2026], ['Old house', 'house', 2024], ['Other folk', 'Folk', 2022],
  ]) {
    model.savePick(board, 2026, null, { title, genres: [genre], originYear, note: '' },
      { experienced: 'A', ...(originYear === 2026 ? { origin: 'A' } : {}) });
  }
  const visible = model.filteredList(board, 'experienced', { genre: 'house', year: 2026 }).map(item => item.id);
  assert.deepEqual(visible, [1, 3]);
  model.reorderSubset(board, 'experienced', visible, [3, 1]);
  assert.deepEqual(board.lists.experienced.map(item => item.id), [3, 2, 1, 4]);
  assert.deepEqual(board.lists.origin.map(item => item.id), [1, 2]);
  assert.deepEqual(model.filteredList(board, 'experienced', { year: 2026, newOnly: true }).map(item => item.id), [2, 1]);
  assert.throws(() => model.reorderSubset(board, 'experienced', visible, [3, 3]), /visible picks changed/);
});

test('spreadsheet picks keep the experience and release years separate and identify consecutive events', () => {
  const films = sheets.candidates('Films\nTitle\tRelease year\tDirector\tGenres\tLast watched (Trakt)\tScore / 10\n'
    + 'Old Film\t1997\tA Director\tAction, Drama\t6/5/2026\t8.5\nNew Film\t2026\t\t\t\t\n', 2026, 'release', false);
  assert.deepEqual(films.rows.map(row => row.placements), [{ experienced: 'unranked' }, { origin: 'unranked' }]);
  assert.equal(films.rows[0].pick.rating, 8.5);
  assert.deepEqual(films.rows[0].pick.genres, ['Action', 'Drama']);
  const sets = sheets.candidates('Date,Event,Artist(s),Rating,Notes,Attendees\n'
    + '1/31/2026,Same Venue,Same Artist,9,Good,Friend\n2/1/2026,Same Venue,Same Artist,8,Also good,Friend\n'
    + '1/31/2026,Same Venue,Same Artist,9,Duplicate,Friend\n', 2026, 'event', false);
  assert.equal(sets.rows.length, 2);
  assert.equal(sets.repeated, 1);
  assert.deepEqual(sets.rows[0].placements, { experienced: 'unranked', origin: 'unranked' });
  assert.doesNotMatch(JSON.stringify(sets), /Friend/);
});

test('impossible sheet dates never qualify a list or trigger the blank-date assumption', () => {
  const csv = 'Title,Watched date,Release date\n' +
    'Impossible,2026-02-29,2026-13\n' +
    'Independent,4/31/2026,2026-03\n' +
    'Leap,2/29/2024,2026\n' +
    'Blank,,2026/02/28\n' +
    'Bad month,2026/00/01,2026-10-00';
  const preview = sheets.candidates(csv, 2026, 'release', true);
  assert.deepEqual(preview.rows.map(({ pick }) => pick.title), ['Independent', 'Leap', 'Blank']);
  assert.deepEqual(preview.rows.map(({ pick }) => pick.experiencedYear), [null, 2024, 2026]);
  assert.deepEqual(preview.rows[0].placements, { origin: 'unranked' });
  assert.equal(preview.skipped, 2);
  assert.equal(preview.invalidDates, 3);
});

test('an invalid event date cannot borrow the year from an unrelated experience', () => {
  const preview = sheets.candidates('Title,Set date,Event year\nShow,2026-04-30,2026-15', 2026, 'event', false);
  assert.deepEqual(preview.rows[0].placements, { experienced: 'unranked' });
  assert.equal(preview.invalidDates, 1);
});

test('playlist track rows become distinct album candidates and track dates do not imply listening', () => {
  const data = '\uFEFFTrack Name,Album Name,Album URI,Artist Name(s),Release Date\r\n'
    + 'Track A,"Album, One",spotify:album:aaa,Artist,2026-01-01\r\n'
    + 'Track B,"Album, One",spotify:album:aaa,Artist Featuring Other,2026-01-01\r\n'
    + 'Track C,Album Two,spotify:album:bbb,Other,2025-05-01';
  assert.equal(sheets.candidates(data, 2026, 'release', false).rows.length, 0);
  const preview = sheets.candidates(data, 2026, 'release', true);
  assert.deepEqual(preview.rows.map(row => row.pick.title), ['Album, One', 'Album Two']);
  assert.equal(preview.repeated, 1);
  assert.equal(preview.rows[0].pick.originYear, null);
  assert.deepEqual(preview.rows[0].placements, { experienced: 'unranked' });
});

test('spreadsheet replay keeps same-title releases separate and leaves ambiguous rows for review', () => {
  const board = model.makeYear(2026).boards[0];
  const data = 'Title,Director,Release year,Watched date,Score / 10\n'
    + 'The Signal,A Director,1999,2026-01-02,8\nThe Signal,A Director,2026,2026-01-02,7';
  const preview = sheets.candidates(data, 2026, 'release', false);
  assert.equal(preview.rows.length, 2);
  assert.equal(sheets.apply(board, 2026, preview.rows).added, 2);
  board.picks[0].note = 'Manual note';
  model.movePick(board, 'experienced', 1, null, 'S');
  const beforeReplay = structuredClone(board);
  assert.deepEqual(sheets.apply(board, 2026, preview.rows), { added: 0, linked: 0, existing: 2, conflict: 0 });
  assert.deepEqual(board, beforeReplay);
  const undated = sheets.candidates('Title,Director,Watched date\nThe Signal,A Director,2026-01-02', 2026, 'release', false);
  assert.equal(sheets.planPick(board, 2026, undated.rows[0]).status, 'conflict');
  assert.equal(sheets.apply(board, 2026, undated.rows).conflict, 1);
  assert.deepEqual(board, beforeReplay);
});

test('sheet import matches an album by Spotify ID and preserves the existing card', () => {
  const board = model.makeYear(2026).boards.find(board => board.name === 'Albums');
  const id = '0123456789012345678901';
  const data = 'Album,Artist,Release year,Listened date,Album URI\n'
    + `Source title,Artist,2026,2026-01-02,spotify:album:${id}`;
  const released = sheets.candidates(data.replace('2026-01-02', ''), 2026, 'release', false);
  sheets.apply(board, 2026, released.rows);
  const [pick] = board.picks;
  pick.title = 'My preferred title';
  pick.note = 'Keep this';
  const both = sheets.candidates(data, 2026, 'release', false);
  assert.equal(sheets.planPick(board, 2026, both.rows[0]).status, 'linked');
  assert.equal(sheets.apply(board, 2026, both.rows).linked, 1);
  assert.equal(board.picks.length, 1);
  assert.equal(board.picks[0].title, 'My preferred title');
  assert.equal(board.picks[0].note, 'Keep this');
  assert.equal(board.picks[0].experiencedYear, 2026);
  assert.equal(sheets.apply(board, 2026, both.rows).existing, 1);
});

test('artist handoffs import hip-hop and EDM rubric totals on their original scale', () => {
  const hipHop = sheets.candidates('Artist,Hip-Hop rubric total\nNorth Signal,8.25', null, 'experience', false);
  const edm = sheets.candidates('Artist Name,Genre,EDM rubric total\nSouth Signal,House,9.3', null, 'experience', false);
  assert.equal(hipHop.rows[0].pick.rating, 8.25);
  assert.equal(edm.rows[0].pick.rating, 9.3);
  assert.equal(edm.rows[0].pick.experiencedYear, null);
});

test('adding an import placement does not replace a different year recorded on a card', () => {
  const board = model.makeYear(2026).boards[0];
  const data = 'Title,Release year,Watched date\nThe Signal,2026,2025-03-10';
  sheets.apply(board, 2026, sheets.candidates(data, 2026, 'release', false).rows);
  const before = structuredClone(board);
  const newDate = sheets.candidates(data.replace('2025-03-10', '2026-01-05'), 2026, 'release', false);
  assert.equal(sheets.apply(board, 2026, newDate.rows).conflict, 1);
  assert.deepEqual(board, before);
});

test('face-off builds a fresh order, including undo after the final decision', () => {
  const start = [3, 1, 4, 2, 5];
  const game = ranking.faceOff(start);
  while (!game.complete) game.choose(game.pair[0] < game.pair[1]);
  const sorted = game.result();
  assert.deepEqual(sorted, [1, 2, 3, 4, 5]);
  game.undo();
  assert.equal(game.complete, false);
  game.choose(game.pair[0] < game.pair[1]);
  assert.deepEqual(game.result(), sorted);
  assert.deepEqual(start, [3, 1, 4, 2, 5]);
});

test('ballots share only selected page rankings and compare credits and event context as well as titles', () => {
  const page = model.makeYear(2026);
  const movies = page.boards[0];
  for (const credit of ['Director A', 'Director B']) {
    model.savePick(movies, 2026, null, { title: 'Same Title', credit, note: 'Private note', rating: 9 }, { experienced: 'A' });
  }
  const yourBallot = ranking.ballot(page, 'You');
  const text = JSON.stringify(yourBallot);
  assert.doesNotMatch(text, /Private note|rating|templates/);
  const friend = ranking.readBallot(text);
  friend.lists[0].entries.reverse();
  friend.lists[0].entries[0].credit = 'Different Director';
  const result = ranking.compare(yourBallot, friend);
  assert.deepEqual(result[0].overlap.map(entry => [entry.pick.credit, entry.yours, entry.theirs]), [['Director A', 1, 2]]);
});

test('ballot comparison does not assign arbitrary ranks to repeated titles on either side', () => {
  const ballot = titles => ({ lists: [{ board: 'Books', lens: 'experienced',
    entries: titles.map(title => ({ title, credit: '', context: '', tier: null })) }] });
  const repeated = ballot(['Harbor', 'Hill', ' HARBOR ']);
  const single = ballot(['Harbor', 'Hill']);
  for (const [a, b] of [[repeated, single], [single, repeated], [repeated, repeated]]) {
    const [list] = ranking.compare(a, b);
    assert.deepEqual(list.overlap.map(item => [item.pick.title, item.yours, item.theirs]), [['Hill', 2, 2]]);
    assert.deepEqual(list.ambiguous.map(item => item.title), ['Harbor']);
  }
  assert.deepEqual(ranking.compare(repeated, ballot(['Hill']))[0].ambiguous, []);
});

test('ballot download checks the encoded file size against the comparison limit', () => {
  const page = model.makeYear(2026);
  model.savePick(page.boards[0], 2026, null, { title: 'Ferry', note: '' }, { experienced: 'S' });
  const ballot = ranking.ballot(page, 'Reader');
  assert.deepEqual(ranking.readBallot(ranking.writeBallot(ballot)), ballot);
  const entry = { ...ballot.lists[0].entries[0], title: '海'.repeat(1800) };
  ballot.lists[0].entries = Array(800).fill(entry);
  assert.ok(JSON.stringify(ballot).length < ranking.maxBallotBytes);
  assert.throws(() => ranking.writeBallot(ballot), /4 MB/);
});

test('trip dates use the departure year, span months, and keep companions in backups', () => {
  const archive = model.readArchive(JSON.stringify({
    schemaVersion: 3, years: [model.makeYear(2026)], allTime: model.makeAllTime(), templates: [],
  }));
  const page = archive.years[0];
  const board = page.boards.find(model.isTripBoard);
  const fields = { title: 'A winter trip', context: 'The mountains', note: '', trip: {
    start: '2026-12-30', end: '2027-01-02', companions: ['Riley', 'riley', '  Sam '],
  } };
  const id = model.savePick(board, 2026, null, fields, { experienced: 'A' });
  assert.deepEqual(model.readArchive(JSON.stringify(archive)), archive);
  assert.equal(board.picks[0].experiencedYear, 2026);
  assert.equal(model.tripsOn(board.picks, '2027-01-01').length, 1);
  assert.equal(model.tripsOn(board.picks, '2027-01-03').length, 0);
  assert.equal(model.filteredList(board, 'experienced', { companion: 'sam' }).length, 1);
  assert.throws(() => model.savePick(board, 2026, id, {
    ...fields, trip: { ...fields.trip, end: '2026-12-01' },
  }, { experienced: 'A' }), /return date/);
  assert.throws(() => model.savePick(board, 2025, id, fields, { experienced: 'A' }), /experience year/);
  const ballot = JSON.stringify(ranking.ballot(page, 'Me'));
  assert.match(ballot, /mountains/);
  assert.doesNotMatch(ballot, /riley|Sam|2026-12-30/i);
  model.savePick(board, 2026, id, { ...fields, trip: null }, { experienced: 'A' });
  assert.equal(board.picks[0].trip, undefined);
});

test('album sections accept genre aliases and retain the current order across overlapping sections', () => {
  const board = model.makeYear(2026).boards.find(board => board.name === 'Albums');
  for (const [title, genres] of [['First', ['house', 'trap']], ['Second', ['Rap']], ['Third', []]]) {
    model.savePick(board, 2026, null, { title, note: '', genres }, { experienced: 'A' });
  }
  const ids = albumSection => model.filteredList(board, 'experienced', { albumSection }).map(item => item.id);
  assert.deepEqual(ids('Hip-Hop'), [1, 2]);
  assert.deepEqual(ids('Electronic'), [1]);
  board.picks[2].spotify = { playlists: [{ name: '2026 - Fav Albums - Other Genres' }] };
  assert.deepEqual(ids('Other'), [3]);
  assert.deepEqual(ids('Untagged'), [3]);
  assert.deepEqual(ids(''), [1, 2, 3]);
});

test('archive merge keeps existing cards, appends in each source order, and is repeatable', () => {
  const current = model.emptyArchive();
  const incoming = model.emptyArchive();
  for (const archive of [current, incoming]) archive.years.push(model.makeYear(2026));
  const a = current.years[0].boards[0];
  const b = incoming.years[0].boards[0];
  model.savePick(a, 2026, null, { title: 'Shared', note: 'Keep mine' }, { experienced: 'A' });
  model.savePick(b, 2026, null, { title: 'Shared', credit: 'Director', note: 'Other notes' }, { experienced: 'A' });
  model.savePick(b, 2026, null, { title: 'Another', note: '' }, { origin: 'B', experienced: 'A' });
  model.savePick(b, 2026, null, { title: 'New', note: '' }, { origin: 'A', experienced: 'A' });
  model.movePick(b, 'origin', 3, 2, null);
  const merged = model.mergeArchive(current, incoming);
  const board = merged.archive.years[0].boards[0];
  assert.deepEqual([merged.added, merged.existing, a.picks.length], [2, 1, 1]);
  assert.deepEqual(board.picks.map(pick => [pick.title, pick.note]), [['Shared', 'Keep mine'], ['Another', ''], ['New', '']]);
  assert.deepEqual(board.lists.origin.map(row => row.id), [3, 2]);
  assert.equal(model.mergeArchive(merged.archive, incoming).added, 0);
});

function albumArchive(ids) {
  const archive = model.emptyArchive();
  const year = model.makeYear(2026);
  archive.years.push(year);
  const board = year.boards.find(item => item.name === 'Albums');
  for (const album of ids) {
    const spotify = album ? { album, playlists: [] } : undefined;
    model.savePick(board, 2026, null, { title: 'Shared', credit: 'Artist', note: '', rating: 8, spotify },
      { experienced: 'A' });
  }
  return archive;
}

test('merge keeps distinct album editions and links only the exact edition on replay', () => {
  const first = 'a'.repeat(22);
  const second = 'b'.repeat(22);
  const current = albumArchive([first]);
  const incoming = albumArchive([second]);
  const albums = archive => archive.years[0].boards.find(item => item.name === 'Albums');
  const result = model.mergeArchive(current, incoming);
  assert.equal(result.added, 1);
  assert.deepEqual(albums(result.archive).picks.map(pick => pick.spotify.album), [first, second]);
  const playlist = { id: 'c'.repeat(22), name: 'Favorites' };
  albums(incoming).picks[0].spotify.playlists.push(playlist);
  const replay = model.mergeArchive(result.archive, incoming);
  assert.equal(replay.linked, 1);
  assert.deepEqual(albums(replay.archive).picks.map(pick => pick.spotify.playlists), [[], [playlist]]);
  assert.deepEqual(model.mergeArchive(replay.archive, incoming).archive, replay.archive);
});

test('ambiguous merge targets are reported separately from existing cards', () => {
  const current = albumArchive(['a'.repeat(22), 'b'.repeat(22)]);
  const result = model.mergeArchive(current, albumArchive([null]));
  assert.deepEqual(result.archive, current);
  assert.equal(result.existing, 0);
  assert.deepEqual(result.conflicts, [{ year: 2026, board: 'Albums', title: 'Shared', reason: 'Multiple matching cards' }]);
});

test('two editions cannot claim the same unlinked card in either input order', () => {
  const current = albumArchive([null]);
  const ids = ['a'.repeat(22), 'b'.repeat(22)];
  for (const order of [ids, [...ids].reverse()]) {
    const result = model.mergeArchive(current, albumArchive(order));
    assert.equal(result.conflicts.length, 2);
    assert.equal(result.linked, 0);
    assert.deepEqual(result.archive, current);
  }
});

test('provider IDs distinguish editions and a contradictory year requires review', () => {
  const book = (id, originYear) => {
    const archive = model.emptyArchive();
    const year = model.makeYear(2026);
    archive.years.push(year);
    const board = year.boards.find(item => item.name === 'Books');
    const mediaOrigin = { provider: 'goodreads', id, date: '2026-01-01', rating: 4 };
    model.savePick(board, 2026, null, { title: 'Pier', note: '', originYear, mediaOrigin }, { experienced: 'B' });
    return archive;
  };
  const current = book('1', 2020);
  assert.equal(model.mergeArchive(current, book('2', 2020)).added, 1);
  const conflict = model.mergeArchive(current, book('1', 2021));
  assert.equal(conflict.conflicts.length, 1);
  assert.deepEqual(conflict.archive, current);
});

test('Spotify links from a matching card enrich the archive without moving or retagging picks', () => {
  const current = model.emptyArchive();
  const incoming = model.emptyArchive();
  const id = '0123456789ABCDEFGHIJKL';
  for (const [archive, fields] of [[current, { note: 'Mine', genres: ['House'] }],
    [incoming, { note: 'Other', spotify: { album: id, playlists: [{ id, name: 'Favorites' }] } }]]) {
    const page = model.makeYear(2026);
    archive.years.push(page);
    const board = page.boards.find(b => b.name === 'Albums');
    model.savePick(board, 2026, null, { title: 'Shared Album', credit: 'Artist', ...fields }, { experienced: 'A' });
  }
  const result = model.mergeArchive(current, incoming);
  const [pick] = result.archive.years[0].boards.find(b => b.name === 'Albums').picks;
  assert.deepEqual([result.added, result.linked, pick.note, pick.genres, pick.spotify.album], [0, 1, 'Mine', ['House'], id]);
  assert.equal(model.mergeArchive(result.archive, incoming).linked, 0);
  const csv = 'Album,Artist,Album URI\nShared Album,Artist,spotify:album:' + id;
  assert.equal(sheets.candidates(csv, 2026, 'release', true).rows[0].pick.spotify.album, id);
});

test('IMDb release imports use Release Date and leave the watch year blank', () => {
  const media = require('../src/media-import.js');
  const csv = 'Const,Title,Title Type,Date Rated,Your Rating,Year,Release Date\n' +
    'tt1234567,Sample,Movie,2027-01-02,9,2025,2026-05-15\n';
  const data = media.candidates(csv, 'Movies', 2026, 'origin');
  const movies = model.makeYear(2026).boards[0];
  model.addImportedMedia(movies, 2026, data.rows, 'origin');
  assert.equal(movies.picks[0].originYear, 2026);
  assert.equal(movies.picks[0].experiencedYear, null);
  assert.equal(movies.lists.experienced.length, 0);
  assert.equal(movies.lists.origin.length, 1);
});

test('Album filters handle the cutoff, overrides and missing runtimes', () => {
  const board = model.makeYear(2026).boards.find(item => item.name === 'Albums');
  for (const [title, runtimeMinutes, releaseType] of [['Short', 29.99], ['Boundary', 30], ['Override', 23, 'album'], ['Unknown', null]]) {
    model.savePick(board, 2026, null, { title, note: '', runtimeMinutes, releaseType }, { experienced: 'A' });
  }
  const titles = releaseFilter => model.filteredList(board, 'experienced', { releaseFilter }).map(row => board.picks.find(pick => pick.id === row.id).title);
  const original = titles('');
  assert.deepEqual(titles('ep'), ['Short']);
  assert.deepEqual(titles('album'), original.filter(name => ['Boundary', 'Override'].includes(name)));
  assert.equal(original.length, 4);
  assert.deepEqual(titles(''), original);
});

test('annual comparison respects lenses, tiers, missing rankings and uncertain identities', () => {
  const current = structuredClone(require('../examples/reorder.json').years[0].boards[0]);
  const prior = structuredClone(current);
  assert.deepEqual(ranking.compareYears(current, prior, 'experienced').shared.map(row => row.movement), [0, 0]);
  prior.lists.experienced.reverse();
  assert.deepEqual(ranking.compareYears(current, prior, 'experienced').shared.map(row => row.movement), [1, -1]);
  prior.format = 'tiers';
  const tiered = structuredClone(prior);
  tiered.lists.experienced[0].tier = 'D';
  assert.deepEqual(ranking.compareYears(tiered, prior, 'experienced').shared.map(row => row.movement), [0, -3]);
  current.lists.experienced[1].tier = model.unranked;
  const diff = ranking.compareYears(current, prior, 'experienced');
  assert.equal(diff.shared[0].current, '#1');
  assert.equal(diff.shared[0].previous, 'S');
  assert.equal(diff.shared[0].movement, null);
  assert.equal(diff.previousOnly.length, 1);
  assert.equal(ranking.compareYears(current, prior, 'origin').shared.length, 0);
  prior.picks[0].originYear = 2001;
  assert.equal(ranking.compareYears(current, prior, 'experienced').uncertain.length, 1);
  prior.picks[0].originYear = null;
  prior.picks[0].mediaOrigin = { provider: 'imdb', id: 'tt1' };
  current.picks[0].mediaOrigin = { provider: 'imdb', id: 'tt2' };
  assert.equal(ranking.compareYears(current, prior, 'experienced').uncertain.length, 1);
  prior.picks.push({ ...current.picks[0], id: 3 });
  prior.lists.experienced.push({ id: 3, tier: 'A' });
  assert.equal(ranking.compareYears(current, prior, 'experienced').shared.length, 0);
});

test('ballot agreement uses absolute positions or tier steps and preserves shared order', () => {
  const matches = [{ yours: 2, theirs: 2 }, { yours: 1, theirs: 12 }, { yours: 6, theirs: 3 }];
  const original = structuredClone(matches);
  const analysis = ranking.agreement(matches);
  assert.equal(analysis.exact, 1);
  assert.deepEqual(analysis.gaps.map(item => item.gap), [11, 3, 0]);
  assert.deepEqual(matches, original);
  const tiers = ranking.agreement([{ yours: 'S', theirs: 'D' }, { yours: 'A', theirs: 'A' }]);
  assert.equal(tiers.unit, 'tier');
  assert.equal(tiers.exact, 1);
  assert.equal(tiers.gaps[0].gap, 4);
  assert.equal(ranking.agreement([{ yours: 1, theirs: 'S' }]), null);
  assert.equal(ranking.agreement([]), null);
});

test('group rankings average full positions, preserve ties and exclude uncertain or missing entries', () => {
  function person(titles, tiers = []) {
    return { year: 2026, lists: [{ board: 'Books', lens: 'experienced',
      entries: titles.map((title, i) => ({ title, credit: '', context: '', tier: tiers[i] ?? null })) }] };
  }
  const first = person(['One', 'Two', 'Three', 'Four', 'Four']);
  const next = person(['Two', 'One', 'Four', 'Only here']);
  const last = person(['Three', 'One', 'Two', 'Four']);
  const [result] = ranking.groupResults([first, next, last]);
  assert.deepEqual(result.standings.map(entry => entry.votes), [[1, 2, 2], [2, 1, 3]]);
  assert.equal(result.uncertain, 1);
  const [partial] = ranking.groupResults([first, next, last], true);
  assert.deepEqual(partial.standings.map(item => [item.rank, item.count, item.votes]), [
    [1, 3, [1, 2, 2]], [2, 3, [2, 1, 3]], [2, 2, [3, null, 1]],
  ]);
  assert.equal(partial.uncertain, 1);
  const [tiers] = ranking.groupResults([person(['X'], ['D']), person(['Y'], ['S']), person(['Y'], ['B'])], true);
  assert.deepEqual(tiers.standings.map(item => [item.sum, item.votes]), [[2, [null, 'S', 'B']]]);
  assert.deepEqual(ranking.groupResults([first, next])[0].standings.map(entry => entry.rank), [1, 1]);
  const tiered = person(['One', 'Two'], ['A', 'S']);
  assert.equal(ranking.groupResults([tiered, first])[0].incompatible, true);
  assert.equal(ranking.groupResults([tiered, person(['Two', 'One'], ['D', 'A'])])[0].standings[0].pick.title, 'One');
  assert.throws(() => ranking.groupResults([first, { ...next, year: null }]), /same year/);
  assert.throws(() => ranking.groupResults([first]), /at least two/);
  assert.deepEqual(ranking.groupResults([first, { ...next, lists: [{ ...next.lists[0], lens: 'origin' }] }]), []);
});

test('neighbor review starts at a selected slot and rolls back skips and adjacent moves', () => {
  const original = [1, 2, 3, 4];
  const review = ranking.neighborReview(original, 1);
  assert.deepEqual(review.pair, [2, 3]);
  review.decide(true);
  assert.deepEqual(review.pair, [2, 4]);
  review.decide(false);
  assert.equal(review.pair, null);
  review.undo();
  review.decide(true);
  assert.deepEqual(review.result(), [1, 3, 4, 2]);
  review.undo();
  review.undo();
  assert.deepEqual(review.result(), original);
  assert.equal(review.canUndo, false);
  assert.throws(() => ranking.neighborReview(original, 3), /pair/);
});

test('spreadsheet record warnings explain repeats, missing titles and eligible partial dates', () => {
  const csv = ['Export', 'Title,Year read,Release year,Status', '"One, Twice",2026,invalid,',
    '"One, Twice",2026,invalid,', ',2026,2025,', 'Later,2026,2024,backlog', 'Early,2022,2023,'].join('\n');
  const result = sheets.candidates(csv, 2026, 'release', false);
  assert.equal(result.rows[0].record, 3);
  assert.deepEqual(result.rows[0].placements, { experienced: model.unranked });
  assert.deepEqual(result.issues.map(row => row.record), [3, 4, 4, 5, 6, 7]);
  assert.deepEqual(result.issues.slice(2).map(row => row.reason), [
    'Repeated from record 3', 'Missing title', 'Pending status: backlog', 'No matching date for this year',
  ]);
  assert.equal(result.rows.length, 1);
  assert.equal(result.repeated, 1);
  assert.equal(result.skipped, 3);
});

test('a rejected sheet batch leaves earlier additions and new placements out of the live board', () => {
  const board = model.makeYear(2026).boards[0];
  model.savePick(board, 2026, null, { title: 'First', note: 'Keep', rating: 9 }, { experienced: 'S' });
  const before = structuredClone(board);
  const { rows } = sheets.candidates('Title,Release year\nFirst,2026\nSecond,2026\nThird,2026', 2026, 'release', false);
  rows[2].pick.rating = 99;
  assert.throws(() => sheets.apply(board, 2026, rows), /Invalid pick details/);
  assert.deepEqual(board, before);
  rows[2].pick.rating = 0;
  assert.deepEqual(sheets.apply(board, 2026, rows), { added: 2, linked: 1, existing: 0, conflict: 0 });
  assert.equal(board.picks[0].rating, 9);
  assert.equal(board.picks[2].rating, 0);
});

test('unsupported spreadsheet scores and tiers are explained before intake', () => {
  const { rows, issues } = sheets.candidates(
    'Title,Personal score,Tier\nA,12,Gold\nB,0,S\nC,4/5,Unranked', null, 'release', false);
  assert.deepEqual(issues.map(issue => issue.record), [2, 2, 4]);
  assert.match(issues[0].reason, /score/i);
  assert.match(issues[1].reason, /tier/i);
  assert.deepEqual(rows.map(row => row.pick.rating), [undefined, 0, undefined]);
  assert.deepEqual(rows.map(row => row.placements.experienced), [model.unranked, 'S', model.unranked]);
});

test('merging a sparse board can reuse free IDs below the largest safe integer', () => {
  const current = model.emptyArchive();
  const incoming = model.emptyArchive();
  for (const archive of [current, incoming]) {
    archive.allTime = model.makeAllTime();
    model.savePick(archive.allTime.boards[0], null, null,
      { title: archive === current ? 'Old' : 'New', note: '' }, { experienced: 'S' });
  }
  const board = current.allTime.boards[0];
  board.picks[0].id = board.lists.experienced[0].id = Number.MAX_SAFE_INTEGER;
  const result = model.mergeArchive(current, incoming);
  const saved = model.readArchive(JSON.stringify(result.archive));
  assert.deepEqual(saved.allTime.boards[0].lists.experienced.map(row => row.id), [Number.MAX_SAFE_INTEGER, 1]);
  assert.equal(model.mergeArchive(saved, incoming).added, 0);
});

test('ignoring ballot details neither changes the originals nor counts collapsed identities', () => {
  const entry = context => ({ title: 'Open Sky', credit: 'Guest', context, tier: null });
  const original = { year: 2026, lists: [{ board: 'Shows', lens: 'experienced', entries: [entry('Day'), entry('Night')] }] };
  const redacted = ranking.comparisonCopy(original, false, true);
  const other = { ...redacted, lists: [{ ...redacted.lists[0], entries: [entry('')] }] };
  assert.equal(ranking.compare(original, other)[0].overlap.length, 0);
  assert.equal(ranking.compare(redacted, other)[0].ambiguous.length, 1);
  assert.equal(ranking.groupResults([redacted, other])[0].standings.length, 0);
  assert.deepEqual(ranking.comparisonCopy(original, true, true).lists[0].entries[0], { ...entry(''), credit: '' });
  assert.deepEqual(original.lists[0].entries, [entry('Day'), entry('Night')]);
});

test('album imports classify full runtimes and ignore selected track lengths', () => {
  const data = 'Album,Artist,Album Runtime Minutes,Duration (ms)\nShort,A,29.99,120000\nLong,B,30,120000\nUnknown,C,,120000';
  const { rows } = sheets.candidates(data, 2026, 'release', true);
  assert.deepEqual(rows.map(row => model.releaseKind(row.pick)), ['ep', 'album', '']);
});

test('album merges fill missing runtime on exact ID and keep both orders and overrides', () => {
  const year = model.makeYear(2026);
  const board = year.boards.find(item => item.name === 'Albums');
  const spotify = { album: 'A'.repeat(22), playlists: [] };
  model.savePick(board, 2026, null, { title: 'Ferry', note: '', spotify, releaseType: 'ep' },
    { experienced: 'A', origin: 'S' });
  const archive = { ...model.emptyArchive(), years: [year] };
  const incoming = structuredClone(archive);
  const patch = incoming.years[0].boards.find(item => item.name === 'Albums').picks[0];
  patch.runtimeMinutes = 30;
  const merged = model.mergeArchive(archive, incoming);
  assert.equal(merged.linked, 1);
  const result = merged.archive.years[0].boards.find(item => item.name === 'Albums');
  assert.equal(result.picks[0].runtimeMinutes, 30);
  assert.equal(model.releaseKind(result.picks[0]), 'ep');
  assert.deepEqual(result.lists, board.lists);
  patch.runtimeMinutes = 44;
  assert.equal(model.mergeArchive(merged.archive, incoming).linked, 0);
});
