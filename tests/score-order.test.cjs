const assert = require('node:assert/strict');
const test = require('node:test');
const model = require('../src/model.js');
const { scoreOrder } = require('../src/ranking.js');

function fixture() {
  const page = model.makeYear(2027);
  const board = page.boards.find(item => item.name === 'Live sets');
  for (const [index, rating] of [0, null, 6.25, 8, 8, 4, 5].entries()) {
    model.savePick(board, 2027, null, { title: 'Set ' + index, rating, note: 'Keep' },
      { experienced: index < 5 ? 'A' : model.unranked, origin: 'S' });
  }
  return { board, page };
}

test('score order keeps ties, hidden slots and manual exclusions, and only uses the personal score', () => {
  const { board, page } = fixture();
  board.picks[1].mediaOrigin = { provider: 'imdb', id: 'tt1234567', rating: 10, date: '2027-03-04' };
  const before = structuredClone(board);
  const next = scoreOrder(board, 'experienced', new Set([1, 4, 5]));
  assert.deepEqual(next.map(row => row.id), [4, 2, 3, 5, 1, 6, 7]);
  assert.deepEqual(board, before);
  assert.throws(() => scoreOrder(board, 'experienced', new Set([2])), /scored/);
  assert.throws(() => scoreOrder(board, 'experienced', new Set([1, 6])), /separately/);
  board.lists.experienced = next;
  const data = { ...model.emptyArchive(), years: [page] };
  assert.deepEqual(model.readArchive(JSON.stringify(data)), data);
  assert.deepEqual(board.picks, before.picks);
  assert.deepEqual(board.lists.origin, before.lists.origin);
});

test('appending scored candidates keeps ranked picks and remaining unranked order', () => {
  const { board } = fixture();
  const next = scoreOrder(board, 'experienced', new Set([6, 7]));
  assert.deepEqual(next.slice(0, 5), board.lists.experienced.slice(0, 5));
  assert.deepEqual(next.slice(-2), [{ id: 7, tier: 'A' }, { id: 6, tier: 'A' }]);
  assert.deepEqual(scoreOrder(board, 'experienced', new Set([7])).at(-2), { id: 6, tier: model.unranked });
});

test('tier boundaries are inclusive, strictly descending and limited to selected records', () => {
  const { board } = fixture();
  board.format = 'tiers';
  const ids = new Set([1, 3, 4, 6]);
  for (const bad of [[], [9, 7, 7, 1], [9, 8, 4, 0], [11, 8, 6, 4], [10, NaN, 5, 1]]) {
    assert.throws(() => scoreOrder(board, 'experienced', ids, bad), /minimums/);
  }
  const next = scoreOrder(board, 'experienced', ids, [8, 7, 6.25, 3]);
  assert.deepEqual(next.map(row => row.tier), ['D', 'A', 'B', 'S', 'A', 'C', model.unranked]);
  assert.deepEqual(next.map(row => row.id), board.lists.experienced.map(row => row.id));
});
