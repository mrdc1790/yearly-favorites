const assert = require('node:assert/strict');
const test = require('node:test');
const model = require('../src/model.js');

const seedPick = (title, originYear = null) => ({ title, note: `Remember ${title}.`, originYear });
const roundTrip = archive => model.readArchive(JSON.stringify(archive));

test('compact annual events require identical dates, membership, tiers and order', () => {
  const archive = model.emptyArchive();
  const year = model.makeYear(2027);
  archive.years.push(year);
  const board = year.boards.find(item => item.name === 'Live sets');
  assert.equal(model.sameEventLists(board, 2027), false);
  for (const tier of ['A', 'A', model.unranked]) {
    model.savePick(board, 2027, null, seedPick('Set'), { experienced: tier, origin: tier });
  }
  assert.equal(model.sameEventLists(board, 2027), true);
  assert.equal(model.sameEventLists(board, null), false);
  assert.equal(model.sameEventLists({ ...board, kind: 'release' }, 2027), false);
  [board.lists.origin[0], board.lists.origin[1]] = [board.lists.origin[1], board.lists.origin[0]];
  assert.equal(model.sameEventLists(board, 2027), false);
  board.lists.origin = structuredClone(board.lists.experienced);
  board.format = 'tiers';
  board.lists.origin[0].tier = 'B';
  assert.equal(model.sameEventLists(board, 2027), false);
  board.lists.origin[0].tier = 'A';
  assert.equal(model.sameEventLists(board, 2027), true);
  board.lists.origin.pop();
  assert.equal(model.sameEventLists(board, 2027), false);
  board.picks[2].originYear = 2025;
  assert.equal(model.sameEventLists(board, 2027), false);
  assert.deepEqual(roundTrip(archive), archive);
});

test('old backups migrate in order and preserve unknown source years and draft notes', () => {
  const legacy = { schemaVersion: 1, years: [{
    year: 2026,
    title: 'My year',
    intro: 'A note for later',
    categories: [{ name: 'Movies', entries: [{ title: 'First', note: 'Remember this.' }, { title: '', note: 'Unfinished draft' }] },
      { name: 'Restaurants', entries: [{ title: 'Old place', note: '' }] }],
  }] };
  const archive = roundTrip(legacy);
  const year = archive.years[0];
  const [movies, restaurants] = year.boards;
  assert.equal(archive.schemaVersion, 7);
  assert.deepEqual(archive.templates, []);
  assert.deepEqual([year.title, year.intro], ['My year', 'A note for later']);
  assert.deepEqual(movies.lists, {
    experienced: [{ id: 1, tier: 'A' }, { id: 2, tier: 'A' }], origin: [],
  });
  assert.deepEqual(movies.picks.map(pick => [pick.title, pick.note, pick.originYear]),
    [['First', 'Remember this.', null], ['', 'Unfinished draft', null]]);
  assert.equal(movies.kind, 'release');
  assert.equal(restaurants.kind, 'experience');
  assert.deepEqual(roundTrip(archive), archive);
});

test('a ranking inside a card survives backup and ordinary edits without moving the card', () => {
  const archive = roundTrip({ schemaVersion: 5, years: [model.makeYear(2026)], templates: [] });
  const page = archive.years[0];
  const board = page.boards.find(item => item.name === 'TV shows');
  const placements = { experienced: 'S', origin: 'B' };
  const id = model.savePick(board, page.year, null, seedPick('Second Ferry', 2026), placements);
  const orders = structuredClone(board.lists);
  const ranking = { name: 'Seasons', entries: ['Season 2', 'Season 1'] };
  model.savePick(board, page.year, id, { ...seedPick('Second Ferry', 2026), ranking }, placements);
  model.savePick(board, page.year, id, seedPick('The Second Ferry', 2026), placements);
  assert.deepEqual(board.lists, orders);
  assert.deepEqual(board.picks[0].ranking, ranking);
  assert.deepEqual(roundTrip(archive), archive);
  assert.match(model.yearMarkdown(page), /\*\*Seasons\*\*\n\n +1\. Season 2\n +2\. Season 1/);

  const saved = structuredClone(board);
  assert.throws(() => model.savePick(board, page.year, id, {
    ...seedPick('The Second Ferry', 2026),
    ranking: { name: 'Seasons', entries: ['Season 1', ' season 1 '] },
  }, placements), /distinct titles/);
  assert.deepEqual(board, saved);
  model.savePick(board, page.year, id, { ...seedPick('The Second Ferry', 2026), ranking: null }, placements);
  assert.equal(board.picks[0].ranking, undefined);
  assert.deepEqual(board.lists, orders);
});

test('a shared pick retains independent order, dates and tier placements', () => {
  const archive = model.emptyArchive();
  const year = model.makeYear(2026);
  archive.years.push(year);
  const board = year.boards[0];
  const old = model.savePick(board, 2026, null, seedPick('Old favorite', 1994), { experienced: 'A' });
  const both = model.savePick(board, 2026, null, seedPick('This year\'s favorite'), { experienced: 'A', origin: 'B' });
  const onlyNew = model.savePick(board, 2026, null, seedPick('Another release'), { origin: 'A' });
  assert.equal(model.movePick(board, 'origin', onlyNew, both, null), true);
  assert.deepEqual(board.lists.experienced.map(item => item.id), [old, both]);
  assert.deepEqual(board.lists.origin.map(item => item.id), [onlyNew, both]);
  assert.equal(board.picks[1].originYear, 2026);
  assert.equal(board.picks[1].experiencedYear, 2026);

  const before = structuredClone(board);
  assert.throws(() => model.savePick(board, 2026, old, seedPick('Old favorite', 1994), { origin: 'A' }), /its year needs to be 2026/);
  assert.deepEqual(board, before);
  model.changeFormat(board, 'tiers');
  assert.equal(model.movePick(board, 'experienced', both, null, 'S'), true);
  assert.deepEqual(model.orderedList(board, 'experienced').map(item => item.id), [both, old]);
  assert.equal(board.lists.origin.find(item => item.id === both).tier, 'B');
  model.changeFormat(board, 'ranked');
  assert.deepEqual(board.lists.experienced.map(item => item.id), [both, old]);
  assert.deepEqual(roundTrip(archive), archive);
  model.removePick(board, both);
  assert.deepEqual(board.picks.map(pick => pick.id), [old, onlyNew]);
  assert.deepEqual(board.lists.experienced.map(item => item.id), [old]);
  assert.deepEqual(board.lists.origin.map(item => item.id), [onlyNew]);
  assert.deepEqual(roundTrip(archive), archive);
});

test('archive validation rejects dangling placements and invalid dates before replacement', () => {
  const archive = model.emptyArchive();
  const year = model.makeYear(2026);
  archive.years.push(year);
  const board = year.boards[0];
  const id = model.savePick(board, 2026, null, seedPick('One pick', 2026), { experienced: 'A', origin: 'A' });
  for (const corrupt of [
    input => { input.picks[0].originYear = 1994; },
    input => { input.lists.experienced[0].id = id + 1; },
    input => { input.lists.experienced.push({ id, tier: 'A' }); },
    input => { input.lists = { experienced: [], origin: [] }; },
  ]) {
    const invalid = structuredClone(archive);
    corrupt(invalid.years[0].boards[0]);
    assert.throws(() => roundTrip(invalid), /ranking|missing from both rankings/);
  }
  assert.deepEqual(roundTrip(archive), archive);
});

test('template export and import keep only layout and create detached empty boards', () => {
  const year = model.makeYear(2026);
  year.title = 'Secret year title';
  year.intro = 'Secret introduction';
  const movies = year.boards[0];
  movies.name = 'Films';
  movies.color = 'gold';
  model.changeFormat(movies, 'tiers');
  model.savePick(movies, 2026, null, seedPick('Secret entry', 1994), { experienced: 'S' });
  const file = model.writeTemplate(model.templateFromYear(year, 'My layout'));
  assert.doesNotMatch(file, /Secret|2026|1994/);
  const payload = JSON.parse(file);
  payload.boards[0].picks = [{ title: 'Also confidential' }];
  assert.throws(() => roundTrip(payload), /This is a template/);
  const imported = model.readTemplate(JSON.stringify(payload));
  assert.deepEqual(imported.boards[0], { name: 'Films', color: 'gold', kind: 'release', format: 'tiers' });
  const next = model.makeYear(2024, imported);
  assert.deepEqual(next.boards[0].picks, []);
  assert.deepEqual(next.boards[0].lists, { experienced: [], origin: [] });
  next.boards[0].color = 'orange';
  assert.equal(imported.boards[0].color, 'gold');
  assert.equal(movies.color, 'gold');
});

test('Markdown notes stay aligned with two-digit ranks and preserve literal entities', () => {
  const year = model.makeYear(2026);
  const board = year.boards[0];
  for (let rank = 1; rank < 10; rank++) {
    model.savePick(board, 2026, null, seedPick('Pick ' + rank), { experienced: 'A' });
  }
  model.savePick(board, 2026, null, {
    title: 'Tenth',
    note: 'Literal &copy;\nSecond line',
  }, { experienced: 'A' });

  const markdown = model.yearMarkdown(year);
  assert.match(markdown, /^10\. \*\*Tenth\*\* \(Experienced 2026\)\n {4}Literal \\&copy;\n {4}Second line$/m);
});

test('TV scores validate, round trip, and keep provisional and unfinished scores', () => {
  const archive = model.emptyArchive();
  const year = model.makeYear(2026);
  archive.years.push(year);
  const board = year.boards.find(item => item.name === 'TV shows');
  const ratings = {story: 5, characters: 4, payoff: 4, originality: 3, craft: 2, provisional: true};
  const id = model.savePick(board, 2026, null, {...seedPick('Fictional Series'), tvScores: ratings}, {experienced: 'A'});
  assert.equal(model.tvScore(ratings), 7.9);
  assert.match(model.yearMarkdown(year), /TV score 7.90\/10 · Provisional/);
  assert.deepEqual(roundTrip(archive), archive);
  assert.throws(() => model.savePick(board, 2026, id, {...seedPick('Fictional Series'), tvScores: {...ratings, story: 3.5}},
    {experienced: 'A'}), /whole numbers/);
  const partial = {...ratings, story: null};
  model.savePick(board, 2026, id, {...seedPick('Fictional Series'), tvScores: partial}, {experienced: 'A'});
  assert.equal(model.tvScore(partial), null);
  assert.equal(roundTrip(archive).years[0].boards[1].picks[0].tvScores.story, null);
  model.savePick(board, 2026, id, {...seedPick('Fictional Series'), tvScores: null}, {experienced: 'A'});
  assert.equal(board.picks[0].tvScores, undefined);
});
