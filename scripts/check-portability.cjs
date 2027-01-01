'use strict';

// Optional release check. The standalone application has no browser-driver dependency.
const assert = require('node:assert/strict');
const { readFile } = require('node:fs/promises');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require(process.env.PW_CORE || 'playwright-core');
const model = require('../src/model.js');
const fixture = require('../examples/reorder.json');
const ranking = require('../src/ranking.js');

async function downloaded(page, trigger) {
  const [file] = await Promise.all([page.waitForEvent('download'), trigger()]);
  return file.path();
}

async function checkBallot(page, tap, draft) {
  async function verifyFocus() {
    assert.ok(await page.locator('dialog').evaluate(node => node.contains(document.activeElement)));
    assert.ok(await page.locator('dialog').evaluate(node => node.scrollWidth <= node.clientWidth + 1));
  }
  const before = await draft();
  await tap('Print yearbook');
  await verifyFocus();
  const printButton = page.getByRole('button', { name: 'Print or save PDF' });
  assert.ok(await printButton.isDisabled());
  await page.getByRole('checkbox', { name: /Books.*Released/ }).check();
  assert.doesNotMatch(await page.locator('.yearbook').innerText(), /Private location|Fictional Hills|Fictional writer/);
  await tap('Preview image');
  await verifyFocus();
  assert.equal(await page.locator('.yearbook-image').count(), 1);
  await page.getByLabel('Print credits').check();
  assert.equal(await page.locator('.yearbook-image').count(), 0);
  await tap('Preview image');
  await verifyFocus();
  const imagePath = await downloaded(page, () => tap('Download PNG'));
  const bytes = await readFile(imagePath);
  assert.equal(bytes.subarray(1, 4).toString(), 'PNG');
  assert.equal(bytes.readUInt32BE(16), 1080);
  assert.equal(bytes.readUInt32BE(20), 1350);
  assert.ok(bytes.length > 10000);
  assert.equal(await page.locator('.yearbook-image').evaluate(canvas => canvas.toDataURL().split(',')[1]), bytes.toString('base64'));
  const readList = page.getByRole('checkbox', { name: /Books.*Read / });
  await readList.check();
  await tap('Preview image');
  await verifyFocus();
  assert.match(await page.locator('dialog').innerText(), /1 of 2 · Books/);
  await tap('Next image');
  await verifyFocus();
  assert.match(await page.locator('dialog').innerText(), /2 of 2 · Books/);
  assert.equal(await page.locator('.yearbook-image').evaluate(canvas => canvas.toDataURL().split(',')[1]), bytes.toString('base64'));
  await tap('Previous image');
  assert.notEqual(await page.locator('.yearbook-image').evaluate(canvas => canvas.toDataURL().split(',')[1]), bytes.toString('base64'));
  await readList.uncheck();
  assert.equal(await page.locator('.yearbook-image').count(), 0);
  await page.emulateMedia({ media: 'print' });
  await page.evaluate(() => {
    const original = window.print;
    window.print = () => {
      window.printedText = document.body.innerText;
      window.dispatchEvent(new Event('afterprint'));
      window.print = original;
    };
  });
  await printButton.tap();
  const printed = await page.evaluate(() => window.printedText);
  assert.match(printed, /Fictional Harbor/);
  assert.match(printed, /Fictional writer/);
  assert.doesNotMatch(printed, /Private location|Fictional Hills|Print credits|Save archive/);
  assert.equal(await page.locator('.print-yearbook').count(), 0);
  await page.emulateMedia({ media: 'screen' });
  await tap('Done');
  await tap('Share ballot');
  await tap('Clear selection');
  const download = page.getByRole('button', { name: 'Download ballot' });
  assert.ok(await download.isDisabled());
  await page.getByRole('checkbox', { name: /Books.*Released/ }).check();
  await page.locator('.ballot-preview summary').tap();
  const preview = await page.locator('.ballot-preview').innerText();
  assert.match(preview, /Fictional Harbor/);
  assert.doesNotMatch(preview, /Fictional Hills/);
  assert.match(preview, /Fictional writer/);
  assert.doesNotMatch(preview, /Private location/);
  await page.getByLabel('Include context').check();
  assert.match(await page.locator('.ballot-preview').innerText(), /Private location/);
  await page.getByLabel('Include credits').uncheck();
  assert.doesNotMatch(await page.locator('.ballot-preview').innerText(), /Fictional writer/);
  await page.getByLabel('Include credits').check();
  await page.getByLabel('Include context').uncheck();
  const path = await downloaded(page, () => download.tap());
  const ballot = ranking.readBallot(await readFile(path, 'utf8'));
  assert.deepEqual(ballot.lists.map(list => list.lens), ['origin']);
  assert.deepEqual(ballot.lists[0].entries.map(pick => pick.title), ['Fictional Harbor']);
  assert.equal(ballot.lists[0].entries[0].context, '');
  assert.equal(ballot.lists[0].entries[0].credit, 'Fictional writer');
  await tap('Compare ballots');
  const file = page.locator('dialog input[type=file]');
  await file.setInputFiles(path);
  await page.locator('dialog [role=status]').getByText(/0 of 2/).waitFor();
  await page.getByLabel('Ignore context').check();
  assert.match(await page.locator('dialog [role=status]').innerText(), /1 of 2/);
  assert.doesNotMatch(await page.locator('dialog').innerText(), /Private location/);
  await page.getByLabel('Ignore credits').check();
  assert.doesNotMatch(await page.locator('dialog').innerText(), /Fictional writer/);
  await page.getByLabel('Ignore context').uncheck();
  assert.match(await page.locator('dialog [role=status]').innerText(), /0 of 2/);
  await tap('Done');
  await tap('Share ballot');
  await page.getByLabel('Include context').check();
  const full = await downloaded(page, () => download.tap());
  await tap('Compare ballots');
  await file.setInputFiles(full);
  await page.locator('.shared-picks').first().waitFor();
  assert.match(await page.locator('dialog [role=status]').innerText(), /2 of 2/);
  assert.match(await page.locator('dialog').innerText(), /2 of 2 shared picks have the same position/);
  assert.ok(await file.evaluate(input => input === document.activeElement));
  const reverse = JSON.parse(await readFile(full, 'utf8'));
  reverse.lists.find(list => list.lens === 'experienced').entries.reverse();
  await file.setInputFiles({ name: 'opposite.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(reverse)) });
  await page.locator('.rank-gaps summary').tap();
  assert.match(await page.locator('.rank-gaps').innerText(), /1 position apart/);
  assert.match(await page.locator('dialog').innerText(), /0 of 2 shared picks have the same position/);

  await tap('Group ranking');
  await verifyFocus();
  const groupFiles = page.locator('dialog input[type=file]');
  await groupFiles.setInputFiles([0, 1].map(i => ({
    name: 'friend' + i + '.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(reverse)),
  })));
  await page.locator('.comparison-card li').first().waitFor();
  assert.match(await page.locator('dialog').innerText(), /3 voters/);
  assert.match(await page.locator('dialog').innerText(), /Identical lists counted separately/);
  await page.getByLabel('Ignore context').check();
  await page.locator('dialog [role=status]').getByText(/3 voters/).waitFor();
  assert.doesNotMatch(await page.locator('dialog').innerText(), /Private location/);
  await page.getByLabel(/Include picks with at least/).check();
  await page.locator('.comparison-card').getByText(/Votes 3 of 3/).first().waitFor();
  await page.getByLabel('Include my current rankings').uncheck();
  await page.locator('dialog [role=status]').getByText(/2 voters/).waitFor();
  await groupFiles.setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{}') });
  await page.locator('dialog [role=alert]').getByText(/valid Yearly Favorites ballot/).waitFor();
  assert.equal(await page.locator('.comparison-card').count(), 0);
  await tap('Done');
  assert.equal(await draft(), before);
}

async function checkFirstUse(browser, viewport, bundle) {
  const example = name => join(__dirname, '..', 'examples', name);
  async function fresh() {
    const context = await browser.newContext({ viewport, hasTouch: true, offline: true, serviceWorkers: 'block' });
    const page = await context.newPage();
    page.setDefaultTimeout(5000);
    await page.goto(pathToFileURL(bundle).href);
    assert.equal(await page.evaluate(() => localStorage.getItem('yearly-favorites:archive-draft')), null);
    return page;
  }
  let page = await fresh();
  const tap = label => page.getByRole('button', { name: label, exact: true }).first().tap();
  await tap('Start a year');
  await page.getByLabel('Year', { exact: true }).fill('2026');
  await tap('Create year');
  await tap('Import to Movies');
  await page.locator('dialog input[type=file]').setInputFiles(example('movies-2026.csv'));
  await tap('Preview rows');
  await tap('Select all');
  await tap('Add selected');
  await tap('Rank Signals from Brindle Pier in Watched in 2026');
  assert.equal(await page.getByRole('button', { name: 'Undo import' }).count(), 0);
  await tap('Rank The Quiet Floor in Watched in 2026');
  await tap('Edit Signals from Brindle Pier');
  await page.getByLabel('Why it stuck').fill('Private fictional note');
  await tap('Save pick');
  const backup = await readFile(await downloaded(page, () => page.tap('#save-archive')));
  const archive = model.readArchive(backup.toString());
  const movies = archive.years[0].boards[0];
  assert.equal(movies.picks.length, 3);
  assert.equal(movies.picks[0].note, 'Private fictional note');
  assert.deepEqual(movies.lists.origin.map(item => item.tier), [model.unranked, model.unranked]);
  await page.context().close();

  page = await fresh();
  await page.setInputFiles('#archive-file', { name: 'trial.json', mimeType: 'application/json', buffer: backup });
  await tap('Open archive');
  await page.locator('#board-nav').getByRole('button', { name: 'Movies', exact: true }).tap();
  assert.deepEqual(model.readArchive(await page.evaluate(() => localStorage.getItem('yearly-favorites:archive-draft'))), archive);
  await tap('Share ballot');
  const text = await readFile(await downloaded(page, () => tap('Download ballot')), 'utf8');
  assert.doesNotMatch(text, /Private fictional note|Lanterns Under Alder Bridge/);
  assert.deepEqual(ranking.readBallot(text).lists.map(list => list.lens), ['experienced']);
  await tap('Compare ballots');
  await page.locator('dialog input[type=file]').setInputFiles(example('movies-friend.ballot.json'));
  await page.getByText(/0 of 2 shared picks have the same position/).waitFor();
  await tap('Done');
  await page.reload();
  assert.equal(await page.locator('.board-title').innerText(), 'Movies');
  await page.context().close();
}

async function dragTile(page, source, target, cancel = false) {
  await source.evaluate(el => el.scrollIntoView({ block: 'center' }));
  const from = await source.boundingBox();
  const to = await target.boundingBox();
  const session = await page.context().newCDPSession(page);
  const send = (type, point) => session.send('Input.dispatchTouchEvent', { type, touchPoints: point ? [point] : [] });
  const point = { x: to.x + to.width / 2, y: to.y + to.height * .8 };
  assert.ok(point.y > 0 && point.y < page.viewportSize().height);
  await send('touchStart', { x: from.x + from.width / 2, y: from.y + from.height / 2 });
  await send('touchMove', point);
  await page.locator('[data-drop]').waitFor();
  await send(cancel ? 'touchCancel' : 'touchEnd');
  await session.detach();
  assert.equal(await page.locator('[data-drop], [data-dragging], dialog[open]').count(), 0);
}

async function checkSpot(page, tap, draft, desktop) {
  const archive = model.emptyArchive();
  const year = model.makeYear(2027);
  archive.years.push(year);
  const board = year.boards.find(b => b.name === 'Books');
  const count = desktop ? 100 : 30;
  for (let i = 0; i <= count; i++) {
    model.savePick(board, 2027, null, { title: 'Book ' + i, note: 'Keep', rating: 7 }, { experienced: 'A', origin: 'B' });
  }
  await page.setInputFiles('#archive-file', {
    name: 'books.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(archive)),
  });
  await tap('Replace archive');
  await page.locator('#board-nav').getByRole('button', { name: 'Books', exact: true }).tap();
  await page.locator('[data-view="experienced"]').tap();
  await page.locator('.rank-tile').last().tap();
  await tap('Find my spot');
  const options = page.locator('dialog .faceoff-choice');
  await options.last().tap();
  await tap('Back one comparison');
  for (let i = 0; i < 7 && await options.count(); i++) await options.first().tap();
  assert.match(await page.locator('dialog').innerText(), /→ #1 · Above: Start · Below: Book 0/);
  assert.deepEqual(model.readArchive(await draft()), archive);
  await tap('Move pick');
  const expected = structuredClone(archive);
  const list = expected.years[0].boards.find(b => b.name === 'Books').lists.experienced;
  list.unshift(list.pop());
  assert.deepEqual(model.readArchive(await draft()), expected);
  await tap('Undo ranking');
  assert.deepEqual(model.readArchive(await draft()), archive);
}

async function checkScoreOrder(page, tap, draft) {
  const archive = model.emptyArchive();
  const year = model.makeYear(2027);
  archive.years.push(year);
  const board = year.boards.find(item => item.name === 'Live sets');
  for (const [i, rating] of [0, null, 7, 9, 9, 8, 0].entries()) {
    model.savePick(board, 2027, null, { title: 'Trial ' + i, note: 'Keep', rating, context: 'Day ' + i },
      { experienced: i < 5 ? 'A' : model.unranked, origin: 'S' });
  }
  async function restore() {
    await page.setInputFiles('#archive-file', {
      name: 'score-demo.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(archive)),
    });
    await tap('Replace archive');
    await page.locator('#board-nav').getByRole('button', { name: 'Live sets', exact: true }).tap();
    await page.locator('[data-view="experienced"]').tap();
  }
  const open = () => tap('Review scores in Experienced in 2027');
  await restore();
  await open();
  assert.equal(await page.locator('.score-preview input').count(), 2);
  await tap('Apply preview');
  assert.deepEqual(model.readArchive(await draft()).years[0].boards.find(b => b.name === board.name)
    .lists.experienced.slice(-2), [{ id: 6, tier: 'A' }, { id: 7, tier: 'A' }]);
  await tap('Undo ranking');
  await open();
  await page.getByLabel('Review group').selectOption('ranked');
  await page.getByRole('checkbox', { name: /Trial 2/ }).uncheck();
  assert.equal(await page.locator('.score-preview input').count(), 4);
  assert.ok(await page.locator('dialog').evaluate(node => node.scrollWidth <= node.clientWidth + 1));
  assert.deepEqual(model.readArchive(await draft()), archive);
  await tap('Apply preview');
  const saved = await downloaded(page, () => page.tap('#save-archive'));
  const expected = structuredClone(archive);
  const list = expected.years[0].boards.find(b => b.name === board.name).lists.experienced;
  [list[0], list[3], list[4]] = [list[3], list[4], list[0]];
  assert.deepEqual(model.readArchive(await readFile(saved, 'utf8')), expected);
  await tap('Undo ranking');
  assert.deepEqual(model.readArchive(await draft()), archive);
  board.format = 'tiers';
  await restore();
  await open();
  assert.ok(await page.getByRole('button', { name: 'Apply preview' }).isDisabled());
  for (const [tier, minimum] of [['S', '9'], ['A', '8'], ['B', '7'], ['C', '5']]) {
    await page.getByLabel(tier + ' minimum', { exact: true }).fill(minimum);
  }
  await tap('Apply preview');
  const tiers = model.readArchive(await draft()).years[0].boards.find(b => b.name === board.name);
  assert.deepEqual(tiers.lists.experienced.slice(-2), [{ id: 6, tier: 'A' }, { id: 7, tier: 'D' }]);
  assert.deepEqual(tiers.lists.origin, board.lists.origin);
  await tap('Undo ranking');
  assert.deepEqual(model.readArchive(await draft()), archive);
}

async function checkEventLists(page, tap, draft) {
  const archive = model.emptyArchive();
  const year = model.makeYear(2027);
  archive.years.push(year);
  const board = year.boards.find(item => item.name === 'Live sets');
  for (const title of ['North', 'South']) {
    model.savePick(board, 2027, null, { title, note: 'Keep', rating: 8 }, { experienced: 'A', origin: 'A' });
  }
  await page.setInputFiles('#archive-file', {
    name: 'events.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(archive)),
  });
  await tap('Replace archive');
  const open = () => page.locator('#board-nav').getByRole('button', { name: 'Live sets', exact: true }).tap();
  await open();
  assert.equal(await page.locator('.lane').count(), 1);
  assert.deepEqual(model.readArchive(await draft()), archive);
  await tap('Move earlier: South');
  assert.equal(await page.locator('.lane').count(), 2);
  board.lists.experienced.reverse();
  await open();
  assert.equal(await page.locator('.lane').count(), 2);
  await tap('Edit South');
  const summary = page.locator('dialog summary').filter({ hasText: /Edit years or lists/ });
  assert.match(await summary.innerText(), /Experienced #1 · Happened #2/);
  assert.ok(await page.getByLabel('Event year', { exact: true }).isHidden());
  await tap('Save pick');
  assert.deepEqual(model.readArchive(await draft()), archive);
  await tap('Add pick to Experienced in 2027');
  await page.getByLabel('Pick title').fill('East');
  await tap('Include in both for 2027');
  await tap('Save pick');
  model.savePick(board, 2027, null, { title: 'East', note: '' }, { experienced: model.unranked, origin: model.unranked });
  assert.deepEqual(model.readArchive(await draft()), archive);
  await tap('Edit East');
  await summary.tap();
  await page.getByRole('checkbox', { name: 'Happened in 2027' }).uncheck();
  await page.getByLabel('Event year', { exact: true }).fill('2025');
  await tap('Save pick');
  model.savePick(board, 2027, 3, { title: 'East', note: '', originYear: 2025 }, { experienced: model.unranked });
  await tap('Edit East');
  assert.equal(await summary.count(), 0);
  assert.equal(await page.getByLabel('Event year', { exact: true }).inputValue(), '2025');
  await tap('Cancel');
  const saved = await downloaded(page, () => page.tap('#save-archive'));
  assert.deepEqual(model.readArchive(await readFile(saved, 'utf8')), archive);
}

async function checkFavoriteDays(page, tap, draft) {
  await tap('Favorite Days');
  const file = page.getByLabel('Open private history');
  const history = title => ({
    name: 'history.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ experiences: [{ title: '2027-01-02 ' + title }] })),
  });
  await file.setInputFiles(history('Unpublished'));
  await tap('2027-01-02 memory');
  const title = page.getByLabel('Your title', { exact: true });
  await title.fill('First snow');
  const dialog = page.locator('dialog');
  assert.match(await dialog.innerText(), /Unpublished/);
  await file.setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{') });
  await page.getByText(/Could not read this file/).waitFor();
  assert.doesNotMatch(await dialog.innerText(), /Unpublished/);
  assert.equal(await dialog.locator('.days-grid [aria-label*="memory"]').count(), 0);
  await file.setInputFiles(history('Private' + 'x'.repeat(120)));
  await page.getByText(/Privatexxx/).waitFor();
  assert.ok(await dialog.evaluate(node => node.scrollWidth <= node.clientWidth + 1));
  await file.setInputFiles([]);
  assert.doesNotMatch(await dialog.innerText(), /Privatexxx/);
  assert.equal(await title.inputValue(), 'First snow');
  await title.press('Enter');
  await tap('2027-01-03');
  await title.fill('Hidden day');
  await tap('Nominate day');
  await tap('Up · Hidden day');
  await tap('Compare days');
  assert.ok(await title.isHidden());
  assert.ok(await file.isHidden());
  await tap('Cancel comparison');
  assert.equal(await title.inputValue(), 'Hidden day');
  await tap('Compare days');
  await tap('First snow · 2027-01-02');
  await tap('Undo choice');
  await tap('First snow · 2027-01-02');
  await tap('Apply day order');
  const dayOrder = async () => model.readArchive(await draft()).years[0].favoriteDays.lists.experienced.map(row => row.id);
  assert.deepEqual(await dayOrder(), [1, 2]);
  await tap('Undo day change');
  assert.deepEqual(await dayOrder(), [2, 1]);
  await file.setInputFiles({ name: 'memory.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ experiences: [
      { title: 'Unpublished fireworks', sortDate: Date.UTC(2027, 0, 2) },
      { title: 'Another memory', sortDate: Date.UTC(2027, 5, 1) },
    ] })) });
  const search = page.getByLabel('Find a memory');
  await search.fill('FIREWORKS');
  await search.press('Enter');
  assert.equal(await title.inputValue(), 'First snow');
  assert.match(await dialog.innerText(), /Unpublished fireworks/);
  await tap('Remove nomination');
  assert.deepEqual(await dayOrder(), [2]);
  await tap('Undo day change');
  assert.deepEqual(await dayOrder(), [2, 1]);
  await file.setInputFiles(history('Unpublished'));
  await tap('2027-01-02 memory nominated');
  await tap('Done');
  await tap('Favorite Days');
  await tap('2027-01-02 nominated');
  assert.doesNotMatch(await dialog.innerText(), /Unpublished/);
  await tap('Done');
  const backup = await readFile(await downloaded(page, () => page.tap('#save-archive')));
  assert.doesNotMatch(backup.toString(), /Unpublished|Privatexxx|history\.json/);
  const expected = model.readArchive(backup.toString());
  assert.deepEqual(expected.years[0].favoriteDays.lists.experienced.map(row => row.id), [2, 1]);
  await page.setInputFiles('#archive-file', { name: 'days.json', mimeType: 'application/json', buffer: backup });
  await page.locator('.backup-summary').waitFor();
  assert.match(await dialog.innerText(), /2 private days/);
  assert.doesNotMatch(await dialog.innerText(), /First snow|Hidden day/);
  await tap('Replace archive');
  assert.deepEqual(model.readArchive(await draft()), expected);
  await tap('Print yearbook');
  const group = page.getByRole('group', { name: /Favorite Days/ });
  const approved = group.getByLabel('First snow');
  assert.equal(await group.locator(':checked').count(), 0);
  await approved.check();
  assert.deepEqual(await page.locator('.yearbook-row span').allTextContents(), ['First snow']);
  await tap('Preview image');
  assert.equal(await dialog.locator('canvas').count(), 1);
  await approved.uncheck();
  assert.equal(await dialog.locator('canvas').count(), 0);
  await approved.check();
  await tap('Done');
  await tap('Print yearbook');
  assert.equal(await group.locator(':checked').count(), 0);
  assert.equal(await dialog.locator('.yearbook-row').count(), 0);
  await tap('Done');
  assert.deepEqual(model.readArchive(await draft()), expected);
}

async function checkRollover(page, tap, draft) {
  const original = model.readArchive(await draft());
  const year = original.years[0];
  const current = await page.evaluate(() => new Date().getFullYear());
  if (current !== year.year) original.years.push(model.makeYear(current));
  original.allTime = model.makeAllTime();
  model.savePick(original.allTime.boards[0], null, null, { title: 'Lifetime', note: 'Keep' }, { experienced: 'S' });
  model.savePick(year.boards.find(b => b.name === 'Live sets'), year.year, null,
    { title: 'Glass parade', context: 'Festival · Day 2 · 6/15/2027', note: '' }, { experienced: 'A' });
  await page.setInputFiles('#archive-file', {
    name: 'year.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(original)),
  });
  await tap('Replace archive');
  await page.locator('#year-nav').getByRole('button', { name: String(year.year), exact: true }).tap();
  await tap('Favorite Days');
  await page.getByLabel('Find a memory').fill('Glass');
  await page.getByLabel('Matching days').selectOption('2027-06-15');
  assert.match(await page.locator('dialog').innerText(), /Live sets · Glass parade/);
  await tap('Done');
  await tap('New year');
  const field = page.getByLabel('Year', { exact: true });
  const suggested = Number(await field.inputValue());
  assert.ok(suggested > current && !original.years.some(item => item.year === suggested));
  await field.fill(String(year.year));
  await tap('Create year');
  assert.match(await page.locator('dialog [role=alert]').innerText(), /already has/);
  await field.fill(String(suggested));
  await tap('Create year');
  const backup = await downloaded(page, () => page.tap('#save-archive'));
  const reopened = model.readArchive(await readFile(backup, 'utf8'));
  assert.deepEqual(reopened.years.pop(), model.makeYear(suggested));
  assert.deepEqual(reopened, original);
}

async function checkFilteredAlbums(page, tap, draft, desktop) {
  const archive = model.emptyArchive();
  const year = model.makeYear(2027);
  archive.years.push(year);
  const albums = year.boards.find(board => board.name === 'Albums');
  const genres = ['Electronic', 'Hip-Hop/Rap', 'Other'];
  const editions = [
    { runtimeMinutes: 30 }, { runtimeMinutes: 29.9 },
    { runtimeMinutes: 26, releaseType: 'album' }, { runtimeMinutes: 45, releaseType: 'ep' }, {},
  ];
  for (const [index, edition] of editions.entries()) {
    for (const genre of genres) {
      model.savePick(albums, year.year, null, {
        title: 'Trial ' + albums.picks.length, note: 'Keep', genres: [genre], ...edition,
      }, { experienced: 'A', origin: 'B' });
    }
  }
  albums.lists.origin.reverse();
  await page.setInputFiles('#archive-file', {
    name: 'albums.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(archive)),
  });
  await tap('Replace archive');
  await page.locator('#board-nav').getByRole('button', { name: 'Albums', exact: true }).tap();
  const cards = page.locator('.rank-list .pick-card');
  for (const lens of ['experienced', 'origin']) {
    await page.locator('[data-view="' + lens + '"]').tap();
    for (const genre of genres) {
      await page.selectOption('#genre-filter', { label: genre });
      for (const type of ['', 'album', 'ep']) {
        await page.selectOption('#release-filter', type);
        const visible = await cards.evaluateAll(nodes => nodes.map(node => Number(node.dataset.pickId)));
        const slots = albums.lists[lens];
        const matching = slots.filter(({ id }) => {
          const i = id - 1;
          return genres[i % 3] === genre && (!type || (type === 'album' ? [0, 2] : [1, 3]).includes(Math.floor(i / 3)));
        });
        assert.deepEqual(visible, matching.map(p => p.id));
        const tile = cards.first().locator('.rank-tile');
        if (desktop) {
          await tile.evaluate(el => el.scrollIntoView({ block: 'center' }));
          const box = await cards.nth(1).boundingBox();
          await tile.dragTo(cards.nth(1), { targetPosition: { x: 12, y: box.height * .8 } });
        } else {
          await dragTile(page, tile, cards.nth(1));
        }
        const a = slots.indexOf(matching[0]);
        const b = slots.indexOf(matching[1]);
        [slots[a], slots[b]] = [slots[b], slots[a]];
        assert.deepEqual(model.readArchive(await draft()), archive, [lens, genre, type].join(' '));
      }
    }
  }
  const path = await downloaded(page, () => page.tap('#save-archive'));
  assert.deepEqual(model.readArchive(await readFile(path, 'utf8')), archive);
  await page.setInputFiles('#archive-file', path);
  await tap('Replace archive');
  assert.deepEqual(model.readArchive(await draft()), archive);
}

async function check(desktop) {
  const browser = await chromium.launch({ executablePath: process.env.PW_CHROME });
  try {
    const context = await browser.newContext({
      viewport: desktop ? { width: 1366, height: 768 } : { width: 320, height: 568 },
      hasTouch: true, isMobile: !desktop,
      serviceWorkers: 'block', acceptDownloads: true,
    });
    const page = await context.newPage();
    page.setDefaultTimeout(5000);
    const bundle = join(__dirname, '..', 'index.html');
    await checkFirstUse(browser, page.viewportSize(), bundle);
    const html = await readFile(bundle);
    const personal = 'https://archive.example.test/';
    const demo = 'https://demo.example.test/';
    const unexpected = [];
    const errors = [];
    page.on('pageerror', error => errors.push(error.name));
    await context.route('**/*', route => {
      const request = route.request();
      if (request.isNavigationRequest() && request.url() === pathToFileURL(bundle).href) return route.continue();
      if (request.isNavigationRequest() && request.frame() === page.mainFrame() &&
          [personal, demo].includes(request.url()) && request.method() === 'GET') {
        return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: html });
      }
      unexpected.push(request.resourceType());
      return route.abort();
    });
    const draft = () => page.evaluate(() => localStorage.getItem('yearly-favorites:archive-draft'));
    const tap = label => page.getByRole('button', { name: label, exact: true }).first().tap();

    // Use only the fictional archive and a fresh, nonpersistent browser context.
    await page.goto(personal);
    const damaged = '{"schemaVersion":99,"years":[],"title":"Fictional snow ❄"}';
    await page.evaluate(value => localStorage.setItem('yearly-favorites:archive-draft', value), damaged);
    await page.reload();
    const raw = await downloaded(page, () => tap('Download original draft'));
    assert.equal(await readFile(raw, 'utf8'), damaged);
    assert.ok(await page.locator('#replace-unreadable').isDisabled());
    await tap('All-time favorites');
    assert.equal(await draft(), damaged);
    await page.setInputFiles('#archive-file', {
      name: 'fictional.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(fixture)),
    });
    await tap('Replace archive');
    assert.equal(await draft(), damaged);
    page.once('dialog', prompt => prompt.dismiss());
    await tap('Replace with current archive');
    assert.equal(await draft(), damaged);
    const competing = await context.newPage();
    await competing.route(personal, route => route.fulfill({ contentType: 'text/html', body: '<title>Draft fixture</title>' }));
    await competing.goto(personal);
    await competing.evaluate(value => localStorage.setItem('yearly-favorites:archive-draft', value), JSON.stringify(fixture));
    page.once('dialog', prompt => prompt.accept());
    await tap('Replace with current archive');
    assert.equal(await draft(), JSON.stringify(fixture));
    assert.ok(await page.locator('#draft-recovery').isVisible());
    await competing.evaluate(value => localStorage.setItem('yearly-favorites:archive-draft', value), damaged);
    await competing.close();
    page.once('dialog', prompt => prompt.accept());
    await tap('Replace with current archive');
    assert.deepEqual(model.readArchive(await draft()), fixture);
    await page.reload();
    assert.ok(await page.locator('#draft-recovery').isHidden());
    const newer = await context.newPage();
    await newer.route(personal, route => route.fulfill({ contentType: 'text/html', body: '<title>Other tab</title>' }));
    await newer.goto(personal);
    const resume = JSON.stringify({ year: 2030, board: 'movies', view: 'origin' });
    const newerArchive = model.emptyArchive();
    newerArchive.years.push(model.makeYear(2030));
    await newer.evaluate(([archive, location]) => {
      localStorage.setItem('yearly-favorites:archive-draft', archive);
      localStorage.setItem('yearly-favorites:last-board', location);
    }, [JSON.stringify(newerArchive), resume]);
    await page.locator('#board-nav').getByRole('button', { name: 'Books', exact: true }).tap();
    assert.equal(await draft(), JSON.stringify(newerArchive));
    assert.equal(await page.evaluate(() => localStorage.getItem('yearly-favorites:last-board')), resume);
    await newer.close();
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await page.setInputFiles('#archive-file', {
      name: 'fictional.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(fixture)),
    });
    await tap('Open archive');
    const original = await draft();
    assert.deepEqual(model.readArchive(original), fixture);
    await page.goto(demo);
    assert.equal(await draft(), null);
    await tap('Explore a sample');
    await page.locator('#leave-sample').waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    assert.equal(await draft(), null);
    await tap('Try deeper rankings');
    await tap('Season 1');
    const pierScore = page.getByLabel('Score for Pier Nine');
    await pierScore.selectOption('8.5');
    assert.match(await page.locator('dialog li').first().innerText(), /New Crew/);
    await page.getByRole('button', { name: 'Move up: Pier Nine' }).press('Enter');
    await tap('Back to Second Ferry');
    await tap('Move up: Season 1');
    await tap('Music albums');
    await tap('Open Late');
    const taxiScore = page.getByLabel('Score for Blue Taxi');
    await taxiScore.selectOption('0');
    await tap('Move up: Blue Taxi');
    await tap('TV seasons');
    assert.match(await page.locator('dialog li').first().innerText(), /Season 1/);
    await tap('Season 1');
    assert.match(await page.locator('dialog li').first().innerText(), /Pier Nine/);
    assert.equal(await pierScore.inputValue(), '8.5');
    assert.equal(await page.getByLabel('Score for New Crew').inputValue(), '');
    await tap('Music albums');
    await tap('Open Late');
    assert.match(await page.locator('dialog li').first().innerText(), /Blue Taxi/);
    assert.equal(await taxiScore.inputValue(), '0');
    await taxiScore.selectOption('');
    assert.equal(await taxiScore.inputValue(), '');
    assert.ok(await page.locator('dialog').evaluate(node => node.scrollWidth <= node.clientWidth + 1));
    await tap('Done');
    await tap('Try deeper rankings');
    assert.match(await page.locator('dialog li').first().innerText(), /Season 2/);
    await tap('Season 1');
    assert.equal(await pierScore.inputValue(), '');
    await page.keyboard.press('Escape');
    assert.equal(await draft(), null);
    await page.tap('#leave-sample');
    assert.equal(await draft(), null);
    await page.goto(personal);
    assert.equal(await draft(), original);
    await page.reload();
    assert.equal(await draft(), original);

    // A download is the explicit bridge. No service worker or cached site is required.
    const path = await downloaded(page, () => page.tap('#save-archive'));
    assert.deepEqual(model.readArchive(await readFile(path, 'utf8')), fixture);
    await context.setOffline(true);
    await page.goto(pathToFileURL(bundle).href);
    await page.setInputFiles('#archive-file', path);
    await tap('Open archive');
    await page.locator('#board-nav').getByRole('button', { name: 'Books', exact: true }).tap();
    await page.locator('.card-ranking').first().tap();
    assert.deepEqual(await page.locator('dialog li').allTextContents(), fixture.years[0].boards[0].picks[1].ranking.entries);
    assert.deepEqual(model.readArchive(await draft()), fixture);
    await tap('Reorder entries');
    const grips = page.locator('dialog .entry-grip');
    const cdp = await context.newCDPSession(page);
    const touch = async (type, point) => cdp.send('Input.dispatchTouchEvent', {
      type, touchPoints: point ? [{ x: point.x + 20, y: point.y + 20 }] : [],
    });
    const from = await grips.first().boundingBox();
    const to = await grips.nth(1).boundingBox();
    assert.ok(from.width >= 44 && from.height >= 44);
    for (const end of ['touchCancel', 'touchEnd']) {
      await touch('touchStart', from);
      await touch('touchMove', to);
      await page.locator('dialog li[data-entry-target]').waitFor();
      await touch(end);
      assert.equal(await page.locator('dialog li[data-entry-target]').count(), 0);
      assert.equal(await page.locator('dialog .entry-handle').first().textContent(), end === 'touchEnd' ? 'Two' : 'One');
    }
    await cdp.detach();
    await tap('Undo move');
    assert.equal(await page.locator('dialog .entry-handle').first().textContent(), 'One');
    assert.ok(await page.getByRole('button', { name: 'Undo move' }).isDisabled());
    assert.deepEqual(model.readArchive(await draft()), fixture);
    if (desktop) {
      const titles = page.locator('dialog .entry-handle');
      await titles.first().dragTo(titles.last());
      assert.deepEqual(await titles.allTextContents(), ['Two', 'Three', 'One']);
      assert.equal(await page.locator('dialog [role=status]').innerText(), 'One moved to position 3 of 3.');
      await titles.last().dragTo(titles.first());
      assert.deepEqual(await titles.allTextContents(), ['One', 'Two', 'Three']);
      assert.deepEqual(model.readArchive(await draft()), fixture);
    }
    await page.getByLabel('Entry to move').selectOption('3');
    await page.getByLabel('New position').fill('1');
    await page.getByLabel('New position').press('Enter');
    assert.match(await page.locator('dialog [role=status]').innerText(), /Three moved to position 1 of 3/);
    assert.equal(await page.getByLabel('Entry to move').inputValue(), '1');
    await page.getByLabel('New position').fill('3');
    await tap('Move entry');
    assert.deepEqual(model.readArchive(await draft()), fixture);
    await tap('Move earlier: Two');
    await page.keyboard.press('Escape');
    assert.deepEqual(model.readArchive(await draft()), fixture);
    await page.locator('.card-ranking').first().tap();
    await tap('Reorder entries');
    const moveTwo = page.getByRole('button', { name: 'Move earlier: Two' });
    assert.equal(await moveTwo.getAttribute('aria-description'), 'Position 2 of 3');
    if (desktop) await page.locator('dialog .entry-handle').nth(1).dragTo(page.locator('dialog .entry-handle').first());
    else await moveTwo.press('Enter');
    assert.equal(await page.locator('dialog [role=status]').innerText(), 'Two moved to position 1 of 3.');
    await tap('Save order');
    const updated = structuredClone(fixture);
    const books = updated.years[0].boards[0];
    books.picks[1].ranking.entries = ['Two', 'One', 'Three'];
    const reordered = await downloaded(page, () => page.tap('#save-archive'));
    assert.deepEqual(model.readArchive(await readFile(reordered, 'utf8')), updated);
    await page.setInputFiles('#archive-file', reordered);
    await tap('Replace archive');
    assert.deepEqual(model.readArchive(await draft()), updated);

    // Give one book a second placement to check the list boundary on export.
    books.picks[0].credit = 'Fictional writer';
    books.picks[0].context = 'Private location';
    books.picks[0].originYear = 2026;
    books.lists.origin.push({ id: books.picks[0].id, tier: 'S' });
    await page.setInputFiles('#archive-file', {
      name: 'both.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(updated)),
    });
    await tap('Replace archive');
    await checkBallot(page, tap, draft);
    await tap('Save as template');
    await page.getByLabel('Template name').fill('Reading club');
    await tap('Clear selection');
    await tap('Save template');
    assert.match(await page.locator('dialog [role=alert]').innerText(), /Choose at least one board/);
    await page.getByRole('checkbox', { name: /Books · Ranked/ }).check();
    await tap('Save template');
    await tap('Use Reading club');
    await page.getByLabel('Year', { exact: true }).fill('2031');
    await page.getByLabel('Starting layout').selectOption('0');
    await page.getByLabel('Starting layout').selectOption('1');
    assert.equal(await page.locator('dialog input:checked').count(), 1);
    await tap('Create year');
    const custom = model.readArchive(await draft());
    assert.deepEqual(custom.years.find(item => item.year === 2031).boards.map(item => item.name), ['Books']);
    assert.deepEqual(custom.years.find(item => item.year === 2031).boards[0].picks, []);
    assert.doesNotMatch(JSON.stringify(custom.templates), /Fictional|Private location/);
    assert.deepEqual(custom.years.find(item => item.year === 2026), updated.years[0]);
    const large = structuredClone(updated);
    const list = large.years[0].boards[0];
    for (let id = 3; id <= 14; id++) {
      list.picks.push({ id, title: 'Novel ' + id, note: 'Private detail', experiencedYear: 2026, originYear: null });
      list.lists.experienced.push({ id, tier: id > 12 ? model.unranked : 'A' });
    }
    await page.setInputFiles('#archive-file', {
      name: 'large.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(large)),
    });
    await tap('Replace archive');
    await page.locator('#board-nav').getByRole('button', { name: 'Books', exact: true }).tap();
    const inboxBaseline = await draft();
    await tap('Unranked inbox (2)');
    await page.locator('dialog button').filter({ hasText: /Books.*Read.*\(2\)/ }).tap();
    assert.equal(await page.locator('.lane').count(), 1);
    assert.equal(await page.locator('.lane').getAttribute('data-lens'), 'experienced');
    assert.equal(await page.locator('#unranked-only').getAttribute('aria-pressed'), 'true');
    assert.equal(await draft(), inboxBaseline);
    await tap('Unranked only');
    const search = page.getByLabel('Search picks');
    await search.fill('  NOVEL 13 ');
    assert.equal(await page.getByRole('button', { name: 'Rank several' }).count(), 0);
    assert.match(await page.locator('.lane-header p').first().innerText(), /1 of 14/);
    await search.fill('Private detail');
    assert.match(await page.locator('.lane-header p').first().innerText(), /0 of 14/);
    await search.fill('');
    const openNeighbors = () => page.getByRole('button', { name: /Review neighbors in Read/ }).first().tap();
    await openNeighbors();
    await page.getByLabel('Starting position').fill('3');
    await page.getByLabel('Starting position').press('Tab');
    await tap('Novel 4');
    await tap('Skip pair');
    await tap('Undo choice');
    await tap('Cancel');
    assert.equal(await draft(), inboxBaseline);
    await search.fill('Novel 1');
    const tiles = page.locator('.rank-list .rank-tile');
    const secondCard = page.locator('.rank-list .pick-card').nth(1);
    await dragTile(page, tiles.first(), secondCard, true);
    assert.equal(await draft(), inboxBaseline);
    await dragTile(page, tiles.first(), secondCard);
    const shifted = model.readArchive(await draft()).years[0].boards[0];
    assert.deepEqual(shifted.lists.experienced.map(p => p.id), [1, 2, 3, 4, 5, 6, 7, 8, 9, 11, 10, 12, 13, 14]);
    assert.deepEqual(shifted.lists.origin, list.lists.origin);
    await tap('Undo ranking');
    assert.equal(await draft(), inboxBaseline);
    await tiles.first().tap();
    assert.ok(await page.getByRole('dialog', { name: 'Move to position' }).isVisible());
    await tap('Cancel');
    await openNeighbors();
    await tap('Novel 11');
    await tap('Apply changes');
    const reviewed = model.readArchive(await draft()).years[0].boards[0];
    assert.deepEqual(reviewed.lists.experienced.map(row => row.id), [1, 2, 3, 4, 5, 6, 7, 8, 9, 11, 10, 12, 13, 14]);
    assert.deepEqual(reviewed.lists.origin, list.lists.origin);
    await tap('Undo ranking');
    assert.equal(await draft(), inboxBaseline);
    await search.fill('');
    const baseline = await draft();
    await page.getByRole('button', { name: /Add pick to Read/ }).first().tap();
    await page.locator('.card-ranking-editor summary').tap();
    await page.getByLabel('Reuse a ranking from this category').selectOption('0');
    await tap('Copy entries');
    assert.equal(await page.getByLabel('Ranking name').inputValue(), 'Chapters');
    const nested = page.getByLabel('Entries, one per line from first to last');
    assert.equal(await nested.inputValue(), 'Two\nOne\nThree');
    await nested.fill('Only copy');
    await tap('Cancel');
    await page.getByRole('button', { name: /Add pick to Read/ }).first().tap();
    await page.getByLabel('Pick title').fill('Fictional sequel');
    await page.locator('.card-ranking-editor summary').tap();
    await page.getByLabel('Reuse a ranking from this category').selectOption('0');
    await tap('Copy entries');
    await nested.fill('Three\nTwo');
    await tap('Save pick');
    const copied = model.readArchive(await draft()).years[0].boards[0];
    assert.deepEqual(copied.picks[1], list.picks[1]);
    assert.deepEqual(copied.picks.at(-1).ranking.entries, ['Three', 'Two']);
    assert.equal(copied.picks.at(-1).rating, undefined);
    assert.equal(copied.picks.at(-1).mediaOrigin, undefined);
    assert.equal(copied.lists.experienced.at(-1).tier, model.unranked);
    await page.setInputFiles('#archive-file', {
      name: 'restore.json', mimeType: 'application/json', buffer: Buffer.from(baseline),
    });
    await tap('Replace archive');
    await page.locator('#board-nav').getByRole('button', { name: 'Books', exact: true }).tap();
    assert.equal(await draft(), baseline);
    await tap('Rank several');
    await tap('Select all');
    await tap('Cancel');
    assert.equal(await draft(), baseline);
    await tap('Rank several');
    await tap('Select all');
    await tap('Rank selected');
    const batch = model.readArchive(await draft()).years[0].boards[0];
    assert.deepEqual(batch.lists.experienced.slice(-2), [{ id: 13, tier: 'A' }, { id: 14, tier: 'A' }]);
    assert.deepEqual(batch.picks, list.picks);
    assert.deepEqual(batch.lists.origin, list.lists.origin);
    const batchFile = await downloaded(page, () => page.tap('#save-archive'));
    assert.deepEqual(model.readArchive(await readFile(batchFile, 'utf8')).years[0].boards[0], batch);
    await tap('Undo ranking');
    assert.equal(await draft(), baseline);
    await tap('Review Top 10');
    await tap('Swap picks');
    assert.equal(model.readArchive(await draft()).years[0].boards[0].lists.experienced[9].id, 11);
    await tap('Undo ranking');
    assert.equal(await draft(), baseline);
    await tap('Review Top 10');
    await tap('Cancel');
    assert.equal(await draft(), baseline);
    await tap('Review Top 10');
    await page.getByLabel('Nominee 1').selectOption('14');
    await page.getByLabel('Challenger').selectOption('14');
    await tap('Swap picks');
    const swapped = await draft();
    const saved = model.readArchive(swapped).years[0].boards[0];
    assert.equal(saved.lists.experienced[9].id, 14);
    assert.deepEqual(saved.lists.experienced[13], { id: 10, tier: model.unranked });
    assert.deepEqual(saved.lists.origin, list.lists.origin);
    await tap('Countdown');
    await page.getByLabel('How many to reveal?').fill('3');
    await tap('Guess the podium');
    for (const [i, item] of saved.lists.experienced.slice(0, 3).entries()) {
      await page.getByLabel('Your #' + (i + 1)).selectOption(String(item.id));
    }
    await tap('Lock in guesses');
    assert.doesNotMatch(await page.locator('dialog').innerText(), /Novel|Fictional|Private detail/);
    await page.keyboard.press('ArrowRight');
    await tap('Reveal #2');
    await tap('Reveal #1');
    assert.match(await page.locator('dialog').innerText(), /Exact match/);
    await tap('Finish');
    assert.equal(await draft(), swapped);
    const plans = structuredClone(large);
    const movies = plans.years[0].boards[0];
    movies.name = 'Movies';
    movies.picks[1].context = 'Trakt log only: 2026-01-01T00:00:00.000Z. Exact viewing date unknown.';
    delete movies.picks[1].mediaOrigin;
    Object.assign(movies.picks[2], { title: 'Cloud Garden', originYear: 2021,
      mediaOrigin: { provider: 'letterboxd', id: 'boxd.it/Garden', date: '2026-01-01', rating: null } });
    for (const [i, runtimeMinutes] of [110, 115, 116, 90].entries()) {
      Object.assign(movies.picks[i], { runtimeMinutes, genres: [i === 3 ? 'Drama' : 'Comedy'] });
    }
    const sets = structuredClone(movies);
    sets.name = 'Live sets';
    sets.kind = 'event';
    plans.years[0].boards.push(sets);
    await page.setInputFiles('#archive-file', {
      name: 'plans.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(plans)),
    });
    await tap('Replace archive');

    await page.locator('#board-nav').getByRole('button', { name: 'Movies', exact: true }).tap();
    await page.getByRole('button', { name: /Add pick to Watched/ }).first().tap();
    await tap('Paste a list');
    const beforePaste = await draft();
    await page.getByLabel('Titles', { exact: true }).fill('First trial\nSecond trial');
    await tap('Add picks');
    assert.notEqual(await draft(), beforePaste);
    await tap('Undo import');
    assert.equal(await draft(), beforePaste);
    assert.equal(await page.getByRole('button', { name: 'Undo import' }).count(), 0);
    await page.getByRole('button', { name: /Add pick to Watched/ }).first().tap();
    await tap('Import CSV');
    const filmsCsv = [
      'Const,Title,Title Type,Date Rated,Your Rating,Year,Directors',
      'tt9000011,North Sky,Movie,2026-01-02,6,2021,"Aster Gray, Sunny Pine"',
      'tt9000012,Blue Roof,Movie,2026-01-02,5,2020,Jamie Vale',
      'tt9000011,North Sky,Movie,2026-05-12,8,2021,"Aster Gray, Sunny Pine"',
    ].join('\n');
    await page.locator('dialog input[type=file]').setInputFiles({
      name: 'film.csv', mimeType: 'text/csv', buffer: Buffer.from(filmsCsv),
    });
    await page.getByRole('checkbox', { name: /Blue Roof/ }).check();
    await page.getByLabel('Filter by director').selectOption({ label: 'Sunny Pine' });
    assert.equal(await page.getByRole('checkbox', { name: /Blue Roof/ }).count(), 0);
    assert.equal(await page.locator('dialog .media-review input:checked').count(), 0);
    assert.equal(await page.getByRole('checkbox', { name: /North Sky/ }).count(), 1);
    await page.getByRole('checkbox', { name: /North Sky/ }).check();
    await tap('Add selected');
    const picksAfter = model.readArchive(await draft()).years[0].boards[0];
    assert.equal(picksAfter.picks.length, movies.picks.length + 1);
    assert.equal(picksAfter.picks.at(-1).credit, 'Aster Gray, Sunny Pine');
    assert.equal(picksAfter.lists.experienced.at(-1).tier, model.unranked);
    await tap('Undo import');
    assert.equal(await draft(), beforePaste);
    const cards = page.locator('.lane[data-lens="experienced"] .pick-content');
    assert.doesNotMatch((await cards.allTextContents()).join(' '), /Trakt/);
    assert.match((await cards.allTextContents()).join(' '), /No IMDb or Letterboxd rating imported/);
    const garden = cards.filter({ hasText: 'Cloud Garden' });
    assert.match(await garden.innerText(), /no score imported/);
    await page.getByRole('button', { name: /Add pick to Watched/ }).first().tap();
    await tap('Import CSV');
    await page.locator('dialog input[type=file]').setInputFiles({
      name: 'ratings.csv', mimeType: 'text/csv',
      buffer: Buffer.from(filmsCsv.replace('North Sky', 'Cloud Garden')),
    });
    const confirm = page.getByRole('checkbox', { name: /Confirm same movie.*Cloud Garden/ });
    assert.equal(await confirm.isChecked(), false);
    await confirm.check();
    await tap('Add selected');
    assert.match(await garden.innerText(), /IMDb 6\/10 · rated 2026-01-02/);
    assert.match(await garden.innerText(), /Letterboxd .*watched 2026-01-01/);
    assert.ok(await garden.evaluate(node => node.scrollWidth <= node.clientWidth + 1));
    const linked = model.readArchive(await readFile(await downloaded(page, () => page.tap('#save-archive')), 'utf8'));
    const expected = model.readArchive(beforePaste);
    expected.years[0].boards[0].picks[2].secondOrigin =
      { provider: 'imdb', id: 'tt9000011', date: '2026-01-02', rating: 6 };
    assert.deepEqual(linked, expected);
    await tap('Undo import');
    assert.equal(await draft(), beforePaste);
    await page.getByRole('button', { name: /Add pick to Watched/ }).first().tap();
    await tap('Import CSV');
    await page.locator('dialog input[type=file]').setInputFiles({
      name: 'Films.csv', mimeType: 'text/csv', buffer: Buffer.from([
        'Title,Release year,IMDb ID,IMDb / 10,IMDb date rated,Letterboxd URL,Letterboxd / 5,Letterboxd date rated,Last watched (Letterboxd)',
        'Cloud Garden,2021,tt9000011,6,2026-01-02,https://boxd.it/Garden,4,2026-01-03,',
        'Other,2021,tt9000012,7,2026-01-03,,,,',
      ].join('\n')),
    });
    await tap('Select all');
    assert.equal(await page.locator('dialog input:checked').count(), 1);
    assert.ok(await page.getByLabel('Import into').isDisabled());
    await tap('Add selected');
    assert.deepEqual(model.readArchive(await draft()), expected);
    await tap('Undo import');
    assert.equal(await draft(), beforePaste);
    const beforePlans = await draft();
    await tap('Double feature');
    const summary = page.locator('dialog [role=status]');
    assert.match(await summary.innerText(), /115 min/);
    assert.doesNotMatch(await summary.innerText(), /116 min/);
    assert.match(await summary.innerText(), /Change of pace/);
    assert.match(await summary.innerText(), /Unknown runtime/);
    await tap('Close dialog');
    await page.locator('#board-nav').getByRole('button', { name: 'Live sets', exact: true }).tap();
    await tap('Plan a split');
    assert.match(await summary.innerText(), /Time unknown/);
    const times = ['23:00', '00:30', '23:45', '01:00', '00:05'];
    for (const [i, value] of times.entries()) await page.locator('dialog input[type=time]').nth(i).fill(value);
    assert.match(await summary.innerText(), /65 min at the first set · 45 min at the second/);
    await page.getByLabel('Walking minutes').fill('55');
    assert.match(await summary.innerText(), /Impossible transfer/);
    await tap('Close dialog');
    assert.equal(await draft(), beforePlans);
    const history = structuredClone(fixture);
    const older = structuredClone(history.years[0]);
    older.year = 2025;
    for (const pick of older.boards[0].picks) pick.experiencedYear = 2025;
    older.boards[0].lists.experienced.reverse();
    history.years.push(older);
    await page.setInputFiles('#archive-file', {
      name: 'years.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(history)),
    });
    await tap('Replace archive');
    const beforeYears = await draft();
    await page.locator('#board-nav').getByRole('button', { name: 'Books', exact: true }).tap();
    await tap('Compare backup');
    const backupInput = page.getByLabel('Backup to compare');
    const compareFile = data => backupInput.setInputFiles({
      name: 'previous.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(data)),
    });
    const prior = structuredClone(fixture);
    prior.years[0].boards[0].lists.experienced.reverse();
    await compareFile(prior);
    await page.locator('dialog [role=status]').getByText(/2 shared/).waitFor();
    assert.match(await page.locator('dialog [role=status]').innerText(), /1 up · 1 down · 0 unchanged/);
    await page.getByLabel(/Show changes only/).check();
    assert.match(await page.locator('dialog').innerText(), /#1 → #2 · down 1/);
    assert.match(await page.locator('dialog').innerText(), /#2 → #1/);
    await page.locator('dialog select').last().selectOption('origin');
    assert.match(await page.locator('dialog').innerText(), /0 shared/);
    await compareFile(model.emptyArchive());
    await page.locator('dialog [role=alert]').getByText(/no page/).waitFor();
    assert.equal(await page.locator('dialog details').count(), 0);
    await tap('Done');
    assert.equal(await draft(), beforeYears);
    await tap('Compare years');
    assert.match(await summary.innerText(), /2 shared/);
    assert.match(await page.locator('dialog').innerText(), /#2 → #1/);
    await page.locator('dialog select').last().selectOption('origin');
    assert.match(await summary.innerText(), /0 shared/);
    await tap('Close dialog');
    assert.equal(await draft(), beforeYears);
    await tap('All-time favorites');
    await page.locator('#board-nav').getByRole('button', { name: 'Movies', exact: true }).tap();
    const evidence = [
      'Title,Credit,source_id,page_or_region,source_row,category,rank_as_written,tie_or_tier,score_as_written,rubric_reference,date_as_written,date_precision,verified_date_or_range,candidate_id',
      'Sample Lake,Example Director,Demo,A,4,Movies,3,Tied,4/5,Legacy,December,day,2025-12-25,item-four',
    ].join('\n');
    const originalSnapshot = await draft();
    await tap('Import to Movies');
    await page.locator('dialog textarea').fill(evidence);
    await tap('Preview rows');
    assert.match(await page.locator('dialog').innerText(), /2025-12-25/);
    assert.match(await page.locator('dialog').innerText(), /Row 4 · ID item-four · Rank 3 · Tied · Score 4\/5/);
    await tap('Cancel');
    assert.equal(await draft(), originalSnapshot);
    await tap('Import to Movies');
    await page.locator('dialog textarea').fill(evidence);
    await tap('Preview rows');
    await tap('Select all');
    await tap('Add selected');
    const snapshotDraft = await draft();
    const destination = model.readArchive(snapshotDraft).allTime.boards.find(item => item.name === 'Movies');
    assert.equal(destination.picks[0].experiencedYear, null);
    assert.equal(destination.lists.experienced[0].tier, model.unranked);
    assert.doesNotMatch(snapshotDraft, /item-four|Legacy|2025-12-25/);
    await tap('Import to Movies');
    await page.locator('dialog textarea').fill(evidence);
    await tap('Preview rows');
    assert.ok(await page.getByRole('button', { name: 'Add selected' }).isDisabled());
    await tap('Cancel');
    assert.equal(await draft(), snapshotDraft);
    await tap('Import to Movies');
    const pasted = page.locator('dialog textarea');
    await pasted.fill('Title,Status\nLake,seen\nLake,seen\nSand,watchlist');
    await tap('Preview rows');
    await page.locator('dialog details summary').filter({ hasText: 'Review import warnings (2)' }).tap();
    assert.match(await page.locator('dialog details').innerText(), /Record 3 · Lake · Repeated from record 2/);
    assert.match(await page.locator('dialog details').innerText(), /Record 4 · Sand · Pending status/);
    await pasted.fill('Title,Status,Personal score,Tier\nSky,seen,4/5,Gold');
    await tap('Preview rows');
    await page.locator('dialog details summary').filter({ hasText: 'Review import warnings (2)' }).tap();
    assert.match(await page.locator('dialog details').innerText(), /Ignored score/);
    assert.match(await page.locator('dialog details').innerText(), /Unknown tier/);
    await pasted.fill('Title,Status\nSky,seen');
    assert.equal(await page.locator('dialog details').count(), 0);
    await tap('Cancel');
    assert.equal(await draft(), snapshotDraft);
    await tap('Undo import');
    assert.equal(await draft(), originalSnapshot);
    const priorMerge = await draft();
    const mergeFixture = model.emptyArchive();
    mergeFixture.years.push(model.makeYear(2035));
    mergeFixture.allTime = model.makeAllTime();
    for (const board of mergeFixture.years[0].boards.slice(0, 2)) {
      model.savePick(board, 2035, null, { title: 'Trial ' + board.name, note: '' }, { experienced: model.unranked });
    }
    model.savePick(mergeFixture.allTime.boards[0], null, null, { title: 'All-time trial', note: '' }, { experienced: 'S' });
    const previewMerge = () => page.setInputFiles('#merge-file', {
      name: 'combine.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(mergeFixture)),
    });
    // A slower Open must never supersede the more recent Merge review.
    await page.evaluate(() => {
      const read = File.prototype.text;
      File.prototype.text = function () {
        File.prototype.text = read;
        return new Promise(resolve => { window.finishOpen = () => resolve(read.call(this)); });
      };
    });
    await page.setInputFiles('#archive-file', {
      name: 'late.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(mergeFixture)),
    });
    await previewMerge();
    await page.getByRole('checkbox', { name: /2035.*Movies/ }).waitFor();
    await page.evaluate(() => window.finishOpen());
    assert.match(await page.locator('dialog').innerText(), /combine.json/);
    const mergeAction = page.locator('dialog button[type=submit]');
    assert.ok(await mergeAction.isDisabled());
    await tap('Select all');
    assert.match(await page.locator('dialog [role=status]').innerText(), /3 new cards/);
    await tap('Clear selection');
    assert.ok(await mergeAction.isDisabled());
    await tap('Cancel');
    assert.equal(await draft(), priorMerge);
    await previewMerge();
    await page.getByRole('checkbox', { name: /2035.*Movies/ }).check();
    assert.match(await page.locator('dialog [role=status]').innerText(), /1 new card ·/);
    await mergeAction.tap();
    const partial = model.readArchive(await draft());
    assert.deepEqual(partial.allTime, model.readArchive(priorMerge).allTime);
    assert.deepEqual(partial.years.find(year => year.year === 2035).boards.map(board => board.name), ['Movies']);
    await previewMerge();
    await page.getByRole('checkbox', { name: /2035.*Movies/ }).check();
    assert.ok(await mergeAction.isDisabled());
    await tap('Cancel');
    const tiered = structuredClone(fixture);
    const tierBoard = tiered.years[0].boards[0];
    tierBoard.format = 'tiers';
    tierBoard.lists.experienced.forEach(p => { p.tier = 'S'; });
    await page.setInputFiles('#archive-file', {
      name: 'tiers.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(tiered)),
    });
    await tap('Replace archive');
    await page.locator('#board-nav').getByRole('button', { name: 'Books', exact: true }).tap();
    const lane = page.locator('.lane[data-lens="experienced"]');
    await dragTile(page, lane.locator('.rank-tile').last(), lane.getByRole('list', { name: 'A tier picks' }));
    const tierResult = model.readArchive(await draft()).years[0].boards[0];
    assert.deepEqual(tierResult.lists.experienced.map(p => p.tier), ['S', 'A']);
    assert.deepEqual(tierResult.lists.origin, tierBoard.lists.origin);
    await tap('Undo ranking');
    assert.deepEqual(model.readArchive(await draft()), tiered);
    // Exercise long rankings with the keyboard, including the sticky footer.
    const long = structuredClone(fixture);
    const chapters = long.years[0].boards[0].picks[1].ranking;
    chapters.entries = Array.from({ length: 16 }, (_, i) => 'Chapter ' + (i + 1));
    await page.setInputFiles('#archive-file', {
      name: 'chapters.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(long)),
    });
    await tap('Replace archive');
    await page.locator('#board-nav').getByRole('button', { name: 'Books', exact: true }).tap();
    await page.locator('.card-ranking').first().press('Enter');
    await page.getByRole('button', { name: 'Reorder entries' }).press('Enter');
    await page.getByLabel('New position').fill('17');
    await page.keyboard.press('Enter');
    assert.match(await page.locator('dialog [role=alert]').innerText(), /between 1 and 16/);
    await page.getByLabel('New position').fill('1');
    const later = page.getByRole('button', { name: 'Move later: Chapter 1', exact: true });
    await later.focus();
    for (const step of [1, -1]) {
      for (let i = 1; i < 16; i++) {
        const position = step === 1 ? 1 + i : 16 - i;
        await page.keyboard.press('Enter');
        assert.equal(await page.locator('dialog [role=status]').innerText(),
          'Chapter 1 moved to position ' + position + ' of 16.');
        assert.ok(await page.evaluate(() => {
          const active = document.activeElement;
          const rect = active.getBoundingClientRect();
          return active.getAttribute('aria-label')?.endsWith(': Chapter 1') &&
            rect.top >= 0 && rect.bottom <= document.querySelector('.dialog-actions').getBoundingClientRect().top &&
            active.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2));
        }), 'Visible keyboard focus at position ' + position);
      }
    }
    await page.keyboard.press('Escape');
    assert.ok(await page.locator('.card-ranking').first().evaluate(node => node === document.activeElement));
    assert.deepEqual(model.readArchive(await draft()), long);
    await checkFilteredAlbums(page, tap, draft, desktop);
    await checkScoreOrder(page, tap, draft);
    await checkFavoriteDays(page, tap, draft);
    await checkRollover(page, tap, draft);
    await checkEventLists(page, tap, draft);
    await checkSpot(page, tap, draft, desktop);
    assert.deepEqual(unexpected, []);
    assert.deepEqual(errors, []);
    console.log((desktop ? '1366 × 768' : '320 × 568') + ' offline workflows passed.');
  } finally {
    await browser.close();
  }
}

check(false).then(() => check(true)).catch(error => {
  console.error(error);
  process.exitCode = 1;
});
