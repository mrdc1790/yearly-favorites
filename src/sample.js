'use strict';

// This experiment lives only for the lifetime of its dialog.
function sampleHierarchy() {
  const shows = [
    { name: 'Season 2', titles: ['Last Crossing', 'Fog Horn', 'Morning Shift'] },
    { name: 'Season 1', titles: ['New Crew', 'Pier Nine', 'Rough Water'] },
  ];
  const albums = [
    { name: 'Open Late', titles: ['Streetlight', 'Blue Taxi', 'Daybreak'] },
    { name: 'Garden Radio', titles: ['Seedling', 'Window Box', 'Sun Room'] },
  ];
  const scoreOptions = [['', 'No score'], ...Array.from({ length: 21 }, (_, i) =>
    [String(i / 2), (i / 2) + ' / 10'])];
  for (const group of [...shows, ...albums]) {
    group.titles = group.titles.map(name => ({ name, score: '' }));
  }
  const panel = makeDialog('Try deeper rankings',
    'Fictional practice only. Move a season or album, then open it to rank episodes or tracks. Optional scores never change the order. Closing resets this exercise.');
  const view = element('div');
  const notice = element('p', '', 'form-help');
  notice.setAttribute('role', 'status');
  function draw(group, parent, focusIndex = 0) {
    const name = group === shows ? 'Second Ferry' : 'Glass Orchard';
    const entries = parent ? parent.titles : group;
    const heading = element('h3', parent ? name + ' · ' + parent.name : name);
    const list = element('ol', undefined, 'card-ranking-list');
    view.replaceChildren(heading, list);
    notice.textContent = '';
    if (parent) view.append(button('Back to ' + name, () => draw(group, null, group.indexOf(parent)), 'small'));
    for (const [i, item] of entries.entries()) {
      const title = item.name;
      const row = element('li');
      const controls = element('div', undefined, 'card-ranking-row');
      controls.append(parent ? element('span', title) : button(title, () => draw(group, item), 'small'));
      const move = button('Move up', () => {
        [entries[i], entries[i - 1]] = [entries[i - 1], entries[i]];
        draw(group, parent, i - 1);
        notice.textContent = title + ' moved to position ' + i + ' of ' + entries.length + '.';
      }, 'small', 'Move up: ' + title);
      move.disabled = i === 0;
      controls.append(move);
      row.append(controls);
      if (parent) {
        const score = select(scoreOptions, item.score);
        score.addEventListener('change', () => { item.score = score.value; });
        row.append(field('Score for ' + title, score));
      }
      list.append(row);
    }
    heading.tabIndex = -1;
    (list.children[focusIndex].querySelector('button:enabled, select') || heading).focus();
  }
  const tv = button('TV seasons', () => draw(shows), 'small');
  panel.body.append(tv, button('Music albums', () => draw(albums), 'small'), view, notice);
  panel.footer.append(button('Done', () => dialog.close(), 'quiet'));
  draw(shows);
  panel.open(tv);
}

function exampleArchive() {
  const archive = BoardModel.emptyArchive();
  const year = BoardModel.makeYear(2026);
  year.title = 'A year worth replaying';
  year.intro = 'First watches, long drives, and a few things I kept coming back to.';
  const previous = BoardModel.makeYear(2025);
  previous.title = 'The quiet season';
  previous.intro = 'A short list for a slow winter.';
  archive.years.push(year, previous);

  function add(yearPage, boardName, title, note, originYear, placements, details = {}) {
    const board = yearPage.boards.find(item => item.name === boardName);
    return BoardModel.savePick(board, yearPage.year, null, { title, note, originYear, ...details }, placements);
  }

  add(year, 'Movies', 'Signals from Brindle Pier', 'First watch this year. I kept thinking about the last call from the lighthouse.', 1994, { experienced: 'A' });
  add(year, 'Movies', 'The Quiet Floor', 'The funniest thing I watched about people refusing to talk to each other.', 2026, { experienced: 'A', origin: 'A' });
  const matinee = add(year, 'Movies', 'The Last Matinee', 'The projectionist runs the last reel while the room slowly fills up.', 2026, { experienced: 'A', origin: 'A' });
  BoardModel.movePick(year.boards[0], 'origin', matinee, year.boards[0].lists.origin[0].id, null);
  add(year, 'TV shows', 'Second Ferry', 'I would watch a whole extra episode about the night crew.', 2026,
    { experienced: 'A', origin: 'A' }, { ranking: { name: 'Seasons', entries: ['Season 2', 'Season 1'] } });
  add(year, 'Books', 'The Other Coast', 'The first book I finished on the train this year.', 2018, { experienced: 'A' });
  add(year, 'Albums', 'Open Late', 'On repeat every time I drove home after dark.', 2026, { experienced: 'S', origin: 'A' },
    { credit: 'Glass Orchard', genres: ['Electronic', 'House'] });
  add(year, 'Albums', 'First Frost', 'A winter record that still sounded right in April.', 2021, { experienced: 'A' },
    { credit: 'Paper Pines', genres: ['Indie rock'] });
  BoardModel.changeFormat(year.boards.find(board => board.name === 'Albums'), 'tiers');
  add(year, 'Live sets', 'Night Signal', 'The crowd carried the hook when the music cut out.', 2026, { experienced: 'A', origin: 'A' },
    { context: 'Lantern Field', genres: ['House'] });
  add(year, 'Festivals', 'Lantern Field', 'Stayed for the last set and took the slow train home.', 2026, { experienced: 'A', origin: 'A' });
  add(year, 'Vacations and trips', 'A long weekend on the coast', 'We stayed for breakfast after the storm. Best decision of the trip.', null,
    { experienced: 'A' }, { context: 'The coast', trip: { start: '2026-07-10', end: '2026-07-12', companions: ['Riley', 'Sam'] } });
  add(previous, 'Movies', 'One More Showing', 'The audience applauding the closing credits felt like part of the movie.', 2025, { experienced: 'A', origin: 'A' });
  add(previous, 'Vacations and trips', 'The cabin weekend', 'The lights went out and we finished dinner by lantern light.', null, { experienced: 'A' });
  archive.allTime = BoardModel.makeAllTime();
  const allSets = archive.allTime.boards.find(board => board.name === 'Live sets');
  for (const pick of year.boards.find(board => board.name === 'Live sets').picks) {
    BoardModel.savePick(allSets, null, null, pick, { experienced: 'A' });
  }
  return archive;
}
