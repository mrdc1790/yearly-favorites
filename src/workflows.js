'use strict';

function reviewChecklist(container, rows, labelOf, selectable = () => true) {
  const checks = [];
  const list = element('div', undefined, 'media-review');
  for (const row of rows) {
    const label = element('label');
    const check = input('checkbox', '');
    label.append(check, element('span', labelOf(row)));
    check.disabled = !selectable(row);
    if (!check.disabled) checks.push({ row, check });
    list.append(label);
  }
  container.replaceChildren();
  if (checks.length) {
    const actions = element('div', undefined, 'actions');
    for (const [label, state] of [['Select all', true], ['Clear selection', false]]) {
      actions.append(button(label, () => {
        for (const { check } of checks) check.checked = state;
      }, 'small'));
    }
    container.append(actions);
  }
  if (rows.length) container.append(list);
  return () => checks.filter(({ check }) => check.checked).map(({ row }) => row);
}

function pickDescription(pick) {
  return [pick.title, pick.credit, pick.context].filter(Boolean).join(' · ');
}

function tagAlbumsDialog(board) {
  const genre = select([['', 'Choose a genre'], ...model.albumSections.map(([name]) => [name, name])], '');
  const custom = input('text', '');
  const results = element('div');
  const rows = board.picks.filter(pick => model.albumMatches(pick, selection.albumSection) &&
    (!selection.genre || pick.genres?.some(tag => model.key(tag) === selection.genre)));
  const selected = reviewChecklist(results, rows, pickDescription);
  const panel = makeDialog('Tag albums', 'Choose a genre and select the albums to tag. Existing tags stay on each album.',
    'Apply tags', () => {
      const tags = model.genresFrom(custom.value || genre.value);
      const picks = selected();
      if (!tags.length || !picks.length) throw new Error('Choose a genre and at least one album.');
      for (const pick of picks) pick.genres = model.genresFrom([...(pick.genres ?? []), ...tags].join(';'));
      dialog.close();
      changed(`Tagged ${picks.length} ${picks.length === 1 ? 'album' : 'albums'}.`, '.board-title');
    });
  panel.body.append(field('Genre section', genre), field('Or enter custom genres', custom),
    rows.length ? results : element('p', 'No albums in this section.'));
  panel.open(genre);
}

function sheetImportDialog(page, board) {
  const file = input('file', '', { accept: '.csv,.tsv,text/csv,text/tab-separated-values' });
  const paste = textArea('', 4);
  paste.placeholder = 'Paste rows with their column headers';
  const assume = input('checkbox', '');
  const results = element('div');
  const summary = element('p', 'Choose a file or paste cells to preview.', 'form-help');
  summary.setAttribute('role', 'status');
  let selected = () => [];
  let request = 0;
  const panel = makeDialog('Import picks', 'Picks start unranked unless a Tier column specifies S–D. Review additions for ' + board.name + '.',
    'Add selected', () => {
      const rows = selected();
      if (!rows.length) throw new Error('Preview your file or pasted cells and select at least one pick.');
      const { added, linked, existing, conflict } = SheetImport.apply(board, page.year, rows);
      dialog.close();
      if (added || linked) selection = { year: page, board, view: 'both' };
      changed(`${added} added · ${linked} added to another list · ${existing} already on list · ${conflict} conflicts skipped.`, '.board-title');
    });
  function clearPreview() {
    request++;
    selected = () => [];
    submit.disabled = true;
    results.replaceChildren();
    summary.textContent = 'Preview these rows to choose what to add.';
  }
  const preview = button('Preview rows', async () => {
    clearPreview();
    const version = request;
    try {
      const source = file.files[0];
      if (source?.size > 4_000_000) throw new Error('Choose a CSV or TSV under 4 MB.');
      const text = paste.value.trim() || (source && await source.text());
      if (version !== request || !dialog.contains(results) || !dialog.open) return;
      if (!text) throw new Error('Choose a file or paste spreadsheet cells.');
      if (text.length > 4_000_000) throw new Error('Paste up to 4 million characters at a time.');
      const { rows, skipped, repeated, invalidDates } = SheetImport.candidates(text, page.year, board.kind, assume.checked);
      if (rows.length > 2000) throw new Error('Preview up to 2,000 candidates at a time. Split the source into smaller batches with headers.');
      const statuses = new Map(rows.map(row => [row, SheetImport.planPick(board, page.year, row).status]));
      const selectable = row => ['added', 'linked'].includes(statuses.get(row));
      submit.disabled = !rows.some(selectable);
      summary.textContent = `${rows.filter(selectable).length} selectable of ${rows.length} candidates · ${skipped} ineligible or incomplete · ${repeated} repeated.`;
      if (invalidDates) summary.textContent += ` Invalid dates ignored in ${invalidDates} ${invalidDates === 1 ? 'row' : 'rows'}. Check the destination lists.`;
      selected = reviewChecklist(results, rows, row => {
        const { pick, placements } = row;
        const lists = Object.keys(placements).map(lens => model.listHeading(board, lens, page.year));
        const status = {
          added: 'New card', linked: 'Add to another list', existing: 'Already on list', conflict: 'Conflict, skipped',
        }[statuses.get(row)];
        const rating = pick.rating == null ? '' : `Source score ${pick.rating}/10`;
        const tier = Object.values(placements)[0];
        const placement = tier === model.unranked ? 'Source unranked' : `Source tier ${tier}`;
        return [pickDescription(pick), pick.originYear, status, lists.join(' / '), rating, placement].filter(Boolean).join(' · ');
      }, selectable);
    } catch (error) {
      if (version === request) summary.textContent = error.message;
    }
  });
  for (const control of [file, paste, assume]) control.addEventListener('input', clearPreview);
  const submit = panel.footer.querySelector('[type="submit"]');
  submit.disabled = true;
  panel.body.append(field('CSV or TSV file', file), field('Or paste cells', paste));
  if (page.year !== null) {
    const label = element('label');
    label.append(assume, ` Treat entries without an experience date as experienced in ${page.year}`);
    panel.body.append(label);
  }
  panel.body.append(preview, summary, results);
  if (page.year !== null && MediaImport.configuration(board.name)) {
    panel.footer.append(button('IMDb, Letterboxd, or Goodreads', () => mediaImportDialog(page, board), 'quiet'));
  }
  panel.open(file);
}

function allTimeCandidatesDialog(board) {
  const seen = new Set(board.picks.map(model.pickKey));
  const rows = [];
  const years = [...archive.years].sort((a, b) => b.year - a.year);
  for (const page of years) {
    const annual = page.boards.find(item => model.key(item.name) === model.key(board.name));
    if (!annual) continue;
    for (const pick of annual.picks) {
      const key = model.pickKey(pick);
      if (!pick.title.trim() || seen.has(key)) continue;
      seen.add(key);
      rows.push({ pick, year: page.year });
    }
  }
  const results = element('div');
  const selected = reviewChecklist(results, rows, row => `${pickDescription(row.pick)} · ${row.year} board`);
  const panel = makeDialog('Bring picks to all-time', 'Copy picks from your yearly ' + board.name + ' boards into a separate ranking.',
    rows.length ? 'Add selected' : null, () => {
      const picks = selected();
      if (!picks.length) throw new Error('Select at least one pick.');
      for (const { pick } of picks) model.savePick(board, null, null, pick, { experienced: model.unranked });
      dialog.close();
      changed(`Added ${picks.length} all-time picks.`, '.board-title');
    });
  panel.body.append(rows.length ? results : element('p', 'No new picks from yearly boards with this name.'));
  panel.open();
}

function faceOffDialog(board, lens, placements) {
  const original = placements.map(item => item.id);
  const picks = new Map(board.picks.map(pick => [pick.id, pick]));
  const game = Ranking.faceOff(original);
  const progress = element('p', undefined, 'form-help');
  progress.setAttribute('role', 'status');
  const stage = element('div', undefined, 'faceoff');
  const panel = makeDialog('Face-off', 'Choose the pick you’d rank higher. Apply the new order when you’re done.');
  const undo = button('Undo choice', () => { game.undo(); draw(); }, 'quiet');
  const apply = button('Apply ranking', () => {
    try {
      model.reorderSubset(board, lens, original, game.result());
      dialog.close();
      changed('Face-off ranking applied.', '.board-title');
    } catch (error) {
      panel.error.textContent = error.message;
    }
  }, 'primary');
  panel.body.append(progress, stage);
  panel.footer.append(apply, undo, button('Cancel', () => dialog.close(), 'quiet'));
  function draw() {
    stage.replaceChildren();
    progress.textContent = `${game.progress} of ${original.length} picks placed`;
    undo.disabled = !game.canUndo;
    apply.hidden = !game.complete;
    if (game.complete) {
      const order = element('ol', undefined, 'faceoff-result');
      for (const id of game.result()) order.append(element('li', pickDescription(picks.get(id))));
      stage.append(order);
      apply.focus();
      return;
    }
    for (const [index, id] of game.pair.entries()) {
      stage.append(button(pickDescription(picks.get(id)), () => {
        game.choose(index === 0);
        draw();
      }, 'faceoff-choice'));
    }
    stage.firstElementChild.focus();
  }
  panel.open();
  draw();
}

function shareBallotDialog(page) {
  const name = input('text', '', { maxLength: 80, placeholder: 'Optional' });
  const ballot = Ranking.ballot(page, '');
  const choicesByList = new Map();
  const panel = makeDialog('Share ballot',
    'Choose ranked lists to share. The file includes the year or all-time scope, board names, titles, credits, context, and ranks or tiers. Check the preview for personal details.',
    'Download ballot', () => {
      const lists = ballot.lists.filter(list => choicesByList.get(list).check.checked);
      const text = Ranking.writeBallot({ ...ballot, name: name.value.trim(), lists });
      download(`favorites-${page.year ?? 'all-time'}.ballot.json`, text, 'application/json');
      dialog.close();
      status('Ballot download started.');
    });
  panel.body.append(field('Your display name', name));
  const submit = panel.footer.querySelector('[type="submit"]');
  if (ballot.lists.length) {
    const choices = element('fieldset', undefined, 'ballot-choices');
    choices.append(element('legend', 'Lists to include'));
    const feedback = element('p', '', 'form-help');
    feedback.setAttribute('role', 'status');
    const preview = element('details', undefined, 'comparison-card ballot-preview');
    preview.append(element('summary', `Preview ${ballot.year ?? 'all-time'} ballot`));
    function update() {
      let count = 0;
      for (const { check, section } of choicesByList.values()) {
        section.hidden = !check.checked;
        if (check.checked) count++;
      }
      panel.error.textContent = '';
      submit.disabled = !count;
      preview.hidden = !count;
      feedback.textContent = count ? `${count} of ${ballot.lists.length} lists selected.` : 'Choose at least one list.';
    }
    const controls = element('div', undefined, 'actions');
    if (ballot.lists.length > 1) {
      for (const [label, checked] of [['Select all', true], ['Clear selection', false]]) {
        controls.append(button(label, () => {
          for (const { check } of choicesByList.values()) check.checked = checked;
          update();
        }, 'small'));
      }
      choices.append(controls);
    }
    for (const list of ballot.lists) {
      const board = page.boards.find(item => item.name === list.board);
      const heading = `${list.board} · ${model.listHeading(board, list.lens, page.year)}`;
      const check = input('checkbox', '', { checked: true });
      const label = element('label');
      label.append(check, element('span', `${heading} (${list.entries.length})`));
      choices.append(label);
      const section = element('section');
      const entries = element('ul');
      for (const [index, pick] of list.entries.entries()) {
        entries.append(element('li', `${pick.tier ?? '#' + (index + 1)} · ${pickDescription(pick)}`));
      }
      section.append(element('h3', heading), entries);
      preview.append(section);
      choicesByList.set(list, { check, section });
      check.addEventListener('change', update);
    }
    panel.body.append(choices, feedback, preview);
    update();
  } else {
    submit.disabled = true;
    panel.body.append(element('p', 'Rank at least one pick before sharing.'));
  }
  panel.open(name);
}

function compareBallotDialog(page) {
  const file = input('file', '', { accept: '.json,application/json' });
  const result = element('div', undefined, 'comparison');
  const summary = element('p', '', 'form-help');
  summary.setAttribute('role', 'status');
  const panel = makeDialog('Compare ballots', 'Choose a friend’s ballot to see your shared picks and each list’s favorites.');
  const own = Ranking.ballot(page, 'You');
  panel.body.append(field('Friend’s ballot', file), summary, result);
  panel.footer.append(button('Done', () => dialog.close(), 'quiet'));
  file.addEventListener('change', async () => {
    result.replaceChildren();
    summary.textContent = '';
    panel.error.textContent = '';
    const source = file.files[0];
    if (!source) return;
    try {
      if (source.size > Ranking.maxBallotBytes) throw new Error('Choose a ballot up to 4 MB.');
      const friend = Ranking.readBallot(await source.text());
      if (file.files[0] !== source || !dialog.contains(result)) return;
      const friendName = friend.name.trim() || 'Friend';
      const scope = ballot => ballot.year ?? 'All-time';
      const comparison = Ranking.compare(own, friend);
      const shared = comparison.filter(item => item.overlap.length).length;
      const uncertain = comparison.reduce((count, item) => count + item.ambiguous.length, 0);
      const scopes = own.lists.length ? `You (${scope(own)}) · ${friendName} (${scope(friend)})` :
        `${friendName} · ${scope(friend)}`;
      summary.textContent = `${scopes}. Lists with shared picks: ${shared} of ${comparison.length}.` +
        (uncertain ? ` Ambiguous matches excluded: ${uncertain}.` : '');
      for (const { left, right, overlap, ambiguous } of comparison) {
        const list = left ?? right;
        const card = element('details', undefined, 'comparison-card');
        const localBoard = page?.boards.find(board => model.key(board.name) === model.key(list.board));
        const kind = localBoard?.kind ?? (['live sets', 'festivals'].includes(model.key(list.board)) ? 'event' : 'release');
        const label = own.year === null && friend.year === null && list.lens === 'experienced' ? 'All-time' :
          model.lensLabel({ name: list.board, kind }, list.lens);
        card.open = Boolean(overlap.length || ambiguous.length);
        card.append(element('summary', `${list.board} · ${label} · ${overlap.length} shared`));
        if (overlap.length) {
          const matches = element('ul', undefined, 'shared-picks');
          for (const { pick, yours, theirs } of overlap) {
            matches.append(element('li', `${pickDescription(pick)} — You ${yours} / ${friendName} ${theirs}`));
          }
          card.append(matches);
        }
        if (ambiguous.length) {
          card.append(element('p', 'These entries repeat on at least one ballot. Add a credit or context to distinguish them.'));
          const repeats = element('ul');
          for (const pick of ambiguous) repeats.append(element('li', pickDescription(pick)));
          card.append(repeats);
        }
        const sides = element('div', undefined, 'comparison-sides');
        for (const [side, label] of [[left, 'You'], [right, friendName]]) {
          const column = element('div');
          column.append(element('h3', side?.entries.length > 10 ? `${label} · First 10 of ${side.entries.length}` : label));
          if (side) {
            const entries = element('ul');
            for (const [index, pick] of side.entries.slice(0, 10).entries()) {
              entries.append(element('li', `${pick.tier ?? '#' + (index + 1)} · ${pickDescription(pick)}`));
            }
            column.append(entries);
          } else column.append(element('p', 'No picks on this list.'));
          sides.append(column);
        }
        card.append(sides);
        result.append(card);
      }
    } catch (error) {
      if (file.files[0] === source) panel.error.textContent = error.message;
    }
  });
  panel.open(file);
}
