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

if (typeof module === 'object') module.exports = { datedPicks, historyTitles, calendarMonths, createDaysBoard, nominateDay, dayChapter };

// Derived for this calendar only. Never promote a rating or review to a viewing.
function datedPicks(model, page) {
  const days = calendarMonths(page.year, []).flatMap(month => month.days.map(day => day.date));
  const allowed = new Set(days);
  const index = new Map();
  function add(date, label) {
    if (!allowed.has(date)) return;
    if (!index.has(date)) index.set(date, []);
    index.get(date).push(label);
  }
  for (const board of page.boards) {
    const experienced = new Set(board.lists.experienced.map(row => row.id));
    for (const pick of board.picks) {
      if (!experienced.has(pick.id)) continue;
      for (const source of model.mediaSources(pick)) {
        if (source.provider === 'letterboxd') add(source.date, 'Watched · ' + pick.title);
        if (source.provider === 'goodreads') add(source.date, 'Read · ' + pick.title);
      }
      if (board.kind === 'event') {
        const context = pick.context?.trim() ?? '';
        const label = board.name + ' · ' + pick.title;
        if (allowed.has(context)) add(context, label);
        else if (model.key(board.name) === 'live sets') {
          // Rankings exports one US date, alone or after a festival label.
          const dates = context.match(/\b(?:\d{4}-\d\d-\d\d|\d{1,2}\/\d{1,2}\/\d{4})\b/g) ?? [];
          if (dates.length !== 1 || !(context === dates[0] || context.endsWith(' · ' + dates[0]))) continue;
          const [month, day, year] = dates[0].split('/');
          add(year ? year + '-' + month.padStart(2, '0') + '-' + day.padStart(2, '0') : dates[0], label);
        }
      }
      if (pick.trip?.start) {
        for (const date of days) {
          if (date >= pick.trip.start && date <= (pick.trip.end || pick.trip.start)) add(date, 'Trip · ' + pick.title);
        }
      }
    }
  }
  return index;
}

function historyTitles(data, year) {
  if (!Array.isArray(data?.experiences)) throw new Error('Choose a Journal Companion JSON export.');
  const dates = new Set(calendarMonths(year, []).flatMap(month => month.days.map(day => day.date)));
  const titles = new Map();
  for (const entry of data.experiences) {
    if (typeof entry?.title !== 'string' || !entry.title.trim()) continue;
    // The export's chronology is sortDate in milliseconds, not creation time.
    let date = entry.title.slice(0, 10);
    if (entry.sortDate != null) {
      if (!Number.isSafeInteger(entry.sortDate) || Math.abs(entry.sortDate) < 1e11 ||
          Math.abs(entry.sortDate) > 8.64e15) continue;
      date = new Date(entry.sortDate).toISOString().slice(0, 10);
    } else if (/\d/.test(entry.title.charAt(10))) continue;
    if (!dates.has(date)) continue;
    if (!titles.has(date)) titles.set(date, []);
    titles.get(date).push(entry.title);
  }
  return titles;
}

function favoriteDaysDialog(page) {
  const board = page.favoriteDays ?? createDaysBoard(model);
  const panel = makeDialog(page.year + ' · Favorite Days',
    'Choose a day or open private journal JSON. Dates use the export’s sort time in UTC. Check late nights before nominating. Closing clears the history.');
  const file = input('file', '', { accept: '.json' });
  const status = element('p', 'Sunday first · ● memory · ★ nominated', 'form-help');
  status.setAttribute('role', 'status');
  const calendar = element('div', undefined, 'days-calendar');
  const ranking = element('div');
  const editor = element('div');
  const memories = element('div');
  memories.style.overflowWrap = 'anywhere';
  const picks = new Map(board.picks.map(pick => [pick.note, pick]));
  const related = datedPicks(model, page);
  let history = new Map();
  let selected;
  let previous;
  const search = input('search', '', { autocomplete: 'off', placeholder: 'Word or date' });
  const results = select([], '');
  const browse = element('div', undefined, 'form-grid');
  browse.append(field('Find a memory', search), field('Matching days', results));
  function filterDates() {
    const term = search.value.trim().toLowerCase();
    const dates = new Set([...history.keys(), ...related.keys()]);
    browse.hidden = dates.size === 0;
    const matches = [...dates].sort().filter(date =>
      date.includes(term) || [history, related].some(source =>
        source.get(date)?.some(title => title.toLowerCase().includes(term))));
    results.replaceChildren(new Option(matches.length + (matches.length === 1 ? ' day' : ' days'), ''),
      ...matches.map(date => new Option(date, date)));
    results.disabled = !matches.length;
  }
  search.addEventListener('input', filterDates);
  search.addEventListener('keydown', event => {
    if (event.key === 'Enter' && !event.isComposing) {
      event.preventDefault();
      if (results.options.length === 2) edit(results.options[1].value);
      else if (!results.disabled) results.focus();
    }
  });
  results.addEventListener('change', () => {
    if (results.value) edit(results.value);
    results.value = '';
  });
  function showMemories() {
    memories.replaceChildren();
    for (const item of related.get(selected) ?? []) memories.append(element('p', item, 'form-help'));
    for (const memory of history.get(selected) ?? []) memories.append(element('p', memory));
  }
  file.addEventListener('change', async () => {
    const source = file.files[0];
    history.clear();
    search.value = '';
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

  function remember() {
    previous = JSON.stringify(board);
  }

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
      remember();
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
      remember();
      model.removePick(board, pick.id);
      save();
      edit(date);
    }, 'quiet'));
    title.focus();
  }

  function draw() {
    editor.hidden = calendar.hidden = status.hidden = false;
    sourceField.hidden = false;
    filterDates();
    ranking.replaceChildren(element('h3', 'Private yearbook · Favorite Days'));
    const order = model.orderedList(board, 'experienced');
    if (previous) ranking.append(button('Undo day change', () => {
      Object.assign(board, JSON.parse(previous));
      previous = null;
      save();
      if (selected) edit(selected);
      else ranking.querySelector('button')?.focus();
    }, 'small'));
    if (order.length > 1) ranking.append(button('Compare days', () => compare(order), 'small'));
    if (!order.length) ranking.append(element('p', 'Choose a date below to nominate it.'));
    order.forEach(({ id }, index) => {
      const pick = board.picks.find(item => item.id === id);
      const row = element('div', undefined, 'actions day-row');
      const open = button((index + 1) + '. ' + pick.title, () => edit(pick.note), 'quiet');
      open.append(element('time', pick.note));
      row.append(open);
      for (const step of [-1, 1]) {
        if (!order[index + step]) continue;
        const label = step < 0 ? 'Up' : 'Down';
        row.append(button(label, () => {
          const target = order[index + (step < 0 ? -1 : 2)];
          remember();
          model.movePick(board, 'experienced', id, target?.id ?? null, model.tiers[0]);
          save();
          ranking.querySelectorAll('.actions')[index + step].querySelector('button').focus();
        }, 'small', label + ' · ' + pick.title));
      }
      ranking.append(row);
    });
    calendar.replaceChildren();
    for (const month of calendarMonths(page.year, [...related.keys(), ...history.keys()])) {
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
  function compare(order) {
    sourceField.hidden = browse.hidden = editor.hidden = calendar.hidden = status.hidden = true;
    const ids = order.map(row => row.id);
    const labels = new Map(board.picks.map(pick => [pick.id, pick.title + ' · ' + pick.note]));
    const game = Ranking.neighborReview(ids);
    function review() {
      ranking.replaceChildren(element('h3', game.pair ? 'Which day comes first?' : 'Review the order'));
      const choices = element('div', undefined, 'faceoff');
      ranking.append(choices);
      game.pair?.forEach((id, index) => choices.append(button(labels.get(id), () => {
        game.decide(index === 1);
        review();
      }, 'faceoff-choice')));
      const preview = element('ol');
      for (const id of game.result()) preview.append(element('li', labels.get(id)));
      const apply = button('Apply day order', () => {
        remember();
        model.reorderSubset(board, 'experienced', ids, game.result());
        save();
        ranking.querySelector('button').focus();
      }, 'primary');
      apply.disabled = game.result().every((id, i) => id === ids[i]);
      const undo = button('Undo choice', () => { game.undo(); review(); }, 'small');
      undo.disabled = !game.canUndo;
      ranking.append(apply, undo, button('Cancel comparison', () => {
        draw();
        ranking.querySelector('button').focus();
      }, 'small'), preview);
      ranking.querySelector('button:enabled').focus();
    }
    review();
  }
  const sourceField = field('Open private history', file);
  panel.body.append(sourceField, browse, ranking, editor, status, calendar);
  panel.footer.append(button('Done', () => dialog.close()));
  draw();
  dialog.addEventListener('close', () => {
    history.clear();
    search.value = '';
    results.replaceChildren();
    memories.replaceChildren();
    calendar.replaceChildren();
    editor.replaceChildren();
    file.value = '';
  }, { once: true });
  panel.open();
}
