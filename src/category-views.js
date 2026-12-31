'use strict';

function albumShelf(board) {
  const shelf = element('div', undefined, 'album-shelf');
  shelf.setAttribute('role', 'group');
  shelf.setAttribute('aria-label', 'Album sections');
  const labels = ['', ...model.albumSections.map(([name]) => name), 'Untagged'];
  for (const [index, name] of labels.entries()) {
    const label = name === 'Hip-Hop' ? 'Hip-Hop / Rap' : name || 'All albums';
    const count = board.picks.filter(pick => model.albumMatches(pick, name)).length;
    const choice = button(undefined, () => {
      selection.albumSection = name;
      selection.genre = '';
      render(`#album-section-${index}`);
    }, 'small', label);
    choice.id = `album-section-${index}`;
    choice.setAttribute('aria-pressed', String((selection.albumSection ?? '') === name && !selection.genre));
    choice.append(element('span', label), element('span', String(count), 'section-count'));
    shelf.append(choice);
  }
  return shelf;
}

function companionNames(pages) {
  const names = new Map();
  for (const page of pages) {
    for (const board of page?.boards ?? []) {
      for (const pick of board.picks) {
        for (const name of pick.trip?.companions ?? []) names.set(model.key(name), name);
      }
    }
  }
  return [...names.values()].sort((a, b) => a.localeCompare(b));
}

function tripEditor(pick, startDate) {
  const start = input('date', pick?.trip?.start ?? startDate ?? '');
  const end = input('date', pick?.trip?.end ?? '');
  const dates = element('div', undefined, 'form-grid');
  dates.append(field('Departure date', start), field('Return date', end));
  const choices = element('fieldset');
  choices.append(element('legend', 'Who went with you?'));
  const known = companionNames([...archive.years, archive.allTime]);
  const picked = new Map((pick?.trip?.companions ?? []).map(name => [model.key(name), name]));
  const chips = element('div', undefined, 'actions companion-chips');
  const existing = select([], '');
  const newName = input('text', '', { placeholder: 'Enter a name', maxLength: 100 });
  function draw() {
    chips.replaceChildren();
    for (const [key, name] of picked) {
      chips.append(button(name + ' ×', () => { picked.delete(key); draw(); existing.focus(); }, 'small', 'Remove ' + name));
    }
    const names = known.filter(name => !picked.has(model.key(name)));
    existing.replaceChildren(new Option('Choose a saved name', ''), ...names.map(name => new Option(name, name)));
    existing.disabled = !names.length;
  }
  function add(name) {
    const value = name.trim();
    if (!value) return;
    const saved = known.find(name => model.key(name) === model.key(value)) ?? value;
    picked.set(model.key(saved), saved);
    if (!known.includes(saved)) known.push(saved);
    draw();
  }
  function addTyped() {
    add(newName.value);
    newName.value = '';
    newName.focus();
  }
  existing.addEventListener('change', () => {
    add(existing.value);
    (existing.disabled ? newName : existing).focus();
  });
  newName.addEventListener('keydown', event => {
    if (event.key === 'Enter') { event.preventDefault(); addTyped(); }
  });
  const controls = element('div', undefined, 'form-grid');
  const create = field('New companion', newName);
  create.append(button('Add name', addTyped, 'small'));
  controls.append(field('Saved companions', existing), create);
  choices.append(controls, chips);
  draw();
  return { dates, choices, value: () => {
    const typed = newName.value.trim();
    if (typed) add(typed);
    return { start: start.value, end: end.value, companions: [...picked.values()] };
  } };
}

function tripDateLabel(trip) {
  const format = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeZone: 'UTC' });
  return [trip.start, trip.end && trip.end !== trip.start ? trip.end : ''].filter(Boolean)
    .map(date => format.format(new Date(date + 'T00:00:00Z'))).join(' – ');
}

function tripCalendar(page, board) {
  const section = element('section', undefined, 'trip-calendar');
  const placements = model.filteredList(board, 'experienced', { companion: selection.companion });
  const byId = new Map(board.picks.map(pick => [pick.id, pick]));
  const picks = placements.map(({ id }) => byId.get(id));
  const dated = picks.filter(pick => pick.trip?.start);
  const latestMonth = dated.map(pick => pick.trip.start.slice(0, 7)).sort().at(-1);
  const now = new Date();
  const defaultMonth = `${page.year ?? now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const month = selection.tripMonth ?? latestMonth ?? defaultMonth;
  const [year, number] = month.split('-').map(Number);
  const first = new Date(Date.UTC(year, number - 1, 1));
  const days = new Date(Date.UTC(year, number, 0)).getUTCDate();
  const iso = day => `${month}-${String(day).padStart(2, '0')}`;
  const monthly = model.tripsOn(dated, iso(1), iso(days));
  const header = element('div', undefined, 'lane-header');
  const heading = element('h3', new Intl.DateTimeFormat(undefined, {
    month: 'long', year: 'numeric', timeZone: 'UTC',
  }).format(first));
  heading.id = 'calendar-month';
  header.append(heading);
  const controls = element('div', undefined, 'actions');
  for (const [step, label, arrow] of [[-1, 'Previous month', '←'], [1, 'Next month', '→']]) {
    const next = new Date(Date.UTC(year, number - 1 + step, 1));
    const nav = button(arrow, () => {
      selection.tripMonth = next.toISOString().slice(0, 7);
      render('#calendar-month');
    }, 'small', label);
    nav.disabled = !model.validYear(next.getUTCFullYear()) || (page.year !== null && next.getUTCFullYear() !== page.year);
    controls.append(nav);
  }
  const jump = input('month', month, { min: `${page.year ?? 1900}-01`, max: `${page.year ?? 9999}-12` });
  jump.id = 'trip-month-picker';
  jump.setAttribute('aria-label', 'Jump to month');
  jump.addEventListener('change', () => {
    if (!jump.value || !jump.validity.valid) return;
    selection.tripMonth = jump.value;
    render('#trip-month-picker');
  });
  controls.append(jump);
  if (!sample) controls.append(button('Add trip', () => pickDialog(page, board, 'experienced'), 'small'));
  header.append(controls);
  const calendar = element('div', undefined, 'calendar-grid');
  for (const name of ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']) calendar.append(element('span', name, 'weekday'));
  for (let pad = 0; pad < first.getUTCDay(); pad++) calendar.append(element('span'));
  for (let day = 1; day <= days; day++) {
    const date = iso(day);
    const trips = model.tripsOn(monthly, date);
    const label = date + (trips.length ? ' · ' + trips.map(pick => pick.title).join(', ') : ' · Add trip');
    const cell = sample ? element('span', String(day), 'calendar-day') : button(String(day), () => {
      if (trips.length === 1) pickDialog(page, board, 'experienced', trips[0]);
      else if (trips.length > 1) {
        document.getElementById('trip-' + trips[0].id)?.focus();
      } else pickDialog(page, board, 'experienced', undefined, date);
    }, 'calendar-day', label);
    if (trips.length) {
      cell.dataset.trip = '';
      cell.title = trips.map(pick => pick.title).join(', ');
    }
    calendar.append(cell);
  }
  const agenda = element('div', undefined, 'trip-agenda');
  function addEntry(pick) {
    const detail = [tripDateLabel(pick.trip ?? {}), pick.context, pick.trip?.companions.length ?
      'With ' + pick.trip.companions.join(', ') : ''].filter(Boolean).join(' · ');
    const entry = sample ? element('div', undefined, 'trip-entry') :
      button(undefined, () => pickDialog(page, board, 'experienced', pick), 'trip-entry', `Edit ${pick.title}`);
    entry.id = 'trip-' + pick.id;
    entry.append(element('strong', pick.title), element('span', detail));
    agenda.append(entry);
  }
  if (!monthly.length) agenda.append(element('p', 'No trips on the calendar this month.', 'form-help'));
  for (const pick of monthly) addEntry(pick);
  const undated = picks.filter(pick => !pick.trip?.start);
  if (undated.length) {
    agenda.append(element('h4', 'Trips without dates'));
    for (const pick of undated) addEntry(pick);
  }
  section.append(header, calendar, agenda);
  return section;
}
