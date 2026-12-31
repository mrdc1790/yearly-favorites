'use strict';

// The history provider owns the journal. Keep only date membership in the calendar.
function calendarMonths(year, dates) {
  if (!Number.isInteger(year) || year < 1900 || year > 9999) throw new RangeError('Invalid year');
  const history = new Set(dates);
  return Array.from({ length: 12 }, (_, month) => {
    const first = new Date(Date.UTC(year, month, 1));
    const length = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    const days = Array.from({ length }, (_, index) => {
      const date = new Date(Date.UTC(year, month, index + 1)).toISOString().slice(0, 10);
      return { date, hasHistory: history.has(date) };
    });
    return { offset: first.getUTCDay(), days };
  });
}

function createDaysBoard(model) {
  return model.makeBoard({ name: 'Favorite Days', kind: 'experience', format: 'ranked', color: 'gold' });
}

function nominateDay(model, board, year, date, title) {
  const valid = calendarMonths(year, []).some(month => month.days.some(day => day.date === date));
  if (!valid) throw new RangeError('Choose a date in this year.');
  const existing = board.picks.find(pick => pick.note === date);
  return model.savePick(board, year, existing?.id, { title, note: date }, { experienced: model.tiers[0] });
}

// Only a private preview may resolve date references. Sharing requires a separate
// affirmative selection and projects titles alone, even for approved entries.
function dayChapter(model, board, approved = new Set()) {
  const picks = new Map(board.picks.map(pick => [pick.id, pick]));
  return model.orderedList(board, 'experienced')
    .filter(entry => entry.tier !== model.unranked && approved.has(entry.id))
    .map(entry => picks.get(entry.id).title);
}

if (typeof module === 'object') module.exports = { historyTitles, calendarMonths, createDaysBoard, nominateDay, dayChapter };

function historyTitles(data, year) {
  if (!Array.isArray(data?.experiences)) throw new Error('Choose a Journal Companion JSON export.');
  const dates = new Set(calendarMonths(year, []).flatMap(month => month.days.map(day => day.date)));
  const titles = new Map();
  for (const entry of data.experiences) {
    if (typeof entry?.title !== 'string') continue;
    const date = entry.title.slice(0, 10);
    if (!dates.has(date) || /\d/.test(entry.title.charAt(10))) continue;
    if (!titles.has(date)) titles.set(date, []);
    titles.get(date).push(entry.title);
  }
  return titles;
}

function favoriteDaysDialog(page) {
  const board = page.favoriteDays ?? createDaysBoard(model);
  const panel = makeDialog(page.year + ' · Favorite Days',
    'Choose any day. Optionally open a private Journal Companion JSON file with YYYY-MM-DD titles. Highlighted memories last until you close this window.');
  const file = input('file', '', { accept: '.json' });
  const status = element('p', 'Sunday first · ● memory · ★ nominated', 'form-help');
  status.setAttribute('role', 'status');
  const calendar = element('div', undefined, 'days-calendar');
  const ranking = element('div');
  const editor = element('div');
  const memories = element('div');
  memories.style.overflowWrap = 'anywhere';
  const picks = new Map(board.picks.map(pick => [pick.note, pick]));
  let history = new Map();
  let selected;
  function showMemories() {
    memories.replaceChildren();
    for (const memory of history.get(selected) ?? []) memories.append(element('p', memory));
  }
  file.addEventListener('change', async () => {
    const source = file.files[0];
    history.clear();
    showMemories();
    draw();
    panel.error.textContent = '';
    if (!source) return;
    const current = () => dialog.open && file.isConnected && file.files[0] === source;
    try {
      const text = await source.text();
      if (!current()) return;
      const titles = historyTitles(JSON.parse(text), page.year);
      history = titles;
      panel.error.textContent = titles.size ? '' : 'No dated titles found for this year.';
      draw();
      showMemories();
    } catch {
      if (!current()) return;
      panel.error.textContent = 'Could not read this file. Choose a Journal Companion JSON export.';
    }
  });

  function save() {
    page.favoriteDays = board;
    picks.clear();
    for (const pick of board.picks) picks.set(pick.note, pick);
    changed('Favorite Days updated.');
    draw();
  }

  function edit(date) {
    selected = date;
    const pick = picks.get(date);
    const title = input('text', pick?.title ?? '');
    editor.replaceChildren(element('h3', date), memories);
    showMemories();
    const commit = button(pick ? 'Save title' : 'Nominate day', () => {
      if (!title.value.trim()) {
        panel.error.textContent = 'Enter a title for the day.';
        return;
      }
      nominateDay(model, board, page.year, date, title.value);
      panel.error.textContent = '';
      save();
      edit(date);
    }, 'primary');
    title.addEventListener('keydown', event => {
      if (event.key === 'Enter' && !event.isComposing) {
        event.preventDefault();
        commit.click();
      }
    });
    editor.append(field('Your title', title), commit);
    if (pick) editor.append(button('Remove nomination', () => {
      model.removePick(board, pick.id);
      save();
      edit(date);
    }, 'quiet'));
    title.focus();
  }

  function draw() {
    ranking.replaceChildren(element('h3', 'Private yearbook · Favorite Days'));
    const order = model.orderedList(board, 'experienced');
    if (!order.length) ranking.append(element('p', 'Choose a date below to nominate it.'));
    order.forEach(({ id }, index) => {
      const pick = board.picks.find(item => item.id === id);
      const row = element('div', undefined, 'actions');
      row.append(button((index + 1) + '. ' + pick.title + ' · ' + pick.note, () => edit(pick.note), 'quiet'));
      for (const step of [-1, 1]) {
        if (!order[index + step]) continue;
        const label = step < 0 ? 'Up' : 'Down';
        row.append(button(label, () => {
          const target = order[index + (step < 0 ? -1 : 2)];
          model.movePick(board, 'experienced', id, target?.id ?? null, model.tiers[0]);
          save();
          ranking.querySelectorAll('.actions')[index + step].querySelector('button').focus();
        }, 'small', label + ' · ' + pick.title));
      }
      ranking.append(row);
    });
    calendar.replaceChildren();
    for (const month of calendarMonths(page.year, history.keys())) {
      const section = element('section');
      const name = new Date(month.days[0].date).toLocaleString('en', { month: 'long', timeZone: 'UTC' });
      section.append(element('h3', name));
      const grid = element('div', undefined, 'days-grid');
      for (let i = 0; i < month.offset; i++) grid.append(element('span'));
      for (const { date, hasHistory } of month.days) {
        const mark = picks.has(date) ? '★' : hasHistory ? '●' : '';
        const day = button(Number(date.slice(-2)) + mark, () => edit(date), 'small',
          date + (hasHistory ? ' memory' : '') + (picks.has(date) ? ' nominated' : ''));
        grid.append(day);
      }

      section.append(grid);
      calendar.append(section);
    }
  }
  panel.body.append(field('Open private history', file), ranking, editor, status, calendar);
  panel.footer.append(button('Done', () => dialog.close()));
  draw();
  dialog.addEventListener('close', () => {
    history.clear();
    memories.replaceChildren();
    calendar.replaceChildren();
    editor.replaceChildren();
    file.value = '';
  }, { once: true });
  panel.open();
}
