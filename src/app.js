'use strict';

const model = BoardModel;
const $ = selector => document.querySelector(selector);
const workspace = $('#workspace');
const dialog = $('#dialog');
const notice = $('#notice');
const archiveInput = $('#archive-file');
const templateInput = $('#template-file');
const draftKey = 'yearly-favorites:archive-draft';
const resumeKey = 'yearly-favorites:last-board';

let archive = model.emptyArchive();
let sample = null;
let selection = { year: null, board: null, view: 'both' };
let beforeSample;
let lastDraft = null;
let unreadableDraft = false;
let lastResume;
let needsBackup = false;
let unprotectedChanges = false;
let drag = null;
let lastRankingChange;
let lastImport;

function stageImport(board, apply) {
  // Provider links can change dates on existing cards. Isolate those edits too.
  const staged = JSON.parse(JSON.stringify(board));
  const result = apply(staged);
  const undo = { board, picks: board.picks, lists: board.lists };
  board.picks = staged.picks;
  board.lists = staged.lists;
  lastRankingChange = null;
  return { result, undo };
}

function editRanking(board, lens, edit) {
  const before = board.lists[lens].map(item => ({ ...item }));
  if (edit() === false) return false;
  lastRankingChange = { board, lens, before, format: board.format, after: JSON.stringify(board.lists[lens]) };
  return true;
}

function undoControl(board, lens, tools) {
  const change = lastRankingChange;
  if (change?.board !== board || change.lens !== lens || change.format !== board.format ||
      change.after !== JSON.stringify(board.lists[lens])) return;
  tools.append(button('Undo ranking', () => {
    board.lists[lens] = change.before;
    lastRankingChange = null;
    changed('Previous ranking restored.', '.board-title');
  }, 'small'));
}


function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function button(text, action, className, label) {
  const node = element('button', text, className);
  node.type = 'button';
  if (label) node.setAttribute('aria-label', label);
  node.addEventListener('click', action);
  return node;
}

function status(text, kind) {
  notice.textContent = text;
  notice.toggleAttribute('data-error', kind === 'error');
  notice.toggleAttribute('data-saved', kind === 'saved');
}

function draftArchive(message) {
  try {
    if (unreadableDraft) throw new Error('Automatic saving is paused. Download a backup before closing.');
    if (localStorage.getItem(draftKey) !== lastDraft) {
      throw new Error('Another tab has a different draft. Download a backup of this tab before closing.');
    }
    const text = JSON.stringify(archive);
    localStorage.setItem(draftKey, text);
    lastDraft = text;
    unprotectedChanges = false;
    status(`${message} Draft saved in this browser.`, 'saved');
  } catch (error) {
    unprotectedChanges = needsBackup;
    const reason = error instanceof DOMException ? 'Browser storage is unavailable. Download a backup to save this archive.' : error.message;
    status(`${message} ${reason}`, 'error');
  }
}

function changed(message, focus, imported = null) {
  lastImport = imported;
  needsBackup = true;
  setBackupStatus('Download a backup to keep these changes.');
  draftArchive(message);
  render(focus, true);
}

function restoreDraft() {
  try {
    lastDraft = localStorage.getItem(draftKey);
  } catch {
    status('Browser storage is unavailable. Download a backup to save your changes.', 'error');
    return;
  }
  if (lastDraft === null) return;
  try {
    archive = model.readArchive(lastDraft);
  } catch {
    unreadableDraft = true;
    status('Browser draft protected. Open a compatible backup or start a new archive.', 'error');
    return;
  }
  selectNewestYear();
  restoreLocation();
  needsBackup = true;
  setBackupStatus('This browser draft may contain changes since your last backup.');
  status('Local draft restored. Download a backup to keep a separate copy.', 'saved');
}

function replaceUnreadableDraft() {
  if (!unreadableDraft || sample || !hasArchiveContent()) return;
  if (!confirm('Replace the unreadable browser draft with your current archive? Check that you saved the original first.')) return;
  unreadableDraft = false;
  draftArchive('Saving the current archive.');
  unreadableDraft = lastDraft !== JSON.stringify(archive);
  render('#save-archive');
}

function selectNewestYear() {
  const year = [...archive.years].sort((a, b) => b.year - a.year)[0] ?? archive.allTime;
  selection = { year, board: null, view: 'both' };
}

function matchLocation(data, saved) {
  const year = saved.year === null ? data.allTime : data.years.find(page => page.year === saved.year);
  if (!year) return null;
  const board = year.boards.find(item => model.key(item.name) === saved.board) ?? null;
  const view = board && model.lenses(board, year.year).includes(saved.view) ? saved.view : 'both';
  return { year, board, view };
}

function restoreLocation() {
  try {
    lastResume = localStorage.getItem(resumeKey);
    if (!lastResume) return;
    const saved = JSON.parse(lastResume);
    if (!saved) return;
    selection = matchLocation(archive, saved) ?? selection;
  } catch {
    // A misplaced or unavailable preference should never prevent draft recovery.
  }
}

function rememberLocation() {
  if (sample || unreadableDraft) return;
  const { year, board, view } = selection;
  const next = year ? JSON.stringify({ year: year.year, board: board ? model.key(board.name) : null, view }) : null;
  if (next === lastResume) return;
  try {
    // A stale tab must not point the newer draft at an unrelated board.
    if (localStorage.getItem(draftKey) !== lastDraft) return;
    if (next === null) localStorage.removeItem(resumeKey);
    else localStorage.setItem(resumeKey, next);
    lastResume = next;
  } catch {
    // Navigation also works with storage disabled.
  }
}

function showSample() {
  beforeSample = selection;
  sample = exampleArchive();
  const year = sample.years[0];
  selection = { year, board: year.boards[0], view: 'both' };
  status('You’re viewing fictional rankings. Back to my archive returns to your own years.');
  render('.board-title', true);
}

function leaveSample() {
  if (!sample) return;
  sample = null;
  selection = beforeSample;
  beforeSample = null;
  status('Back in your personal archive.');
  render('h1', true);
}

function download(filename, content, type) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = element('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function saveBackup() {
  download('yearly-favorites.json', JSON.stringify(archive, null, 2) + '\n', 'application/json');
  needsBackup = false;
  unprotectedChanges = false;
  setBackupStatus('Backup download started. Check your downloads.');
  status('Backup download started. Keep the newest JSON file to reopen later.');
}

function setBackupStatus(message) {
  $('#backup-status').textContent = message;
  $('#backup-status').hidden = Boolean(sample) || !message;
}

function hasArchiveContent() {
  return Boolean(archive.years.length || archive.allTime || archive.templates.length);
}

function openBackup(file, text) {
  const incoming = model.readArchive(text);
  const current = sample ? beforeSample : selection;
  const target = current.board && matchLocation(incoming, {
    year: current.year.year, board: model.key(current.board.name), view: current.view,
  });
  const resume = input('checkbox', '');
  const replaces = hasArchiveContent() || needsBackup || lastDraft !== null;
  const panel = makeDialog('Open backup', file.name, replaces ? 'Replace archive' : 'Open archive', () => {
    dialog.close();
    leaveSample();
    archive = incoming;
    lastImport = null;
    lastRankingChange = null;
    if (target?.board && resume.checked) selection = target;
    else selectNewestYear();
    needsBackup = false;
    setBackupStatus('Opened from a backup file.');
    draftArchive(`Opened ${file.name}.`);
    render(selection.board ? '.board-title' : 'h1', true);
  });
  const pages = [...incoming.years].sort((a, b) => b.year - a.year);
  if (incoming.allTime) pages.push(incoming.allTime);
  panel.body.append(element('p', 'This backup contains:'));
  if (pages.length) {
    const list = element('ul', undefined, 'backup-summary');
    for (const page of pages) {
      const picks = page.boards.reduce((total, board) => total + board.picks.length, 0);
      const scope = page.year === null ? 'All-time favorites' : String(page.year);
      const days = page.favoriteDays?.picks.length ?? 0;
      const privateCount = days ? ` · ${days} private ${days === 1 ? 'day' : 'days'}` : '';
      list.append(element('li', `${scope} · ${picks} ${picks === 1 ? 'pick' : 'picks'}` + privateCount));
    }
    panel.body.append(list);
  } else {
    panel.body.append(element('p', 'No yearly or all-time pages.'));
  }
  const templates = incoming.templates.length;
  panel.body.append(element('p', `${templates} saved ${templates === 1 ? 'template' : 'templates'}`));
  if (target?.board) {
    const { year, board, view } = target;
    const scope = year.year ?? 'All-time';
    const list = view === 'both' ? '' : ' · ' + model.lensLabel(board, view);
    const label = element('label', undefined, 'resume-board');
    label.append(resume, element('span', `Return to ${scope} · ${board.name}${list} after opening`));
    panel.body.append(label);
  }
  if (replaces) {
    panel.body.append(element('p', unreadableDraft ? 'This opens the backup in memory. The unreadable draft stays protected until you explicitly replace it.' : 'Opening this file replaces your current archive and its browser draft. Cancel to keep working with your current archive.'));
    if (hasArchiveContent() || needsBackup) {
      const feedback = element('p', '', 'form-help');
      feedback.setAttribute('role', 'status');
      panel.body.append(feedback);
      panel.footer.append(button('Download current backup', () => {
        saveBackup();
        feedback.textContent = 'Current backup download started. Check your downloads before replacing the archive.';
      }, 'quiet'));
    }
  }
  panel.open();
}

// Open, Merge and template previews share a dialog. Only the newest request owns it.
let latestFileRequest = 0;
function attachFileInput(input, readFile) {
  input.addEventListener('change', async () => {
    const file = input.files[0];
    input.value = '';
    if (!file) return;
    const request = ++latestFileRequest;
    try {
      const text = await file.text();
      if (request === latestFileRequest) readFile(file, text);
    } catch (error) {
      if (request !== latestFileRequest) return;
      status(`Could not open the file. ${error.message}`, 'error');
      if (dialog.open) {
        const errorNotice = dialog.querySelector('.form-error');
        if (errorNotice) errorNotice.textContent = error.message;
      }
    }
  });
}

function mergeBackup(file, text) {
  const incoming = model.readArchive(text);
  const review = element('div');
  const choices = element('div');
  const pages = [...incoming.years, incoming.allTime].filter(Boolean);
  const rows = pages.flatMap(page => page.boards.filter(board => board.picks.length).map(board => ({ page, board })));
  const chosen = reviewChecklist(choices, rows, ({ page, board }) =>
    (page.year ?? 'All-time') + ' · ' + board.name + ' (' + board.picks.length + ')');
  const summary = element('p', '', 'form-help');
  summary.setAttribute('role', 'status');
  let preview;
  const panel = makeDialog('Merge cards', file.name + ' · Choose the boards to include. New cards follow existing cards in their group. New pages include their title and introduction.',
    'Merge cards', () => {
      if (!preview) throw new Error('Preview a selection with new cards or links first.');
      dialog.close();
      leaveSample();
      archive = preview.archive;
      selectNewestYear();
      changed('Merged ' + preview.added + ' cards and updated metadata on ' + preview.linked + '.', 'h1');
    });
  const submit = panel.footer.querySelector('[type=submit]');
  function refresh() {
    preview = null;
    submit.disabled = true;
    review.replaceChildren();
    panel.error.textContent = '';
    const selected = new Set(chosen().map(row => row.board));
    if (!selected.size) {
      summary.textContent = rows.length ? 'Select boards to preview.' : 'This backup has no picks.';
      return;
    }
    const subset = page => ({ ...page, boards: page.boards.filter(board => selected.has(board)) });
    const incomingPart = {
      years: incoming.years.map(subset).filter(page => page.boards.length),
      allTime: incoming.allTime && subset(incoming.allTime),
    };
    try {
      const result = model.mergeArchive(archive, incomingPart);
      summary.textContent = selected.size + (selected.size === 1 ? ' board selected · ' : ' boards selected · ') +
        result.added + (result.added === 1 ? ' new card · ' : ' new cards · ') + result.linked +
        ' metadata updates · ' + result.existing + ' already present · ' + result.skipped + ' skipped.';
      if (result.conflicts.length) {
        const list = element('ul', undefined, 'backup-summary');
        for (const { year, board, title, reason } of result.conflicts) {
          list.append(element('li', (year ?? 'All-time') + ' · ' + board + ' · ' + (title || 'Untitled pick') + ' — ' + reason));
        }
        review.append(element('strong', 'Skipped for review (' + result.conflicts.length + ')'), list);
      }
      if (result.linked) review.append(element('p', 'Matching movie IDs can add a second provider. Albums can gain Spotify links and missing runtimes for identical Spotify album IDs. Existing notes, genres and rankings stay in place.'));
      if (result.added || result.linked) {
        preview = result;
        submit.disabled = false;
      }
    } catch (error) {
      summary.textContent = '';
      panel.error.textContent = error.message;
    }
  }
  choices.addEventListener('change', refresh);
  choices.addEventListener('click', event => {
    if (event.target.closest('button')) refresh();
  });
  panel.body.append(choices, summary, review);
  panel.footer.append(button('Download current backup', saveBackup, 'quiet'));
  refresh();
  panel.open(choices.querySelector('input') ?? panel.footer.querySelector('button:enabled'));
}

function chooseBoard(board, scroll = false) {
  const year = selection.year;
  const compact = board && !sample && model.sameEventLists(board, year.year);
  selection = { year, board, view: compact ? 'experienced' : 'both', compact };
  render(board ? '.board-title' : '.overview-heading', scroll);
}

function navItem(text, action, current, className) {
  const node = button(text, action, `nav-item${className ? ` ${className}` : ''}`);
  if (current) node.setAttribute('aria-current', 'true');
  return node;
}

function renderNavigation() {
  const yearNav = $('#year-nav');
  const boardNav = $('#board-nav');
  const year = selection.year;
  const yearScroll = yearNav.scrollLeft;
  const boardScroll = boardNav.scrollLeft;
  yearNav.replaceChildren();
  boardNav.replaceChildren();
  $('#board-menu').hidden = !year;
  $('#new-board').hidden = Boolean(sample);
  $('#leave-sample').hidden = !sample;
  $('#sidebar-note').textContent = sample ? 'You’re browsing the sample.' : 'Your personal archive lives on this device.';

  for (const item of [...(sample ?? archive).years].sort((a, b) => b.year - a.year)) {
    const node = navItem(undefined, () => {
      selection = { year: item, board: null, view: 'both' };
      render('h1', true);
    }, item === year, 'year-item');
    node.setAttribute('aria-label', String(item.year));
    node.append(element('strong', String(item.year)));
    if (item.title.trim()) node.append(element('span', item.title, 'nav-detail'));
    yearNav.append(node);
  }
  const activeArchive = sample ?? archive;
  if (!sample || activeArchive.allTime) {
    yearNav.append(navItem('All-time favorites', () => {
      const existing = activeArchive.allTime;
      activeArchive.allTime ??= model.makeAllTime();
      selection = { year: activeArchive.allTime, board: null, view: 'both' };
      if (existing) render('h1', true);
      else changed('Created all-time boards.', 'h1');
    }, year?.year === null, 'year-item'));
  }
  yearNav.scrollLeft = yearScroll;

  if (!year) return;
  const overview = navItem(year.year === null ? 'Overview' : 'Year overview', () => chooseBoard(null, true), !selection.board);
  overview.prepend(element('span', undefined, 'side-icon'));
  boardNav.append(overview);
  for (const board of year.boards) {
    const node = navItem(undefined, () => chooseBoard(board, true), board === selection.board);
    node.dataset.color = board.color;
    node.setAttribute('aria-label', board.name);
    node.append(element('span', undefined, 'side-icon'), element('span', board.name, 'nav-name'),
      element('span', String(board.picks.length), 'nav-count'));
    boardNav.append(node);
  }
  boardNav.scrollLeft = boardScroll;
}

function welcome() {
  const section = element('section', undefined, 'welcome');
  const actions = element('div', undefined, 'actions');
  actions.append(button('Start a year', () => newYearDialog(), 'primary'), button('Explore a sample', showSample));
  section.append(element('h1', 'Make a year worth replaying.'),
    element('p', 'Build a yearbook of the movies, music, books, games, and places you want to remember.'),
    actions,
    element('p', 'Your draft stays in this browser when storage is available. Download a backup to keep a separate copy.', 'welcome-note'));
  return section;
}

function yearHeader(year) {
  const header = element('section', undefined, 'year-header');
  const copy = element('div');
  const scope = year.year === null ? 'All-time' : String(year.year);
  copy.append(element('h1', year.title.trim() || `${scope} Favorites`));
  if (year.intro.trim()) copy.append(element('p', year.intro, 'year-intro'));
  const actions = element('div', undefined, 'actions');
  if (!sample && year.year !== null) {
    actions.append(button('Favorite Days', () => favoriteDaysDialog(year), 'small'));
    const save = button('Save as template', () => saveTemplateDialog(year), 'small');
    save.disabled = !year.boards.length;
    actions.append(button('Year settings', () => yearSettingsDialog(year), 'small'), save);
  }
  if (!sample) {
    const inbox = [];
    for (const board of year.boards) {
      for (const lens of model.lenses(board, year.year)) {
        const count = board.lists[lens].filter(item => item.tier === model.unranked).length;
        if (count) inbox.push({ board, lens, count });
      }
    }
    if (inbox.length) {
      const total = inbox.reduce((sum, item) => sum + item.count, 0);
      actions.append(button('Unranked inbox (' + total + ')', () => inboxDialog(year, inbox), 'small'));
    }
  }
  if (sample) actions.append(button('Try deeper rankings', sampleHierarchy, 'small'));
  if (year.favoriteDays?.picks.length || year.boards.some(board => board.picks.length)) actions.append(button('Print yearbook', () => yearbookDialog(year), 'small'));
  actions.append(button('Share ballot', () => shareBallotDialog(year), 'small'), button('Export Markdown', () => {
    const panel = makeDialog('Export Markdown',
      'This file can include your notes, scores, trip dates, and companion names. Review the downloaded file before sharing it.',
      'Download Markdown', () => {
        download(`favorites-${year.year ?? 'all-time'}.md`, model.yearMarkdown(year), 'text/markdown;charset=utf-8');
        dialog.close();
        status('Markdown download started.');
      });
    panel.open();
  }, 'small'));
  copy.append(actions);
  const totals = element('div', undefined, 'year-totals');
  const pickCount = year.boards.reduce((count, board) => count + board.picks.length, 0);
  for (const [value, label] of [[year.boards.length, 'Boards'], [pickCount, 'Picks']]) {
    const metric = element('div', undefined, 'metric');
    metric.append(element('strong', String(value)), element('span', label));
    totals.append(metric);
  }
  header.append(copy, totals);
  return header;
}

function yearOverview(year) {
  const section = element('section');
  const header = element('div', undefined, 'board-bar');
  const text = element('div');
  text.append(element('h2', year.year === null ? 'All-time overview' : 'Year overview', 'board-title overview-heading'),
    element('p', 'The top pick from each list. Select a board to see the rest.', 'board-caption'));
  header.append(text);
  if (!sample) header.append(button('Add board', () => boardSettingsDialog(year)));
  section.append(header);
  if (!year.boards.length) {
    section.append(element('p', 'Add a board for something you want to rank.', 'empty-overview'));
    return section;
  }

  const grid = element('div', undefined, 'overview');
  for (const board of year.boards) {
    const card = button(undefined, () => chooseBoard(board, true), 'overview-card');
    card.dataset.color = board.color;
    card.append(element('span', board.name, 'overview-title'));
    for (const lens of model.lenses(board, year.year)) {
      const top = model.orderedList(board, lens).find(item => item.tier !== model.unranked);
      const waiting = board.lists[lens].filter(item => item.tier === model.unranked).length;
      const pick = top && board.picks.find(entry => entry.id === top.id);
      const summary = element('span', undefined, 'overview-summary');
      summary.append(element('span', year.year === null ? (top ? '#1' : 'All-time') : model.lensLabel(board, lens), `overview-label ${lens}`),
        (pick ? ` · ${pick.title.trim() || 'Untitled pick'}` : waiting ? '' : ' · No picks yet') + (waiting ? ` · ${waiting} unranked` : ''));
      card.append(summary);
    }
    grid.append(card);
  }
  section.append(grid);
  return section;
}

function boardCanvas(year, board) {
  const section = element('section');
  section.dataset.color = board.color;
  const bar = element('div', undefined, 'board-bar');
  const text = element('div');
  const title = element('h2', board.name, 'board-title');
  title.prepend(element('span', undefined, 'board-marker'));
  const activeLenses = model.lenses(board, year.year);
  const format = board.format === 'tiers' ? 'Tier board' : 'Ranked board';
  const caption = selection.compact ? 'Both lists match. Ranking changes affect Experienced only and show both lists again.' :
    activeLenses.length > 1 ? `${format} · A pick can place differently in each list.` : format;
  text.append(title, element('p', caption, 'board-caption'));
  bar.append(text);
  const tools = element('div', undefined, 'actions board-tools');
  if (!sample && lastImport?.board === board) {
    const prior = lastImport;
    tools.append(button('Undo import', () => {
      if (lastImport !== prior) return;
      board.picks = prior.picks;
      board.lists = prior.lists;
      changed('Restored the board from before the import.', '.board-title');
    }, 'small'));
  }
  if (!sample) tools.append(button('Compare backup', () => backupComparisonDialog(year, board), 'small'));
  if (!sample && year.year !== null) {
    const alternatives = archive.years.filter(page => page !== year).map(page => ({
      year: page.year,
      board: page.boards.find(other => model.key(other.name) === model.key(board.name) && other.kind === board.kind),
    })).filter(other => other.board);
    if (alternatives.length) tools.append(button('Compare years', () => yearComparisonDialog(year, board, alternatives), 'small'));
  }
  const trips = model.isTripBoard(board);
  const albums = model.key(board.name) === 'albums';
  if (trips) {
    const switcher = element('div', undefined, 'switcher');
    switcher.setAttribute('role', 'group');
    switcher.setAttribute('aria-label', 'Trip views');
    for (const [label, calendar] of [['Ranking', false], ['Calendar', true]]) {
      const choice = button(label, () => {
        selection.calendar = calendar;
        render(calendar ? '#calendar-month' : '#trip-ranking');
      }, 'small');
      choice.id = calendar ? 'trip-calendar' : 'trip-ranking';
      choice.setAttribute('aria-pressed', String(Boolean(selection.calendar) === calendar));
      switcher.append(choice);
    }
    tools.append(switcher);
  }
  if (activeLenses.length > 1) {
    const switcher = element('div', undefined, 'switcher');
    switcher.setAttribute('role', 'group');
    switcher.setAttribute('aria-label', 'Lists to show');
    for (const [value, label] of [['both', 'Both'], ...activeLenses.map(lens => [lens, model.lensLabel(board, lens)])]) {
      const choice = button(label, () => {
        selection.compact = false;
        selection.view = value;
        render(`.switcher [data-view="${value}"]`);
      }, 'small');
      choice.dataset.view = value;
      choice.setAttribute('aria-pressed', String(selection.view === value));
      switcher.append(choice);
    }
    tools.append(switcher);
  }
  if (!sample) tools.append(button('Board settings', () => boardSettingsDialog(year, board), 'small'));
  if (!sample && albums && board.picks.length) tools.prepend(button('Tag albums', () => tagAlbumsDialog(board), 'small'));
  bar.append(tools);
  const filters = element('div', undefined, 'board-filters');
  if (trips) {
    const names = companionNames([{ boards: [board] }]);
    if (names.length) {
      const companions = select([['', 'Everyone'], ...names.map(name => [model.key(name), name])], selection.companion ?? '');
      if (companions.selectedIndex < 0) companions.value = selection.companion = '';
      companions.id = 'companion-filter';
      companions.addEventListener('change', () => {
        selection.companion = companions.value;
        render('#companion-filter');
      });
      filters.append(field('Went with', companions));
    } else selection.companion = '';
  }
  const genres = new Map();
  for (const pick of board.picks) {
    for (const genre of pick.genres ?? []) genres.set(model.key(genre), genre);
  }
  if (genres.size || selection.genre) {
    const genre = select([['', 'All genres'], ...[...genres].sort((a, b) => a[1].localeCompare(b[1]))], selection.genre ?? '');
    if (genre.selectedIndex < 0) {
      genre.value = '';
      selection.genre = '';
    }
    genre.id = 'genre-filter';
    genre.addEventListener('change', () => {
      selection.genre = genre.value;
      selection.albumSection = '';
      render('#genre-filter');
    });
    filters.append(field('Genre', genre));
  }
  if (albums) {
    const typeFilter = select([['', 'Both'], ['ep', 'EPs'], ['album', 'Albums']], selection.releaseFilter || '');
    typeFilter.id = 'release-filter';
    typeFilter.addEventListener('change', () => {
      selection.releaseFilter = typeFilter.value;
      render('#release-filter');
    });
    filters.append(field('Release type', typeFilter));
  }
  if (board.kind === 'release' && year.year !== null) {
    const newOnly = button(`${model.lensLabel(board, 'experienced')} and released this year`, () => {
      selection.newOnly = !selection.newOnly;
      render('#new-only');
    }, 'small');
    newOnly.id = 'new-only';
    newOnly.setAttribute('aria-pressed', String(Boolean(selection.newOnly)));
    filters.append(newOnly);
  }
  if (!(trips && selection.calendar)) {
    const toggle = button('Unranked only', () => {
      selection.unrankedOnly = !selection.unrankedOnly;
      render('#unranked-only');
    }, 'small');
    toggle.id = 'unranked-only';
    toggle.setAttribute('aria-pressed', String(Boolean(selection.unrankedOnly)));
    const search = input('search', selection.search ?? '', { placeholder: 'Title, credit or context' });
    const count = element('span', '', 'form-help');
    count.setAttribute('role', 'status');
    function updateMatches() {
      selection.search = model.key(search.value);
      lanes.replaceChildren(...shown.map(lens => laneCanvas(year, board, lens, picks)));
      count.textContent = selection.search ? [...lanes.querySelectorAll('.lane-header p')].map(node => node.textContent).join(' · ') : '';
    }
    search.addEventListener('input', updateMatches);
    filters.append(field('Search picks', search), count);
    filters.append(toggle);
  }
  const shown = activeLenses.filter(lens => selection.view === 'both' || selection.view === lens);
  const lanes = element('div', undefined, shown.length === 1 ? 'lanes single' : 'lanes');
  const picks = new Map(board.picks.map(pick => [pick.id, pick]));
  section.append(bar);
  if (albums) section.append(albumShelf(board));
  if (filters.childElementCount) section.append(filters);
  if (trips && selection.calendar) section.append(tripCalendar(year, board));
  else {
    for (const lens of shown) lanes.append(laneCanvas(year, board, lens, picks));
    section.append(lanes);
  }
  return section;
}

function laneCanvas(year, board, lens, picks) {
  const lane = element('section', undefined, 'lane');
  lane.dataset.lens = lens;
  const heading = model.listHeading(board, lens, year.year);
  lane.setAttribute('aria-label', heading);
  const bar = element('div', undefined, 'lane-header');
  const labels = element('div');
  const filtered = Boolean(selection.search || selection.unrankedOnly || selection.releaseFilter || selection.genre || selection.newOnly || selection.albumSection || selection.companion);
  const placements = filtered ? model.filteredList(board, lens, { ...selection, year: year.year }) : board.lists[lens];
  const ranked = placements.filter(item => item.tier !== model.unranked);
  const pending = placements.filter(item => item.tier === model.unranked);
  const count = filtered ? `${placements.length} of ${board.lists[lens].length} picks` :
    `${placements.length} ${placements.length === 1 ? 'pick' : 'picks'}`;
  labels.append(element('h3', heading), element('p', count + (pending.length ? ` · ${pending.length} unranked` : '')));
  bar.append(labels);
  if (!sample) {
    const tools = element('div', undefined, 'actions');
    tools.append(button('Import', () => sheetImportDialog(year, board), 'small', `Import to ${board.name}`));
    if (year.year === null && archive.years.length) {
      tools.append(button('From my years', () => allTimeCandidatesDialog(board), 'small'));
    }
    undoControl(board, lens, tools);
    const scored = placements.filter(row => picks.get(row.id).rating != null);
    if (scored.length && (board.format === 'tiers' || scored.length > 1 || scored[0].tier === model.unranked)) {
      tools.append(button('By score', () => scoreOrderDialog(board, lens, scored, picks, heading),
        'small', 'Review scores in ' + heading));
    }
    if (board.format === 'ranked' && pending.length > 1) {
      tools.append(button('Rank several', () => rankSeveralDialog(board, lens, pending, picks, heading), 'small'));
    }
    if (board.format === 'ranked' && ranked.length > 1) {
      if (!filtered && ranked.length >= 10 && (ranked.length > 10 || pending.length)) {
        tools.append(button('Review Top 10', () => cutoffDialog(board, lens, ranked, pending), 'small'));
      }
      if (model.key(board.name) === 'live sets') {
        tools.append(button('Plan a split', () => splitDialog(board, ranked), 'small'));
      }
      if (model.key(board.name) === 'movies') {
        tools.append(button('Double feature', () => movieNightDialog(ranked.map(item => picks.get(item.id))), 'small'));
      }
      tools.append(button('Countdown', () => countdownDialog(board, ranked, heading), 'small'));
      tools.append(button('Review neighbors', () => neighborDialog(board, lens, ranked, heading, filtered),
        'small', 'Review neighbors in ' + heading));
      tools.append(button('Face-off', () => faceOffDialog(board, lens, ranked), 'small', `Face-off for ${heading}`));
    }
    const noun = model.isTripBoard(board) ? 'trip' : 'pick';
    tools.append(button('＋ Add ' + noun, () => pickDialog(year, board, lens), 'small', `Add ${noun} to ${heading}`));
    bar.append(tools);
  }
  if (filtered && !sample && board.format === 'ranked' && ranked.length > 1) {
    labels.append(element('p', 'Reordering moves matching picks within their current slots.', 'form-help'));
  }
  lane.append(bar);

  if (board.format === 'ranked') {
    if (!selection.unrankedOnly && (ranked.length || !pending.length)) {
      lane.append(rankingList(year, board, lens, ranked, null, picks, filtered));
    }
  } else {
    for (const tier of selection.unrankedOnly ? [] : model.tiers) {
      const row = element('div', undefined, 'tier-row');
      row.dataset.tier = tier;
      const tag = element('h4', tier, 'tier-label');
      tag.setAttribute('aria-label', `${tier} tier`);
      row.append(tag, rankingList(year, board, lens, placements.filter(item => item.tier === tier), tier, picks, filtered));
      lane.append(row);
    }
  }
  if (pending.length || (!filtered && !sample && board.format === 'tiers')) {
    lane.append(element('h4', 'Unranked', 'unranked-heading'),
      rankingList(year, board, lens, pending, model.unranked, picks, filtered));
  } else if (selection.unrankedOnly) {
    lane.append(element('p', 'No unranked picks match.', 'empty-lane'));
  }
  return lane;
}

function rankingList(year, board, lens, placements, tier, picks, filtered) {
  const list = element(tier ? 'ul' : 'ol', undefined, tier ? 'tier-list' : 'rank-list');
  list.setAttribute('role', 'list');
  if (tier) list.setAttribute('aria-label', tier === model.unranked ? 'Unranked picks' : `${tier} tier picks`);
  for (const [index, placement] of placements.entries()) {
    list.append(pickCard(year, board, lens, placements, tier, picks.get(placement.id), index, filtered));
  }
  if (!tier && !placements.length) {
    list.append(element('li', filtered ? 'No picks match these filters.' : 'No picks yet.', 'empty-lane'));
  }
  if (!sample && (!filtered || (!tier && placements.length > 1))) {
    list.dataset.editable = '';
    enableDrop(list, board, lens, tier, placements, filtered);
  }
  return list;
}

function pickCard(year, board, lens, placements, tier, pick, index, filtered) {
  const title = pick.title.trim() || 'Untitled pick';
  const card = element('li', undefined, 'pick-card');
  card.dataset.pickId = String(pick.id);
  const rank = String(index + 1).padStart(2, '0');
  const positionControl = !sample && !tier && placements.length > 1;
  const tile = positionControl ?
    button(rank, () => moveToPositionDialog(board, lens, placements, pick, index, filtered),
      'rank-tile', `Move ${title}, currently at position ${index + 1}`) :
    element('span', tier === model.unranked ? '–' : tier ? '◆' : rank, 'rank-tile');
  if (positionControl) tile.setAttribute('aria-haspopup', 'dialog');
  else tile.setAttribute('aria-hidden', 'true');
  if (!sample && (!filtered || positionControl)) enableDrag(tile, card, board, lens, pick.id);
  if (positionControl) tile.title = tile.draggable ? 'Click to enter a position, or drag to move' : 'Click to enter a position';
  const content = sample ? element('div', undefined, 'pick-content') :
    button(undefined, () => pickDialog(year, board, lens, pick), 'pick-content', `Edit ${title}`);
  content.append(element('span', title, 'card-title'));
  const movie = model.key(board.name) === 'movies';
  const historyOnly = movie && /^Trakt log only: \d{4}-\d{2}-\d{2}T[\d:.]+Z\. Exact viewing date unknown\.$/.test(pick.context);
  const credit = [pick.credit, historyOnly ? '' : pick.context].filter(Boolean).join(' · ');
  if (credit) content.append(element('span', credit, 'card-credit'));
  if (pick.trip) {
    const detail = [tripDateLabel(pick.trip), pick.trip.companions.length ? 'With ' + pick.trip.companions.join(', ') : ''];
    content.append(element('span', detail.filter(Boolean).join(' · '), 'card-credit'));
  }
  const details = [];
  if (pick.note.trim()) {
    const note = element('span', pick.note, 'card-note');
    note.id = `${lens}-${pick.id}-note`;
    details.push(note.id);
    content.append(note);
  }
  const tags = element('span', undefined, 'card-meta');
  if (model.key(board.name) === 'albums') {
    const kind = model.releaseKind(pick);
    tags.append(element('span', { album: 'Album', ep: 'EP' }[kind] || 'Runtime needed', 'badge'));
  }
  const rating = model.tvScoreLabel(pick.tvScores);
  if (rating) tags.append(element('span', rating, 'badge both'));
  if (pick.rating != null) tags.append(element('span', `${pick.rating}/10`, 'badge both'));
  for (const genre of pick.genres ?? []) tags.append(element('span', genre, 'badge'));
  for (const source of model.mediaSources(pick)) {
    const badge = element('span', undefined, 'badge');
    for (const part of model.mediaOriginLabel(source).split(/(\d{4}-\d{2}-\d{2})/)) {
      badge.append(/^\d{4}-/.test(part) ? element('time', part) : part);
    }
    tags.append(badge);
  }
  if (movie && !pick.mediaOrigin) tags.append(element('span', 'No IMDb or Letterboxd rating imported', 'badge'));
  if (pick.originYear !== null) tags.append(element('span', `${model.lensLabel(board, 'origin')} ${pick.originYear}`, 'badge'));
  if (lens === 'origin' && pick.experiencedYear !== null && pick.experiencedYear !== year.year) {
    tags.append(element('span', `Experienced ${pick.experiencedYear}`, 'badge'));
  }
  if (year.year !== null && model.lenses(board).every(item => board.lists[item].some(row => row.id === pick.id)) && board.kind !== 'experience') {
    tags.append(element('span', 'On both lists', 'badge both'));
  }
  if (tags.childElementCount) {
    tags.id = `${lens}-${pick.id}-dates`;
    details.push(tags.id);
    content.append(tags);
  }
  if (!sample && details.length) content.setAttribute('aria-describedby', details.join(' '));
  card.append(tile, content);
  if (!sample && board.format === 'ranked') {
    const waiting = tier === model.unranked;
    const action = button(waiting ? 'Rank' : 'Unrank', () => {
      if (!editRanking(board, lens, () => model.movePick(board, lens, pick.id, null, waiting ? null : model.unranked))) return;
      if (waiting) selection.unrankedOnly = false;
      finishMove(lens, pick.id);
    }, 'small', `${waiting ? 'Rank' : 'Unrank'} ${title} in ${model.listHeading(board, lens, year.year)}`);
    const controls = element('div', undefined, 'actions pick-sources');
    controls.append(action);
    card.append(controls);
  }
  if (!sample && tier !== model.unranked && (!filtered || !tier)) {
    const order = element('div', undefined, 'pick-order');
    for (const [direction, icon, label] of [[-1, '↑', 'Move earlier'], [1, '↓', 'Move later']]) {
      const move = button(icon, () => {
        if (filtered) {
          const ids = placements.map(item => item.id);
          const next = [...ids];
          [next[index], next[index + direction]] = [next[index + direction], next[index]];
          editRanking(board, lens, () => model.reorderSubset(board, lens, ids, next));
          finishMove(lens, pick.id, direction);
          return;
        }
        const before = placements[direction < 0 ? index - 1 : index + 2]?.id ?? null;
        moveCard(board, lens, pick.id, before, tier, direction);
      }, 'small', `${label}: ${title}`);
      move.dataset.direction = String(direction);
      move.disabled = index + direction < 0 || index + direction >= placements.length;
      order.append(move);
    }
    card.append(order);
  }
  if (pick.spotify || pick.ranking) {
    const sources = element('div', undefined, 'actions pick-sources');
    if (pick.ranking) {
      const open = button(pick.ranking.name, () => pickRankingDialog(year, board, lens, pick),
        'small card-ranking', `Open ${pick.ranking.name} for ${title}`);
      open.setAttribute('aria-haspopup', 'dialog');
      sources.append(open);
    }
    if (pick.spotify) {
      const addLink = (label, kind, id) => {
        const link = element('a', label, 'badge');
        link.href = `https://open.spotify.com/${kind}/${id}`;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        sources.append(link);
      };
      if (pick.spotify.album) addLink('Listen on Spotify', 'album', pick.spotify.album);
      for (const playlist of pick.spotify.playlists) addLink(playlist.name, 'playlist', playlist.id);
    }
    card.append(sources);
  }
  return card;
}

function moveCard(board, lens, id, before, tier, direction) {
  if (!editRanking(board, lens, () => model.movePick(board, lens, id, before, tier))) return;
  finishMove(lens, id, direction);
}

function moveToPositionDialog(board, lens, placements, pick, index, filtered) {
  const position = input('number', index + 1, { min: 1, max: placements.length, required: true });
  const panel = makeDialog('Move to position', pick.title, 'Move pick', () => {
    const destination = position.valueAsNumber - 1;
    if (destination === index) {
      dialog.close();
      return;
    }
    const ids = placements.map(item => item.id);
    const next = [...ids];
    next.splice(index, 1);
    next.splice(destination, 0, pick.id);
    editRanking(board, lens, () => model.reorderSubset(board, lens, ids, next));
    dialog.close();
    changed(`Moved to position ${destination + 1} of ${placements.length}${filtered ? ' matching picks' : ''}.`,
      `.lane[data-lens="${lens}"] [data-pick-id="${pick.id}"] .rank-tile`);
  });
  panel.body.append(field(`Position (1 to ${placements.length})`, position));
  if (filtered) panel.body.append(element('p', 'Choose a position among the matching picks. Other picks keep their slots.', 'form-help'));
  const all = model.orderedList(board, lens).filter(row => row.tier !== model.unranked);
  const visible = new Set(placements.map(row => row.id));
  const anchors = placements.filter(row => row.id !== pick.id);
  const labels = new Map(board.picks.map(item => [item.id, pickDescription(item)]));
  const preview = element('p', '', 'form-help');
  preview.setAttribute('role', 'status');
  const choices = element('div', undefined, 'faceoff');
  const steps = [];
  const submit = panel.footer.querySelector('[type=submit]');
  const start = button('Find my spot', () => {
    steps.length = 0;
    compare(0, anchors.length);
  }, 'small');
  const back = button('Back one comparison', () => compare(...steps.pop()), 'small');
  function showDestination() {
    choices.replaceChildren();
    submit.disabled = !position.validity.valid;
    back.hidden = !steps.length;
    if (submit.disabled) {
      preview.textContent = 'Enter a position in range.';
      return;
    }
    const next = [...anchors];
    next.splice(position.valueAsNumber - 1, 0, { id: pick.id });
    let slot = 0;
    const order = all.map(row => visible.has(row.id) ? next[slot++].id : row.id);
    const at = order.indexOf(pick.id);
    const old = all.findIndex(row => row.id === pick.id);
    preview.textContent = 'Overall #' + (old + 1) + ' → #' + (at + 1) +
      ' · Above: ' + (labels.get(order[at - 1]) ?? 'Start') +
      ' · Below: ' + (labels.get(order[at + 1]) ?? 'End');
  }
  function compare(low, high) {
    if (low === high) {
      position.value = low + 1;
      showDestination();
      submit.focus();
      return;
    }
    const middle = Math.floor((low + high) / 2);
    const other = anchors[middle].id;
    submit.disabled = true;
    back.hidden = !steps.length;
    preview.textContent = 'Which comes first? Choose one or enter a position manually.';
    choices.replaceChildren(...[pick.id, other].map(id => button(labels.get(id), () => {
      steps.push([low, high]);
      if (id === pick.id) compare(low, middle);
      else compare(middle + 1, high);
    }, 'faceoff-choice')));
    choices.firstElementChild.focus();
  }
  position.addEventListener('input', showDestination);
  panel.body.append(start, preview, choices, back);
  showDestination();
  panel.open(position);
  position.select();
}

function finishMove(lens, id, direction) {
  const card = `.lane[data-lens="${lens}"] [data-pick-id="${id}"]`;
  changed('Ranking updated.');
  const repeatedMove = direction && $(`${card} [data-direction="${direction}"]:not(:disabled)`);
  (repeatedMove || $(`${card} .pick-content`))?.focus();
}

function clearDrop() {
  workspace.querySelector('[data-drop]')?.removeAttribute('data-drop');
}

const touchTargets = new WeakMap();

function enableDrag(handle, card, board, lens, id) {
  handle.draggable = true;
  handle.title = 'Drag to move this pick';
  let start;
  function reset() {
    start = null;
    card.removeAttribute('data-dragging');
    clearDrop();
    drag = null;
  }
  function touchTarget(point) {
    const target = document.elementFromPoint(point.clientX, point.clientY);
    const list = target?.closest('[data-editable]');
    const handlers = touchTargets.get(list);
    if (!handlers?.sameList()) return null;
    return { handlers, hit: handlers.hit({ target, clientY: point.clientY }) };
  }
  handle.addEventListener('touchstart', event => {
    if (event.touches.length !== 1) return reset();
    start = event.touches[0];
  }, { passive: true });
  handle.addEventListener('touchmove', event => {
    if (!start) return;
    if (event.touches.length !== 1) return reset();
    const point = event.touches[0];
    if (!drag && Math.hypot(point.clientX - start.clientX, point.clientY - start.clientY) < 8) return;
    event.preventDefault();
    drag = { board, lens, id };
    card.setAttribute('data-dragging', '');
    clearDrop();
    const target = touchTarget(point);
    if (target) target.hit.node.dataset.drop = target.hit.marker;
  }, { passive: false });
  handle.addEventListener('touchcancel', reset);
  handle.addEventListener('touchend', event => {
    const target = start && drag && !event.touches.length && touchTarget(event.changedTouches[0]);
    if (drag) event.preventDefault();
    reset();
    if (target) target.handlers.place(id, target.hit.before);
  });
  handle.addEventListener('dragstart', event => {
    drag = { board, lens, id };
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', String(id));
    card.setAttribute('data-dragging', '');
  });
  handle.addEventListener('dragend', reset);
}

function enableDrop(list, board, lens, tier, placements, filtered) {
  const sameList = () => drag?.board === board && drag.lens === lens;
  const hit = event => {
    const card = event.target.closest('.pick-card');
    if (!card) return { node: list, marker: 'append', before: null };
    const box = card.getBoundingClientRect();
    const above = event.clientY < box.top + box.height / 2;
    const id = Number(card.dataset.pickId);
    const next = placements[placements.findIndex(item => item.id === id) + 1]?.id ?? null;
    return { node: card, marker: above ? 'above' : 'below', before: above ? id : next };
  };
  list.addEventListener('dragover', event => {
    if (!sameList()) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    const target = hit(event);
    clearDrop();
    target.node.dataset.drop = target.marker;
  });
  list.addEventListener('dragleave', event => {
    if (!list.contains(event.relatedTarget)) clearDrop();
  });
  list.addEventListener('drop', event => {
    if (!sameList()) return;
    event.preventDefault();
    const { id } = drag;
    const { before } = hit(event);
    clearDrop();
    drag = null;
    list.querySelector('[data-dragging]')?.removeAttribute('data-dragging');
    place(id, before);
  });
  touchTargets.set(list, { sameList, hit, place });
  function place(id, before) {
    if (filtered) {
      const ids = placements.map(item => item.id);
      if (id === before || !ids.includes(id)) return;
      const order = ids.filter(item => item !== id);
      order.splice(before === null ? order.length : order.indexOf(before), 0, id);
      if (order.every((item, index) => item === ids[index])) return;
      editRanking(board, lens, () => model.reorderSubset(board, lens, ids, order));
      finishMove(lens, id);
      return;
    }
    moveCard(board, lens, id, before, tier);
  }
}

function render(focus, scroll = false) {
  if (selection.compact && !model.sameEventLists(selection.board, selection.year.year)) {
    selection.compact = false;
    selection.view = 'both';
  }
  rememberLocation();
  renderNavigation();
  const { year, board } = selection;
  $('#draft-recovery').hidden = !unreadableDraft || Boolean(sample);
  $('#replace-unreadable').disabled = !hasArchiveContent();
  $('#save-archive').disabled = !hasArchiveContent() && !needsBackup;
  $('#backup-status').hidden = Boolean(sample) || !$('#backup-status').textContent;
  if (!year) {
    workspace.replaceChildren(welcome());
  } else {
    workspace.replaceChildren(yearHeader(year), board ? boardCanvas(year, board) : yearOverview(year));
  }
  const target = focus && workspace.querySelector(focus);
  if (target) {
    if (!target.matches('button, input, select, textarea, a[href]')) target.tabIndex = -1;
    target.focus({ preventScroll: !scroll });
  }
}

function input(type, value, options = {}) {
  return Object.assign(element('input'), { type, value }, options);
}

function textArea(value, rows) {
  return Object.assign(element('textarea'), { value, rows });
}

function select(options, value) {
  const control = element('select');
  for (const [key, label] of options) control.add(new Option(label, key));
  control.value = value;
  return control;
}

function field(label, control) {
  const wrapper = element('label', label);
  wrapper.append(control);
  return wrapper;
}

function makeDialog(title, description, submitLabel, submit) {
  const header = element('div', undefined, 'dialog-head');
  const heading = element('h2', title);
  heading.id = 'dialog-title';
  const close = button('×', () => dialog.close(), 'quiet small', 'Close dialog');
  header.append(heading, close);
  const form = element('form');
  const body = element('div', undefined, 'dialog-body');
  const footer = element('div', undefined, 'actions dialog-actions');
  const error = element('p', '', 'form-error');
  error.setAttribute('role', 'alert');
  if (submitLabel) {
    const save = element('button', submitLabel, 'primary');
    save.type = 'submit';
    footer.append(save, button('Cancel', () => dialog.close(), 'quiet'));
    form.addEventListener('submit', event => {
      event.preventDefault();
      error.textContent = '';
      try {
        submit();
      } catch (failure) {
        error.textContent = failure.message;
      }
    });
  }
  form.append(body, footer);
  return {
    body, footer, error,
    open(focus) {
      body.prepend(error);
      const instructions = element('p', description, 'dialog-description');
      instructions.id = 'dialog-instructions';
      dialog.setAttribute('aria-describedby', instructions.id);
      dialog.replaceChildren(header, instructions, form);
      if (!dialog.open) dialog.showModal();
      dialog.scrollTop = 0;
      (focus ?? close).focus();
    },
  };
}

function pickRankingDialog(year, board, lens, pick) {
  const panel = makeDialog(pick.title, pick.ranking.name);
  const list = element('ol', undefined, 'card-ranking-list');
  for (const entry of pick.ranking.entries) list.append(element('li', entry));
  panel.body.append(list);
  if (!sample) {
    if (pick.ranking.entries.length > 1) {
      panel.footer.append(button('Reorder entries', () => reorderPickRankingDialog(lens, pick)));
    }
    panel.footer.append(button('Edit ranking', () => pickDialog(year, board, lens, pick, '', true)));
  }
  panel.footer.append(button('Done', () => dialog.close(), 'quiet'));
  panel.open();
}

function reorderPickRankingDialog(lens, pick) {
  const entries = [...pick.ranking.entries];
  const panel = makeDialog('Reorder ' + pick.ranking.name, pick.title, 'Save order', () => {
    pick.ranking.entries = entries;
    dialog.close();
    changed('Card ranking updated.', `.lane[data-lens="${lens}"] [data-pick-id="${pick.id}"] .card-ranking`);
  });
  const list = element('ol', undefined, 'card-ranking-list');
  const announcement = element('p', '', 'form-help');
  announcement.setAttribute('role', 'status');

  const entryChoice = select([], '');
  const destination = input('number', '1', { min: 1, max: entries.length });
  const movesMade = [];
  const undo = button('Undo move', () => {
    const { from, to } = movesMade.pop();
    moveEntry(to, from, true);
  }, 'small');
  const jump = button('Move entry', () => {
    if (!destination.value || !destination.checkValidity()) {
      panel.error.textContent = 'Enter a whole position between 1 and ' + entries.length + '.';
      destination.focus();
      return;
    }
    moveEntry(entryChoice.selectedIndex, destination.valueAsNumber - 1);
  }, 'small');
  function moveEntry(index, target, reverting = false) {
    panel.error.textContent = '';
    if (index === target) return;
    if (!reverting) movesMade.push({ from: index, to: target });
    const [entry] = entries.splice(index, 1);
    entries.splice(target, 0, entry);
    draw(target, target - index);
    announcement.textContent = (reverting ? 'Undone. ' : '') + entry + ' moved to position ' + (target + 1) + ' of ' + entries.length + '.';
  }
  let dragging = null;
  function clearEntryTarget() {
    list.querySelector('[data-entry-target]')?.removeAttribute('data-entry-target');
  }
  // Leave the label and surrounding row available for scrolling on touchscreens.
  function touchGrip(index) {
    const grip = element('span', '⠿', 'entry-grip');
    grip.setAttribute('aria-hidden', 'true');
    grip.title = 'Drag to reorder';
    // A drag replaces the grip on release. Suppress the follow-up compatibility tap.
    grip.addEventListener('touchstart', event => event.preventDefault(), { passive: false });
    let pointer = null;
    const targetAt = event => {
      const target = document.elementFromPoint(event.clientX, event.clientY)?.closest('li');
      return target?.parentElement === list ? target : null;
    };
    grip.addEventListener('pointerdown', event => {
      if (!event.isPrimary || event.button !== 0) return;
      grip.setPointerCapture(event.pointerId);
      pointer = event.pointerId;
      grip.classList.add('active');
    });
    grip.addEventListener('pointermove', event => {
      if (pointer !== event.pointerId) return;
      clearEntryTarget();
      const target = targetAt(event);
      if (target && target !== list.children[index]) target.dataset.entryTarget = '';
    });
    function reset(event) {
      if (pointer !== event.pointerId) return;
      pointer = null;
      grip.classList.remove('active');
      clearEntryTarget();
    }
    grip.addEventListener('pointercancel', reset);
    grip.addEventListener('lostpointercapture', reset);
    grip.addEventListener('pointerup', event => {
      if (pointer !== event.pointerId) return;
      const target = targetAt(event);
      reset(event);
      if (target) moveEntry(index, [...list.children].indexOf(target));
    });
    return grip;
  }
  destination.addEventListener('keydown', event => {
    if (event.key === 'Enter') {
      event.preventDefault();
      jump.click();
    }
  });
  const jumpFields = element('div', undefined, 'form-grid');
  jumpFields.append(field('Entry to move', entryChoice), field('New position', destination));
  entryChoice.addEventListener('change', () => { destination.value = entryChoice.value; });
  function draw(focusIndex, direction) {
    panel.error.textContent = '';
    undo.disabled = movesMade.length === 0;
    entryChoice.replaceChildren();
    for (const [i, entry] of entries.entries()) entryChoice.add(new Option((i + 1) + ' · ' + entry, String(i + 1)));
    entryChoice.selectedIndex = focusIndex ?? 0;
    destination.value = entryChoice.value;
    list.replaceChildren();
    for (const [index, entry] of entries.entries()) {
      const row = element('li');
      const content = element('div', undefined, 'card-ranking-row');
      const controls = element('div', undefined, 'actions');
      const title = element('span', entry, 'entry-handle');
      title.draggable = true;
      title.title = 'Drag onto another position';
      title.addEventListener('dragstart', event => {
        dragging = index;
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData('application/x-ranking-position', String(index));
      });
      title.addEventListener('dragend', () => {
        dragging = null;
        clearEntryTarget();
      });
      row.addEventListener('dragover', event => {
        if (dragging === null) return;
        clearEntryTarget();
        if (dragging === index) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = 'move';
        row.dataset.entryTarget = '';
      });
      row.addEventListener('dragleave', event => {
        if (!row.contains(event.relatedTarget)) row.removeAttribute('data-entry-target');
      });
      row.addEventListener('drop', event => {
        if (dragging === null) return;
        event.preventDefault();
        const source = dragging;
        dragging = null;
        clearEntryTarget();
        moveEntry(source, index);
      });
      content.append(touchGrip(index), title, controls);
      row.append(content);
      const moves = [-1, 1].map(offset => {
        const destination = index + offset;
        const move = button(offset < 0 ? '↑' : '↓', () => {
          moveEntry(index, destination);
        }, 'small', `${offset < 0 ? 'Move earlier' : 'Move later'}: ${entry}`);
        move.setAttribute('aria-description', 'Position ' + (index + 1) + ' of ' + entries.length);
        move.disabled = destination < 0 || destination >= entries.length;
        return move;
      });
      controls.append(...moves);
      list.append(row);
    }
    const focusedRow = list.children[focusIndex];
    if (focusedRow) {
      const moves = focusedRow.querySelectorAll('button');
      const preferred = moves[direction < 0 ? 0 : 1];
      (preferred.disabled ? focusedRow.querySelector('button:enabled') : preferred).focus();
    }
  }

  draw();
  const tools = element('div', undefined, 'actions');
  tools.append(jump, undo);
  panel.body.append(jumpFields, tools, list, announcement);
  panel.open(list.querySelector('button:enabled'));
}

function boardChooser() {
  const group = element('fieldset');
  const choices = element('div');
  const legend = element('legend', 'Boards to include');
  group.append(legend, choices);
  let read;
  function load(boards) {
    read = reviewChecklist(choices, boards, item => [item.name, item.format === 'tiers' ? 'Tiers' : 'Ranked',
      (item.kind === 'experience' ? ['experienced'] : ['experienced', 'origin']).map(lens => model.lensLabel(item, lens)).join(' / ')].join(' · '));
    for (const check of choices.querySelectorAll('input')) check.checked = true;
  }
  function selected() {
    const boards = read();
    if (!boards.length) throw new Error('Choose at least one board.');
    return boards;
  }
  return { group, load, selected };
}

function newYearDialog(template) {
  leaveSample();
  const templates = [model.defaultTemplate(), ...archive.templates];
  const chooser = boardChooser();
  const layoutIndex = template ? Math.max(0, templates.indexOf(template)) : 0;
  const used = new Set(archive.years.map(page => page.year));
  let suggested = new Date().getFullYear();
  while (suggested <= 9999 && used.has(suggested)) suggested++;
  const year = input('number', suggested <= 9999 ? suggested : '', { min: 1900, max: 9999, required: true });
  const layout = select(templates.map((item, index) => [String(index), item.name]), String(layoutIndex));
  const panel = makeDialog('Start a year', 'Pick a layout to start with. All its boards begin empty.', 'Create year', () => {
    const value = year.valueAsNumber;
    if (archive.years.some(item => item.year === value)) throw new Error(`${value} already has a yearbook. Open it from Years.`);
    const page = model.makeYear(value, { name: templates[Number(layout.value)].name, boards: chooser.selected() });
    archive.years.push(page);
    selection = { year: page, board: page.boards[0] ?? null, view: 'both' };
    dialog.close();
    changed(`Created ${page.year}.`, '.board-title');
  });
  const refresh = () => chooser.load(templates[Number(layout.value)].boards);
  layout.addEventListener('change', refresh);
  refresh();
  panel.body.append(field('Year', year), field('Starting layout', layout), chooser.group);
  panel.open(year);
}

function yearSettingsDialog(year) {
  const title = input('text', year.title, { placeholder: `${year.year} Favorites` });
  const intro = textArea(year.intro, 4);
  const panel = makeDialog('Year settings', 'Give this year a title and a few words about it.', 'Save year', () => {
    year.title = title.value.trim();
    year.intro = intro.value.trim();
    dialog.close();
    changed('Year updated.', 'h1');
  });
  panel.body.append(field('Year title', title), field('Introduction', intro));
  panel.footer.append(button('Delete year', () => {
    if (!confirm(`Delete ${year.year} and all of its boards from this archive?`)) return;
    archive.years.splice(archive.years.indexOf(year), 1);
    selectNewestYear();
    dialog.close();
    changed(`Deleted ${year.year}.`, 'h1');
  }, 'danger quiet'));
  panel.open(title);
}

function boardSettingsDialog(year, board) {
  const name = input('text', board?.name ?? '', { required: true });
  const allTime = year.year === null;
  const kind = select(allTime ?
    [['release', 'Release year'], ['event', 'Event year'], ['experience', 'Experience year only']] :
    [['release', 'Experienced + released'], ['event', 'Experienced + happened'], ['experience', 'Experienced only']],
  board?.kind ?? 'experience');
  kind.disabled = Boolean(board?.picks.some(pick => pick.originYear !== null));
  const format = select([['ranked', 'Ranked list'], ['tiers', 'S–D tiers']], board?.format ?? 'ranked');
  const color = select(Object.entries(model.colors), board?.color ?? 'plum');
  const position = board && select(year.boards.map((item, index) => [String(index), String(index + 1)]),
    String(year.boards.indexOf(board)));
  const panel = makeDialog(board ? 'Board settings' : 'Add a board',
    'Choose the lists to keep and how you want to rank them.', board ? 'Save board' : 'Create board', () => {
      const config = model.parseLayout({ name: name.value, kind: kind.value, format: format.value, color: color.value });
      if (year.boards.some(item => item !== board && model.key(item.name) === model.key(config.name))) {
        throw new Error('A board already has that name.');
      }
      if (board) {
        model.changeFormat(board, config.format);
        Object.assign(board, config);
        year.boards.splice(year.boards.indexOf(board), 1);
        year.boards.splice(Number(position.value), 0, board);
      } else {
        board = model.makeBoard(config);
        year.boards.push(board);
      }
      selection = { year, board, view: 'both' };
      dialog.close();
      changed(`${config.name} board ready.`, '.board-title');
    });
  const first = element('div', undefined, 'form-grid');
  first.append(field(allTime ? 'Date fields' : 'Lists', kind), field('Format', format));
  const second = element('div', undefined, 'form-grid');
  second.append(field('Board color', color));
  if (position) second.append(field('Board position', position));
  panel.body.append(field('Board name', name), first, second);
  if (kind.disabled) panel.body.append(element('p', 'The list type is tied to the release or event dates already on this board.', 'form-help'));
  if (board) panel.footer.append(button('Delete board', () => {
    if (board.picks.length && !confirm(`Delete ${board.name} and all of its picks?`)) return;
    year.boards.splice(year.boards.indexOf(board), 1);
    selection = { year, board: null, view: 'both' };
    dialog.close();
    changed(`Deleted ${board.name}.`, '.overview-heading');
  }, 'danger quiet'));
  panel.open(name);
}

function dateInput(value, placeholder) {
  return input('number', value ?? '', { min: 1900, max: 9999, placeholder: placeholder ?? 'Optional' });
}

function tvScoreEditor(pick) {
  const details = element('details', undefined, 'tv-score-editor');
  details.append(element('summary', 'TV score'));
  details.open = Boolean(pick?.tvScores);
  const fields = element('div', undefined, 'form-grid');
  const scores = new Map();
  for (const [id, label, weight] of model.tvCriteria) {
    const control = input('number', pick?.tvScores?.[id] ?? '', { min: 1, max: 5, step: 1 });
    scores.set(id, control);
    fields.append(field(label + ' (' + weight + '%)', control));
  }
  const provisional = input('checkbox', '', { checked: pick?.tvScores?.provisional ?? false });
  const label = element('label');
  label.append(provisional, ' Provisional score');
  const result = element('p', undefined, 'form-help');
  result.setAttribute('aria-live', 'polite');
  function values() {
    const entries = [...scores].map(([id, control]) => [id, control.value === '' ? null : control.valueAsNumber]);
    return { ...Object.fromEntries(entries), provisional: provisional.checked };
  }
  function update() {
    const valid = [...scores.values()].every(control => control.validity.valid);
    result.textContent = (valid && model.tvScoreLabel(values())) || 'Enter all five scores from 1 to 5 to calculate a total.';
  }
  details.addEventListener('input', update);
  details.append(fields, label, result);
  update();
  return { details, values };
}

function pickDialog(year, board, fromLens, pick, startDate, showRanking = false) {
  const trips = model.isTripBoard(board);
  const albums = model.key(board.name) === 'albums';
  const movies = model.key(board.name) === 'movies';
  const trip = trips ? tripEditor(pick, startDate) : null;
  const title = input('text', pick?.title ?? '', { required: true, placeholder: 'Title or name' });
  const runtime = input('number', pick?.runtimeMinutes ?? '', { min: '0.001', step: 'any' });
  const releaseType = select([['', 'Auto (under 30 min = EP)'], ['ep', 'EP'], ['album', 'Album']], pick?.releaseType || '');
  const credit = input('text', pick?.credit ?? '');
  const context = input('text', pick?.context ?? '');
  const sectionGenre = selection.albumSection === 'Untagged' ? '' : selection.albumSection;
  const genres = input('text', pick?.genres?.join(', ') ?? (!pick ? selection.genre || sectionGenre || '' : ''),
    { placeholder: trips ? 'Beach, road trip, wedding' : 'Separate genres with commas' });
  const score = input('number', pick?.rating ?? '', { min: 0, max: 10, step: 'any' });
  const note = textArea(pick?.note ?? '', 3);
  const ranking = element('details', undefined, 'card-ranking-editor');
  ranking.open = showRanking;
  const rankingName = input('text', pick?.ranking?.name ?? '', { placeholder: 'Seasons, Tracks, or Films' });
  const rankingEntries = textArea(pick?.ranking?.entries.join('\n') ?? '', 6);
  ranking.append(element('summary', 'Ranking inside this card'), field('Ranking name', rankingName),
    field('Entries, one per line from first to last', rankingEntries));
  const allTime = year.year === null;
  if (!pick) {
    const sources = [];
    for (const page of [...archive.years, archive.allTime].filter(Boolean)) {
      for (const source of page.boards) {
        if (source.kind !== board.kind || model.key(source.name) !== model.key(board.name)) continue;
        for (const item of source.picks) {
          if (item.ranking) sources.push([page.year ?? 'All-time', item]);
        }
      }
    }
    if (sources.length) {
      const choices = sources.map(([scope, item], i) => [String(i), scope + ' · ' + pickDescription(item) +
        ' · ' + item.ranking.name + ' (' + item.ranking.entries.length + ')']);
      const sourceList = select([['', 'Choose a saved ranking'], ...choices], '');
      const copy = button('Copy entries', () => {
        const saved = sources[sourceList.selectedIndex - 1][1].ranking;
        if ((rankingEntries.value.trim() || rankingName.value.trim()) &&
            !confirm('Replace the ranking name and entries in this draft?')) return;
        rankingName.value = saved.name;
        rankingEntries.value = saved.entries.join('\n');
        rankingEntries.focus();
      }, 'small');
      copy.disabled = true;
      sourceList.addEventListener('change', () => { copy.disabled = !sourceList.value; });
      ranking.append(field('Reuse a ranking from this category', sourceList), copy);
    }
  }
  const hasTvScore = pick?.tvScores || ['tv', 'tv show', 'tv shows', 'television'].includes(model.key(board.name));
  const rating = hasTvScore ? tvScoreEditor(pick) : null;
  const experienced = dateInput(pick?.experiencedYear ?? (!pick && (fromLens === 'experienced' || selection.newOnly) ? year.year : null), year.year);
  const origin = dateInput(pick?.originYear ?? (!pick && (fromLens === 'origin' || selection.newOnly) ? year.year : null), year.year);
  const placementGroup = element('fieldset');
  placementGroup.append(element('legend', 'Include this pick in'));
  const placementFields = new Map();
  for (const lens of model.lenses(board, year.year)) {
    const label = model.listHeading(board, lens, year.year);
    const current = board.lists[lens].find(item => item.id === pick?.id);
    const include = input('checkbox', '', { checked: pick ? Boolean(current) : lens === fromLens || Boolean(selection.newOnly) });
    const choices = board.format === 'tiers' ? model.tiers.map(value => [value, `${value} tier`]) :
      [[current && current.tier !== model.unranked ? current.tier : 'A', 'Ranked']];
    const tier = select([[model.unranked, 'Unranked'], ...choices], current?.tier ?? model.unranked);
    tier.disabled = !include.checked;
    tier.setAttribute('aria-label', `Placement for ${label}`);
    const row = element('div', undefined, 'placement-option');
    const checkboxLabel = element('label');
    checkboxLabel.append(include, label);
    row.append(checkboxLabel);
    row.append(tier);
    placementFields.set(lens, { include, tier });
    placementGroup.append(row);
    include.addEventListener('change', () => {
      tier.disabled = !include.checked;
      const date = lens === 'origin' ? origin : experienced;
      if (include.checked && !date.value && !allTime) date.value = year.year;
    });
  }

  const panel = makeDialog(pick ? (trips ? 'Edit trip' : 'Edit pick') : (trips ? 'Add a trip' : 'Add a pick'),
    board.name, trips ? 'Save trip' : 'Save pick', () => {
    const placements = {};
    for (const [lens, { include, tier }] of placementFields) {
      if (include.checked) placements[lens] = tier.value;
    }
    const tripInfo = trip?.value();
    const entries = rankingEntries.value.split(/\r?\n/).map(entry => entry.trim()).filter(Boolean);
    if (entries.length && !rankingName.value.trim()) {
      ranking.open = true;
      rankingName.focus();
      throw new Error('Name the ranking inside this card.');
    }
    const id = model.savePick(board, year.year, pick?.id, {
      title: title.value,
      ...(albums || movies ? { runtimeMinutes: runtime.value === '' ? null : runtime.valueAsNumber } : {}),
      ...(albums ? { releaseType: releaseType.value } : {}),
      credit: credit.value,
      context: context.value,
      genres: model.genresFrom(genres.value),
      rating: score.value === '' ? null : score.valueAsNumber,
      note: note.value,
      ranking: entries.length ? { name: rankingName.value, entries } : null,
      originYear: origin.value === '' ? null : origin.valueAsNumber,
      experiencedYear: experienced.value === '' ? null : experienced.valueAsNumber,
      ...(trip ? { trip: tripInfo } : {}),
      ...(rating ? { tvScores: rating.values() } : {}),
    }, placements);
    const rankedIn = placements[fromLens] ? fromLens : Object.keys(placements)[0];
    if (selection.view !== 'both') selection.view = rankedIn;
    if (placements[rankedIn] !== model.unranked) selection.unrankedOnly = false;
    dialog.close();
    if (selection.calendar && tripInfo?.start) selection.tripMonth = tripInfo.start.slice(0, 7);
    changed(trips ? (pick ? 'Trip updated.' : 'Trip added.') : (pick ? 'Pick updated.' : 'Pick added.'),
      selection.calendar ? '#calendar-month' : `.lane[data-lens="${rankedIn}"] [data-pick-id="${id}"] .pick-content`);
  });
  const dates = element('div', undefined, 'form-grid');
  if (board.kind !== 'experience') dates.append(field(board.kind === 'event' ? 'Event year' : 'Release year', origin));
  if (!trips || allTime) dates.append(field(trips ? 'Trip year if dates are unknown' : 'Year you experienced it', experienced));
  const metadata = element('div', undefined, 'form-grid');
  if (albums || movies) metadata.append(field('Runtime (minutes)', runtime));
  if (albums) metadata.append(field('Release type', releaseType));
  const creditLabel = ({ albums: 'Artist', books: 'Author', movies: 'Director' })[model.key(board.name)] ?? 'Creator or artist';
  if (!trips || pick?.credit) metadata.append(field(trips ? 'Credit' : creditLabel, credit));
  metadata.append(field(trips ? 'Destination' : board.kind === 'event' ? 'Event, venue, or date' : 'Context', context),
    field(trips ? 'Trip tags' : 'Genres or tags', genres), field('Personal score out of 10', score));
  panel.body.append(field(trips ? 'Trip name' : 'Pick title', title));
  if (trip) panel.body.append(trip.dates, trip.choices);
  panel.body.append(metadata);
  if (albums) {
    const presets = element('div', undefined, 'actions album-presets');
    for (const [genre] of model.albumSections) {
      presets.append(button('+ ' + genre, () => {
        genres.value = model.genresFrom([genres.value, genre].join(',')).join(', ');
      }, 'small', 'Add genre ' + genre));
    }
    panel.body.append(presets);
  }
  const annualEvent = !allTime && board.kind === 'event';
  if (annualEvent && !pick) {
    const both = button('Include in both for ' + year.year, () => {
      origin.value = experienced.value = year.year;
      for (const { include, tier } of placementFields.values()) {
        include.checked = true;
        tier.disabled = false;
      }
      placementFields.get(fromLens).tier.focus();
    }, 'small');
    panel.body.append(both);
  }
  const sameYear = annualEvent && pick?.experiencedYear === year.year && pick.originYear === year.year &&
    [...placementFields.values()].every(item => item.include.checked);
  const placementDetails = sameYear ? element('div', undefined, 'placement-details') : panel.body;
  if (dates.childElementCount) placementDetails.append(dates);
  placementDetails.append(placementGroup);
  if (!allTime && board.kind !== 'experience') {
    placementDetails.append(element('p', 'Choose one or both lists. A pick can have a different rank in each.', 'form-help'));
  }
  if (sameYear) {
    const details = element('details');
    const labels = [...placementFields].map(([lens, { tier }]) => {
      const position = model.orderedList(board, lens).findIndex(item => item.id === pick.id) + 1;
      const rank = tier.value === model.unranked ? 'unranked' : board.format === 'tiers' ? tier.value + ' tier' : '#' + position;
      return model.lensLabel(board, lens) + ' ' + rank;
    });
    const summary = element('summary', year.year + ' · ' + labels.join(' · ') + ' · Edit years or lists');
    placementDetails.addEventListener('input', () => { summary.textContent = 'Review years and lists'; });
    placementDetails.addEventListener('invalid', () => { details.open = true; }, true);
    details.append(summary, placementDetails);
    panel.body.append(details);
  }
  panel.body.append(field(trips ? 'Trip highlights' : 'Why it stuck', note));
  if (rating) panel.body.append(rating.details);
  panel.body.append(ranking);
  if (!pick) panel.footer.append(button('Paste a list', () => pasteListDialog(year, board, fromLens), 'quiet'));
  if (!pick && !allTime && fromLens === 'experienced' && MediaImport.configuration(board.name)) {
    panel.footer.append(button('Import CSV', () => mediaImportDialog(year, board), 'quiet'));
  }
  if (pick) panel.footer.append(button('Delete pick', () => {
    if (!confirm('Delete this pick from the board and every list it appears in?')) return;
    model.removePick(board, pick.id);
    dialog.close();
    changed('Deleted pick.', '.board-title');
  }, 'danger quiet'));
  panel.open(showRanking ? rankingEntries : title);
}

function mediaImportDialog(year, board) {
  const [provider, name] = MediaImport.configuration(board.name);
  const file = input('file', '', { accept: '.csv,text/csv' });
  const results = element('div', undefined, 'media-review');
  const movies = model.key(board.name) === 'movies' && board.kind === 'release';
  const lens = select([['experienced', 'Watched — Letterboxd diary or IMDb review'],
    ['origin', 'Released — IMDb listed release date']], 'experienced');
  const status = element('p', undefined, 'form-help');
  status.setAttribute('role', 'status');
  const director = select([['', 'All directors']], '');
  const directorField = field('Filter by director', director);
  directorField.hidden = true;
  function filterDirectors() {
    let visible = 0;
    for (const item of candidates) {
      item.label.hidden = Boolean(director.value && !item.names.includes(director.value));
      if (item.label.hidden) item.checkbox.checked = false;
      else visible++;
    }
    if (director.value) count.textContent = visible + ' candidates for ' + director.selectedOptions[0].textContent + '.';
    else count.textContent = '';
  }
  const count = element('p', '', 'form-help');
  count.setAttribute('role', 'status');
  director.addEventListener('change', filterDirectors);
  let candidates = [];
  let selectedRatings;
  const detail = board.name.trim().toLowerCase() === 'movies'
    ? 'Choose IMDb ratings, Letterboxd diary.csv or a Films CSV. Films links ratings to existing cards only. For IMDb Watched, confirm you watched the movie in ' + year.year + '.'
    : provider === 'imdb'
      ? 'IMDb provides a rating date. Select only titles you watched in ' + year.year + '.'
      : 'Review books whose Date Read falls in ' + year.year + '.';
  const panel = makeDialog('Import ' + name, detail, 'Add selected', () => {
    if (selectedRatings) {
      const plans = selectedRatings();
      if (!plans.length) throw new Error('Select at least one movie to link.');
      const { result, undo } = stageImport(board, copy => model.applyFilmRatings(copy, plans));
      dialog.close();
      changed('Linked ratings on ' + result.length + ' movie cards. Both lists are unchanged.', 'h1', undo);
      return;
    }
    const chosen = candidates.filter(item => item.checkbox.checked).map(item => item.row);
    if (!chosen.length) throw new Error('Select at least one title.');
    const { result: added, undo } = stageImport(board, copy => model.addImportedMedia(copy, year.year, chosen, lens.value));
    dialog.close();
    if (selection.view !== 'both') selection.view = lens.value;
    selection.genre = '';
    selection.newOnly = false;
    changed('Imported ' + added.length + ' into ' + model.listHeading(board, lens.value, year.year) + '. New placements start unranked.',
      `.lane[data-lens="${lens.value}"] [data-pick-id="${added[0]}"] .pick-content`, undo);
  });
  let request = 0;
  async function previewFile() {
    const version = ++request;
    const selectedFile = file.files[0];
    directorField.hidden = true;
    director.replaceChildren(new Option('All directors', ''));
    count.textContent = '';
    candidates = [];
    selectedRatings = null;
    lens.disabled = false;
    results.replaceChildren();
    status.textContent = selectedFile ? 'Reading CSV…' : 'Choose a CSV file.';
    if (!selectedFile) return;
    try {
      const text = await selectedFile.text();
      if (version !== request || !dialog.contains(results)) return;
      const films = movies && MediaImport.filmRatings(text);
      if (films) {
        lens.disabled = true;
        const plans = model.planFilmRatings(board, films);
        const ready = plans.filter(plan => plan.status === 'attach');
        const held = plans.filter(plan => plan.status === 'hold');
        status.textContent = ready.length + ' movies to confirm · ' + held.length +
          ' held for review. Match title and release year. No new cards or list changes.';
        selectedRatings = reviewChecklist(results, ready, plan =>
          plan.title + ' (' + plan.year + ') · ' + plan.missing.map(model.mediaOriginLabel).join(' · '));
        for (const plan of held) results.append(element('p', plan.title + ' · Check IDs, dates or duplicates.'));
        return;
      }
      const preview = MediaImport.candidates(text, board.name, year.year, lens.value);
      const plans = model.planImportedMedia(board, year.year, preview.rows, lens.value);
      const available = plans.filter(plan => ['new', 'link', 'attach'].includes(plan.status));
      const conflicts = plans.filter(plan => plan.status === 'conflict');
      const skipped = preview.missingDate + preview.outsideYear + preview.wrongType + preview.invalid + preview.repeated;
      status.textContent = available.length + ' candidates · ' + (plans.length - available.length - conflicts.length) +
        ' already on list · ' + conflicts.length + ' conflicts · ' + skipped + ' rows outside the selection (' +
        preview.missingDate + ' without a valid date)';
      const credits = new Map();
      for (const { row, pick, status: action, attach } of available) {
        const label = element('label');
        const checkbox = input('checkbox', '');
        const identity = [row.title, row.originYear, row.credit].filter(Boolean).join(' · ');
        let title = identity;
        if (action === 'attach' || attach) {
          title = 'Confirm same movie as “' + pick.title + '” · Link ' + identity +
            (attach ? ' and add to ' + model.lensLabel(board, lens.value) : ' · Keep placement');
        } else if (pick) {
          title = 'Add “' + pick.title + '” to ' + model.lensLabel(board, lens.value) + ' · Keep saved ratings · CSV: ' + identity;
        }
        label.append(checkbox, element('span', title + ' · ' + model.mediaOriginLabel(row.mediaOrigin)));
        results.append(label);
        const names = (row.credit ?? '').split(',').map(value => value.trim()).filter(Boolean);
        for (const name of names) credits.set(model.key(name), name);
        candidates.push({ row, checkbox, label, names: names.map(model.key) });
      }
      for (const [key, value] of [...credits].sort((a, b) => a[1].localeCompare(b[1]))) {
        director.add(new Option(value, key));
      }
      directorField.hidden = !credits.size;
      for (const { row } of conflicts) {
        results.append(element('p', `Skipped ${row.title} · Check matching titles, source IDs or years.`));
      }
    } catch (error) {
      if (version === request) status.textContent = error.message;
    }
  }
  file.addEventListener('change', previewFile);
  lens.addEventListener('change', previewFile);
  if (movies) panel.body.append(field('Import into', lens));
  panel.body.append(field(name + ' CSV file', file), directorField, count, status, results);
  panel.open(file);
}

function pasteListDialog(year, board, lens) {
  const list = textArea('', 8);
  list.required = true;
  const label = model.listHeading(board, lens, year.year);
  const placement = selection.newOnly ? { experienced: model.unranked, origin: model.unranked } : { [lens]: model.unranked };
  const panel = makeDialog('Paste a list', `Add one title per line. Picks go into “${label}” in the order you paste them.`,
    'Add picks', () => {
      const titles = list.value.split(/\r?\n/).map(title => title.trim()).filter(Boolean);
      if (!titles.length) throw new Error('Paste at least one title.');
      if (titles.length > 100) throw new Error('Paste up to 100 titles at a time.');
      const { result: first, undo } = stageImport(board, copy => {
        const genres = model.genresFrom(selection.genre || (selection.albumSection === 'Untagged' ? '' : selection.albumSection) || '');
        return titles.map(title => model.savePick(copy, year.year, null, { title, note: '', genres }, placement))[0];
      });
      dialog.close();
      changed(`Added ${titles.length} ${titles.length === 1 ? 'pick' : 'picks'}.`,
        `.lane[data-lens="${lens}"] [data-pick-id="${first}"] .pick-content`, undo);
    });
  panel.body.append(field('Titles', list));
  panel.body.append(element('p', 'Pasted picks start unranked.', 'form-help'));
  panel.open(list);
}

function saveTemplateDialog(year) {
  const chooser = boardChooser();
  chooser.load(year.boards);
  const name = input('text', '', { required: true, placeholder: 'My favorites layout' });
  const panel = makeDialog('Save as a template', 'Keep the board names, order, colors, and formats for another year. Your picks and notes stay in your archive.',
    'Save template', () => {
      const template = model.templateFromYear({ boards: chooser.selected() }, name.value);
      const normalized = model.key(template.name);
      if (normalized === model.key(model.defaultTemplate().name)) throw new Error('Choose a different name from the built-in template.');
      const index = archive.templates.findIndex(item => model.key(item.name) === normalized);
      if (index !== -1 && !confirm(`Replace the saved template “${archive.templates[index].name}”?`)) return;
      if (index < 0) archive.templates.push(template);
      else archive.templates[index] = template;
      changed(`Saved “${template.name}” to Templates.`);
      templateLibraryDialog();
    });
  panel.body.append(field('Template name', name), chooser.group);
  panel.open(name);
}

function downloadTemplate(template) {
  const filename = model.key(template.name).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'favorites';
  download(`${filename}.template.json`, model.writeTemplate(template), 'application/json');
}

function templateLibraryDialog() {
  const panel = makeDialog('Templates', 'Start a year from a saved layout. A template download includes its name and board names, colors, and settings.');
  const builtIn = model.defaultTemplate();
  for (const template of [builtIn, ...archive.templates]) {
    const card = element('section', undefined, 'template-card');
    const actions = element('div', undefined, 'actions');
    actions.append(button('Use layout', () => newYearDialog(template === builtIn ? undefined : template), 'small', `Use ${template.name}`),
      button('Download template', () => downloadTemplate(template), 'small', `Download ${template.name}`));
    if (template !== builtIn) actions.append(button('Remove', () => {
      if (!confirm(`Remove the saved template “${template.name}”?`)) return;
      archive.templates.splice(archive.templates.indexOf(template), 1);
      changed('Template removed.');
      templateLibraryDialog();
    }, 'small quiet danger', `Remove ${template.name}`));
    card.append(element('strong', template.name), element('p', template.boards.map(board => board.name).join(' · ')), actions);
    panel.body.append(card);
  }
  const importButton = button('Import template', () => templateInput.click(), 'primary');
  panel.footer.append(importButton, button('Done', () => dialog.close(), 'quiet'));
  panel.open(importButton);
}

function importTemplate(_file, text) {
  const template = model.readTemplate(text);
  const taken = new Set([model.defaultTemplate(), ...archive.templates].map(item => model.key(item.name)));
  const original = template.name;
  for (let suffix = 2; taken.has(model.key(template.name)); suffix += 1) template.name = `${original} (${suffix})`;
  archive.templates.push(template);
  changed(`Imported “${template.name}”.`);
  templateLibraryDialog();
}

$('#new-year').addEventListener('click', () => newYearDialog());
$('#new-board').addEventListener('click', () => boardSettingsDialog(selection.year));
$('#export-unreadable').addEventListener('click', () => {
  if (unreadableDraft) download('original-draft.txt', lastDraft, 'text/plain;charset=utf-8');
});
$('#replace-unreadable').addEventListener('click', replaceUnreadableDraft);
$('#templates').addEventListener('click', templateLibraryDialog);
$('#compare-ballot').addEventListener('click', () => compareBallotDialog(selection.year));
$('#leave-sample').addEventListener('click', leaveSample);
$('#open-archive').addEventListener('click', () => archiveInput.click());
$('#merge-archive').addEventListener('click', () => $('#merge-file').click());
$('#save-archive').addEventListener('click', saveBackup);
attachFileInput(archiveInput, openBackup);
attachFileInput($('#merge-file'), mergeBackup);
attachFileInput(templateInput, importTemplate);

window.addEventListener('storage', event => {
  if ([draftKey, null].includes(event.key) && event.newValue !== lastDraft) {
    status('The browser draft changed in another tab. Reload to see it or download this tab’s backup to keep working separately.', 'error');
  }
});

window.addEventListener('beforeunload', event => {
  if (!unprotectedChanges) return;
  event.preventDefault();
  event.returnValue = true;
});

restoreDraft();
render();
