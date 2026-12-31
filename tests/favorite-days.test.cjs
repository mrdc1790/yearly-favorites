const test = require('node:test');
const assert = require('node:assert/strict');
const model = require('../src/model.js');
const { calendarMonths, createDaysBoard, nominateDay, dayChapter } = require('../src/favorite-days.js');

test('local calendar links only experienced picks with explicit dates', () => {
  const page = model.makeYear(2027);
  const date = '2027-02-13';
  const add = (name, fields, placement = { experienced: 'A' }) =>
    model.savePick(page.boards.find(b => b.name === name), 2027, null, { title: name, note: '', ...fields }, placement);
  add('Live sets', { context: date });
  add('Live sets', { context: 'Festival · Day 1 · 2/14/2027', title: 'Night set' });
  add('Live sets', { context: '02/14/2027', title: 'Opening set' });
  for (const context of ['2/14/2026', '2/29/2027', '2/12/2027 · 2/13/2027', 'Maybe 2/13/2027']) {
    add('Live sets', { context });
  }
  add('Festivals', { context: date }, { origin: 'A' });
  add('Vacations and trips', { trip: { start: date, end: '2027-02-14' } });
  const films = page.boards.find(b => b.name === 'Movies');
  add('Movies', {});
  films.picks[0].mediaOrigin = { provider: 'imdb', date: '2027-02-10' };
  films.picks[0].secondOrigin = { provider: 'letterboxd', date, loggedDate: '2027-02-15' };
  const before = JSON.stringify(page);
  const linked = require('../src/favorite-days.js').datedPicks(model, page);
  assert.equal(linked.size, 2);
  assert.deepEqual(linked.get(date).sort(), ['Live sets · Live sets', 'Trip · Vacations and trips', 'Watched · Movies']);
  assert.deepEqual(linked.get('2027-02-14').sort(), ['Live sets · Night set', 'Live sets · Opening set', 'Trip · Vacations and trips']);
  assert.equal(JSON.stringify(page), before);
});

test('journal lookup uses UTC sort milliseconds and keeps multiple titles per day', () => {
  const { historyTitles } = require('../src/favorite-days.js');
  const sortDate = Date.UTC(2027, 0, 1, 0, 5);
  const source = { experiences: [
    { sortDate, title: 'Late night', creationDate: Date.UTC(2026, 11, 31), text: 'Excluded' },
    { sortDate, title: 'Fireworks' },
    { sortDate: sortDate / 1000, title: '2027-01-02 Seconds' },
    { sortDate: 'invalid', title: '2027-01-03 Invalid' },
    { sortDate, title: ' ' },
  ] };
  assert.deepEqual([...historyTitles(source, 2027)], [['2027-01-01', ['Late night', 'Fireworks']]]);
  assert.equal(historyTitles(source, 2026).size, 0);
});

test('civil dates retain leap days and ignore unrelated history', () => {
  const months = calendarMonths(2024, ['2024-02-29', '2023-02-28', '2024-02-29']);
  assert.equal(months[0].offset, 1);
  assert.equal(months.flatMap(month => month.days).length, 366);
  assert.deepEqual(months.flatMap(month => month.days.filter(day => day.hasHistory)),
    [{ date: '2024-02-29', hasHistory: true }]);
  assert.equal(calendarMonths(1900, [])[1].days.length, 28);
});

test('manual order survives Studio backup and title sharing requires selection', () => {
  const archive = model.emptyArchive();
  const page = model.makeYear(2024);
  archive.years.push(page);
  const board = createDaysBoard(model);
  page.favoriteDays = board;
  const add = (date, title) => nominateDay(model, board, 2024, date, title);
  assert.throws(() => add('2024-02-30', 'Invalid'));
  assert.throws(() => add('2023-01-01', 'Wrong year'));
  const first = add('2024-01-01', 'Snow');
  const second = add('2024-02-29', 'Picnic');
  assert.equal(add('2024-01-01', 'Snow fort'), first);
  model.movePick(board, 'experienced', second, first, model.tiers[0]);
  const saved = model.readArchive(JSON.stringify(archive)).years[0].favoriteDays;
  assert.deepEqual(dayChapter(model, saved), []);
  assert.deepEqual(dayChapter(model, saved, new Set([first])), ['Snow fort']);
  assert.deepEqual(dayChapter(model, saved, new Set([first, second])), ['Picnic', 'Snow fort']);
});

test('history stays out of backups and standard sharing paths', () => {
  const { historyTitles } = require('../src/favorite-days.js');
  const history = historyTitles({ experiences: [
    { title: '2024-02-29 Private memory' }, { title: '2024-02-30 Invalid' },
    { title: '2025-01-01 Another year' }, { title: 'Undated' },
  ] }, 2024);
  assert.deepEqual([...history.keys()], ['2024-02-29']);
  const archive = model.emptyArchive();
  const page = model.makeYear(2024);
  archive.years.push(page);
  page.favoriteDays = createDaysBoard(model);
  nominateDay(model, page.favoriteDays, 2024, '2024-02-29', 'Picnic');
  assert.doesNotMatch(JSON.stringify(archive), /Private memory/);
  assert.doesNotMatch(model.yearMarkdown(page), /Picnic|2024-02-29/);
  assert.doesNotMatch(JSON.stringify(require('../src/ranking.js').ballot(page, '')), /Picnic|2024-02-29/);
  page.favoriteDays.picks[0].note = '2024-02-30';
  assert.throws(() => model.readArchive(JSON.stringify(archive)), /Invalid favorite date/);
});
