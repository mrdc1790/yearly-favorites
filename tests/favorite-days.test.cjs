const test = require('node:test');
const assert = require('node:assert/strict');
const model = require('../src/model.js');
const { calendarMonths, createDaysBoard, nominateDay, dayChapter } = require('../src/favorite-days.js');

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
