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
      const { result, undo } = stageImport(board, copy => SheetImport.apply(copy, page.year, rows));
      const { added, linked, existing, conflict } = result;
      dialog.close();
      if (added || linked) selection = { year: page, board, view: 'both' };
      changed(`${added} added · ${linked} added to another list · ${existing} already on list · ${conflict} conflicts skipped.`, '.board-title', undo);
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
      const { rows, skipped, repeated, invalidDates, snapshot, issues = [] } = SheetImport.candidates(text, page.year, board.kind, assume.checked);
      if (rows.length > 2000) throw new Error('Preview up to 2,000 candidates at a time. Split the source into smaller batches with headers.');
      const statuses = new Map(rows.map(row => [row, SheetImport.planPick(board, page.year, row).status]));
      const selectable = row => ['added', 'linked'].includes(statuses.get(row));
      submit.disabled = !rows.some(selectable);
      summary.textContent = `${rows.filter(selectable).length} selectable of ${rows.length} candidates · ${skipped} ineligible or incomplete · ${repeated} repeated.`;
      if (snapshot) {
        summary.textContent += ' ' + snapshot.category + ' · ' + snapshot.verified_date_or_range + ' · ' + snapshot.source_id +
          '. Check the destination category. Keep the original CSV for evidence. Only title and credit are added as unranked picks.';
      }
      if (invalidDates) summary.textContent += ` Invalid dates ignored in ${invalidDates} ${invalidDates === 1 ? 'row' : 'rows'}. Check the destination lists.`;
      selected = reviewChecklist(results, rows, row => {
        const { pick, placements } = row;
        const lists = Object.keys(placements).map(lens => model.listHeading(board, lens, page.year));
        const status = {
          added: 'New card', linked: 'Add to another list', existing: 'Already on list', conflict: 'Conflict, skipped',
        }[statuses.get(row)];
        if (row.evidence) {
          const evidence = row.evidence;
          return [pickDescription(pick), status, 'Page / region ' + evidence.page_or_region, 'Row ' + evidence.source_row,
            'ID ' + evidence.candidate_id, 'Rank ' + (evidence.rank_as_written || 'unknown'), evidence.tie_or_tier,
            'Score ' + (evidence.score_as_written || 'unknown'), evidence.rubric_reference, evidence.date_as_written].filter(Boolean).join(' · ');
        }
        const rating = pick.rating == null ? '' : `Source score ${pick.rating}/10`;
        const tier = Object.values(placements)[0];
        const placement = tier === model.unranked ? 'Source unranked' : `Source tier ${tier}`;
        return ['Record ' + row.record, pickDescription(pick), pick.originYear, status, lists.join(' / '), rating, placement].filter(Boolean).join(' · ');
      }, selectable);
      if (issues.length) {
        const skippedRows = element('details', undefined, 'comparison-card');
        skippedRows.append(element('summary', 'Review import warnings (' + issues.length + ')'));
        const warningList = element('ul');
        for (const item of issues.slice(0, 200)) {
          warningList.append(element('li', ['Record ' + item.record, item.title, item.reason].filter(Boolean).join(' · ')));
        }
        skippedRows.append(warningList);
        if (issues.length > 200) skippedRows.append(element('p', 'First 200 warnings shown. Split the file to inspect the rest.'));
        skippedRows.append(element('p', 'Record numbers count nonempty rows including the header. A row with one invalid date can still qualify on the other list.'));
        results.prepend(skippedRows);
      }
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
      editRanking(board, lens, () => model.reorderSubset(board, lens, original, game.result()));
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
  const includeCredit = input('checkbox', '', { checked: true });
  const includeContext = input('checkbox', '', { checked: false });
  function sharedEntry(pick) {
    return { ...pick, credit: includeCredit.checked ? pick.credit : '', context: includeContext.checked ? pick.context : '' };
  }
  const choicesByList = new Map();
  const panel = makeDialog('Share ballot',
    'Choose ranked lists to share. The file includes the year or all-time scope, board names, titles, ranks or tiers and selected details. Hidden details can affect matching. Check the preview for personal details.',
    'Download ballot', () => {
      const lists = ballot.lists.filter(list => choicesByList.get(list).check.checked).map(list => ({ ...list, entries: list.entries.map(sharedEntry) }));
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
      section.append(element('h3', heading), element('ul'));
      preview.append(section);
      choicesByList.set(list, { check, section });
      check.addEventListener('change', update);
    }
    const detailOptions = element('fieldset', undefined, 'ballot-choices');
    detailOptions.append(element('legend', 'Details to share'), field('Include credits', includeCredit), field('Include context', includeContext));
    function refreshPreview() {
      for (const [list, { section }] of choicesByList) {
        const entries = element('ul');
        for (const [index, pick] of list.entries.entries()) {
          entries.append(element('li', (pick.tier ?? '#' + (index + 1)) + ' · ' + pickDescription(sharedEntry(pick))));
        }
        section.querySelector('ul').replaceWith(entries);
      }
    }
    detailOptions.addEventListener('change', refreshPreview);
    panel.body.append(choices, detailOptions, feedback, preview);
    refreshPreview();
    update();
  } else {
    submit.disabled = true;
    panel.body.append(element('p', 'Rank at least one pick before sharing.'));
  }
  panel.open(name);
}

function comparisonFields() {
  const credit = input('checkbox', '');
  const context = input('checkbox', '');
  const controls = element('fieldset', undefined, 'ballot-choices');
  controls.append(element('legend', 'Match ballots with hidden details'),
    field('Ignore context', context), field('Ignore credits', credit),
    element('p', 'Ignored fields disappear from this view for everyone. Different editions or visits may look alike. Repeated matches are excluded.', 'form-help'));
  return { controls, copy: ballot => Ranking.comparisonCopy(ballot, credit.checked, context.checked) };
}

function compareBallotDialog(page) {
  const file = input('file', '', { accept: '.json,application/json' });
  const result = element('div', undefined, 'comparison');
  const summary = element('p', '', 'form-help');
  summary.setAttribute('role', 'status');
  const panel = makeDialog('Compare ballots', 'Choose a friend’s ballot to see your shared picks and each list’s favorites.');
  panel.footer.append(button('Group ranking', () => groupBallotDialog(page), 'small'));
  const original = Ranking.ballot(page, 'You');
  const matching = comparisonFields();
  panel.body.append(field('Friend’s ballot', file), matching.controls, summary, result);
  panel.footer.append(button('Done', () => dialog.close(), 'quiet'));
  let loaded;
  file.addEventListener('change', () => { loaded = null; });
  panel.body.addEventListener('change', async () => {
    result.replaceChildren();
    summary.textContent = '';
    panel.error.textContent = '';
    const source = file.files[0];
    if (!source) return;
    try {
      if (source.size > Ranking.maxBallotBytes) throw new Error('Choose a ballot up to 4 MB.');
      const data = loaded || Ranking.readBallot(await source.text());
      if (file.files[0] !== source || !dialog.contains(result)) return;
      loaded = data;
      const own = matching.copy(original);
      const friend = matching.copy(data);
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
          const stats = Ranking.agreement(overlap);
          if (stats) {
            const sentence = stats.exact + ' of ' + overlap.length + ' shared picks have the same ' + stats.unit + '.';
            card.append(element('p', sentence, 'form-help'));
            if (stats.gaps[0].gap) {
              const biggest = element('details', undefined, 'rank-gaps');
              biggest.append(element('summary', 'Largest differences'));
              const differences = element('ul');
              for (const entry of stats.gaps.filter(item => item.gap).slice(0, 5)) {
                differences.append(element('li', pickDescription(entry.pick) + ' · ' + entry.gap + ' ' +
                  stats.unit + (entry.gap === 1 ? '' : 's') + ' apart · You ' + entry.yours + ' / ' + friendName + ' ' + entry.theirs));
              }
              biggest.append(differences);
              card.append(biggest);
            }
          } else {
            card.append(element('p', 'Different ranking formats. Compare the labels side by side.', 'form-help'));
          }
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

function titleLabels(board) {
  return new Map(board.picks.map(pick => [
    pick.id, [pick.title || 'Untitled', pick.originYear].filter(Boolean).join(' · '),
  ]));
}

function cutoffDialog(board, lens, ranked, pending) {
  const labels = titleLabels(board);
  const seats = ranked.slice(7, 10);
  const outsiders = ranked.slice(10, 12);
  const seat = select(seats.map(({ id }, i) => [id, '#' + (8 + i) + ' ' + labels.get(id)]), seats[2].id);
  const challengers = outsiders.map(({ id }, i) => [id, '#' + (11 + i) + ' ' + labels.get(id)]);
  const choices = pending.map(({ id }) => [id, labels.get(id)]);
  const extras = choices.slice(0, 2).map(() => select([['', 'Choose an unranked pick'], ...choices], ''));
  const contender = select([], '');
  const preview = element('p');
  preview.setAttribute('role', 'status');
  const panel = makeDialog('Review Top 10', 'Compare the last three places with the next two picks or nominate unranked challengers.', 'Swap picks', () => {
    const target = seats.find(item => item.id === Number(seat.value));
    const rival = [...outsiders, ...pending].find(item => item.id === Number(contender.value));
    if (!contender.value || !rival) throw new Error('Choose a challenger.');
    editRanking(board, lens, () => {
      if (rival.tier === model.unranked) {
        // Exchange the two slots, including their ranked and waiting status.
        [target.id, rival.id] = [rival.id, target.id];
      } else {
        model.reorderSubset(board, lens, [target.id, rival.id], [rival.id, target.id]);
      }
    });
    dialog.close();
    changed('Top 10 updated.', '.board-title');
  });
  function refresh() {
    const previous = contender.value;
    const options = new Map(challengers.map(([id, label]) => [String(id), label]));
    for (const extra of extras) {
      if (extra.value) options.set(extra.value, 'Unranked · ' + labels.get(Number(extra.value)));
    }
    contender.replaceChildren();
    for (const [id, label] of options) contender.add(new Option(label, id));
    if (options.has(previous)) contender.value = previous;
    const destination = outsiders.findIndex(item => item.id === Number(contender.value));
    preview.textContent = contender.value
      ? labels.get(Number(contender.value)) + ' takes #' + (8 + seat.selectedIndex) + '. ' +
        labels.get(Number(seat.value)) + ' moves to ' + (destination < 0 ? 'Unranked' : '#' + (11 + destination)) + '.'
      : 'Nominate a challenger to preview the swap.';
  }
  panel.body.append(field('Defending pick', seat));
  extras.forEach((control, i) => panel.body.append(field('Nominee ' + (i + 1), control)));
  panel.body.append(field('Challenger', contender), preview);
  panel.body.addEventListener('change', refresh);
  refresh();
  panel.open(seat);
}

function countdownDialog(board, ranked, heading) {
  const labels = titleLabels(board);
  const length = input('number', String(Math.min(10, ranked.length)));
  length.min = '1';
  length.max = String(ranked.length);
  length.required = true;
  const setup = makeDialog('Countdown', heading + ' · Only titles and release years will appear. Start before handing over the screen.');
  setup.body.append(field('How many to reveal?', length));
  setup.footer.append(button('Start countdown', () => start(false), 'primary'));
  if (ranked.length >= 3) setup.footer.append(button('Guess the podium', () => start(true)));
  setup.open(length);

  function start(guess) {
    length.min = guess ? '3' : '1';
    if (!length.reportValidity()) return;
    const order = ranked.slice(0, length.valueAsNumber).map(item => item.id);
    const predictions = [];
    dialog.classList.add('presenting');
    dialog.addEventListener('close', () => {
      dialog.classList.remove('presenting');
      if (!dialog.open) dialog.replaceChildren();
    }, { once: true });
    if (!guess) return reveal(order, predictions);
    const options = order.slice();
    for (let i = options.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [options[i], options[j]] = [options[j], options[i]];
    }
    const controls = [1, 2, 3].map(() => select([['', 'Choose a pick'], ...options.map(id => [id, labels.get(id)])], ''));
    const ballot = makeDialog('Guess the podium', 'Predict the top three in order.', 'Lock in guesses', () => {
      const values = controls.map(control => control.value);
      if (values.includes('') || new Set(values).size !== 3) throw new Error('Choose three different picks.');
      predictions.push(...values.map(Number));
      reveal(order, predictions);
    });
    controls.forEach((control, i) => ballot.body.append(field('Your #' + (i + 1), control)));
    ballot.open(controls[0]);
  }

  function reveal(order, predictions) {
    const panel = makeDialog('Countdown', 'Tap Reveal or press the right arrow.');
    const result = element('div', undefined, 'reveal-result');
    result.setAttribute('role', 'status');
    result.setAttribute('aria-atomic', 'true');
    let remaining = order.length;
    const next = button('Reveal #' + remaining, advance, 'primary');
    function advance() {
      if (!remaining) return;
      const id = order[--remaining];
      result.replaceChildren(element('p', '#' + (remaining + 1)), element('h2', labels.get(id)));
      if (remaining < 3 && predictions.length) {
        const predicted = predictions.indexOf(id);
        result.append(element('p', predicted === remaining ? 'Exact match!' :
          predicted < 0 ? 'Outside your guesses' : 'On your podium at #' + (predicted + 1)));
      }
      if (remaining) next.textContent = 'Reveal #' + remaining;
      else {
        const done = button('Finish', () => dialog.close(), 'primary');
        next.replaceWith(done);
        done.focus();
      }
    }
    panel.body.append(result);
    panel.footer.append(next);
    panel.body.parentElement.addEventListener('keydown', event => {
      if (event.key === 'ArrowRight' && !event.repeat) advance();
    });
    panel.open(next);
  }
}

function movieNightDialog(movies) {
  const panel = makeDialog('Double feature', 'Choose a first movie. Edit a movie card to add its runtime or genres.');
  const opener = select(movies.map(movie => [movie.id, pickDescription(movie)]), movies[0].id);
  const budget = input('number', '240', { min: 1, required: true });
  const pause = input('number', '15', { min: 0, required: true });
  const results = element('div');
  results.setAttribute('role', 'status');
  function update() {
    results.replaceChildren();
    if (!budget.validity.valid || !pause.validity.valid) {
      results.append(element('p', 'Enter a positive time budget and a break of zero or more minutes.'));
      return;
    }
    const first = movies[opener.selectedIndex];
    if (!first.runtimeMinutes) {
      results.append(element('p', 'The opening movie needs a runtime.'));
      return;
    }
    const available = budget.valueAsNumber - first.runtimeMinutes - pause.valueAsNumber;
    const genres = new Set(first.genres?.map(model.key));
    const suggestions = new Map();
    const unknown = [];
    for (const movie of movies) {
      if (movie === first) continue;
      if (!movie.runtimeMinutes) {
        unknown.push(movie.title);
        continue;
      }
      if (movie.runtimeMinutes > available) continue;
      const shared = movie.genres?.find(tag => genres.has(model.key(tag)));
      const group = !genres.size || !movie.genres?.length ? 'Genre unknown' :
        shared ? 'Shared genre' : 'Change of pace';
      if (!suggestions.has(group)) {
        const label = shared ? group + ' · ' + shared : group;
        suggestions.set(group, element('p', label + ' — ' + pickDescription(movie) + ' (' + movie.runtimeMinutes + ' min)'));
      }
    }
    results.append(element('h3', Math.max(0, available) + ' minutes left after the break'));
    if (!suggestions.size) results.append(element('p', 'No known runtime fits.'));
    results.append(...suggestions.values());
    if (unknown.length) results.append(element('p', 'Unknown runtime — ' + unknown.join(', ')));
  }
  panel.body.append(field('Opening movie', opener), field('Total minutes', budget), field('Break minutes', pause), results);
  panel.body.addEventListener('input', update);
  update();
  panel.open(opener);
}

function splitDialog(board, ranked) {
  const panel = makeDialog('Plan a split', 'Compare two ranked sets on the same festival night. Times before noon count as the next morning. This plan lasts until you close it.');
  const labels = titleLabels(board);
  const options = ranked.map(({ id }, i) => [id, '#' + (i + 1) + ' ' + labels.get(id)]);
  const sets = [0, 1].map(i => {
    const pick = select(options, ranked[i].id);
    const start = input('time', '');
    const end = input('time', '');
    const row = element('div', undefined, 'form-grid');
    row.append(field('Start ' + (i + 1), start), field('End ' + (i + 1), end));
    panel.body.append(field(i ? 'Second set' : 'First set', pick), row);
    return { pick, start, end };
  });
  const exit = input('time', '');
  const walk = input('number', '10', { min: 0, required: true });
  const result = element('p');
  result.setAttribute('role', 'status');
  function minutes(control) {
    const value = control.valueAsNumber / 60000;
    return value < 720 ? value + 1440 : value;
  }
  function preview() {
    const [first, second] = sets;
    if (first.pick.value === second.pick.value) return 'Choose two different sets.';
    const start = minutes(first.start);
    const end = minutes(first.end);
    const next = minutes(second.start);
    const finish = minutes(second.end);
    const leave = minutes(exit);
    if (![start, end, next, finish, leave].every(Number.isFinite)) return 'Time unknown. Enter both sets and your departure time.';
    if (!walk.validity.valid) return 'Enter walking minutes of zero or more.';
    if (start >= end || next >= finish) return 'Check start and end times for this festival night.';
    if (leave <= start || leave > end) return 'Choose a departure during the first set or at its end.';
    const arrival = leave + walk.valueAsNumber;
    if (arrival >= finish) return 'Impossible transfer. You would miss the entire second set.';
    return (leave - start) + ' min at the first set · ' + (finish - Math.max(next, arrival)) +
      ' min at the second · ' + Math.max(0, arrival - next) + ' min missed at the start of the second set.';
  }
  panel.body.append(field('Leave first set at', exit), field('Walking minutes', walk), result);
  panel.body.addEventListener('input', () => { result.textContent = preview(); });
  result.textContent = preview();
  panel.open(sets[0].pick);
}

function scoreOrderDialog(board, lens, scored, picks, heading) {
  const tiers = board.format === 'tiers';
  const waiting = scored.filter(row => row.tier === model.unranked);
  const ranked = scored.filter(row => row.tier !== model.unranked);
  const modes = [];
  if (waiting.length) modes.push(['waiting', tiers ? 'Tier unranked picks' : 'Append unranked picks']);
  if (ranked.length >= (tiers ? 1 : 2)) modes.push(['ranked', tiers ? 'Review current tiers' : 'Reorder ranked picks']);
  const mode = select(modes, modes[0][0]);
  const initial = JSON.stringify(board.lists[lens]);
  const limits = model.tiers.slice(0, -1).map(() => input('number', '', { min: 0, max: 10, step: 'any' }));
  const summary = element('p', '', 'form-help');
  summary.setAttribute('role', 'status');
  const results = element('div', undefined, 'media-review score-preview');
  const selected = new Set();
  let proposed;
  const panel = makeDialog('By score · ' + heading,
    'Only visible picks with a personal score out of 10. Ties keep their order. ' +
    (tiers ? 'Enter minimums for each tier. Lower scores go to D. Existing order within a tier is retained.'
      : 'Uncheck a pick to leave it in place. Positions refer to the full list.'),
    'Apply preview', () => {
      if (!proposed || JSON.stringify(board.lists[lens]) !== initial) throw new Error('Review the current list again.');
      editRanking(board, lens, () => { board.lists[lens] = proposed; });
      selection.unrankedOnly = false;
      dialog.close();
      changed('Applied score preview to ' + heading + '. Use Undo ranking to restore the previous order.', '.board-title');
    });
  const apply = panel.footer.querySelector('[type=submit]');
  const old = model.orderedList(board, lens);
  const position = (row, index) => row.tier === model.unranked ? 'Unranked' : tiers ? row.tier : '#' + (index + 1);
  const before = new Map(old.map((row, i) => [row.id, position(row, i)]));
  const controls = new Map();
  function refresh() {
    proposed = null;
    apply.disabled = true;
    panel.error.textContent = '';
    try {
      proposed = Ranking.scoreOrder(board, lens, selected, limits.map(control => control.valueAsNumber));
    } catch (error) {
      summary.textContent = error.message;
      for (const { change } of controls.values()) change.textContent = '';
      return;
    }
    const ordered = model.orderedList({ ...board, lists: { [lens]: proposed } }, lens);
    let changes = 0;
    ordered.forEach((row, i) => {
      const item = controls.get(row.id);
      if (!item) return;
      const current = before.get(row.id);
      const next = position(row, i);
      item.change.textContent = current === next ? current + ' · keep' : current + ' → ' + next;
      if (current !== next) changes++;
    });
    summary.textContent = selected.size + ' selected · ' + changes + ' changes. Other scores and lists stay unchanged.';
    apply.disabled = !changes;
  }
  function load() {
    selected.clear();
    controls.clear();
    results.replaceChildren();
    const rows = mode.value === 'waiting' ? waiting : ranked;
    const visible = new Set(rows.map(row => row.id));
    const byScore = old.filter(row => visible.has(row.id)).sort((a, b) => picks.get(b.id).rating - picks.get(a.id).rating);
    for (const { id } of byScore) {
      const pick = picks.get(id);
      const box = input('checkbox', '', { checked: true });
      selected.add(id);
      const label = element('label');
      const change = element('small');
      box.addEventListener('change', () => {
        if (box.checked) selected.add(id);
        else selected.delete(id);
        refresh();
      });
      label.append(box, element('span', pick.rating + ' · ' + pickDescription(pick)), change);
      results.append(label);
      controls.set(id, { box, change });
    }
    refresh();
  }
  mode.addEventListener('change', load);
  panel.body.append(field('Review group', mode));
  if (tiers) {
    const grid = element('div', undefined, 'form-grid');
    limits.forEach((control, i) => {
      control.addEventListener('input', refresh);
      grid.append(field(model.tiers[i] + ' minimum', control));
    });
    panel.body.append(grid);
  }
  const actions = element('div', undefined, 'actions');
  for (const [label, checked] of [['Select all', true], ['Clear selection', false]]) {
    actions.append(button(label, () => {
      selected.clear();
      for (const [id, { box }] of controls) {
        box.checked = checked;
        if (checked) selected.add(id);
      }
      refresh();
    }, 'small'));
  }
  panel.body.append(actions, summary, results);
  load();
  panel.open(mode);
}

function rankSeveralDialog(board, lens, pending, picks, heading) {
  const checklist = element('div');
  const selected = reviewChecklist(checklist, pending, item => pickDescription(picks.get(item.id)));
  const panel = makeDialog('Rank several', heading + ' · Selected picks go to the end of the ranking in the order shown.',
    'Rank selected', () => {
      const rows = selected();
      if (!rows.length) throw new Error('Select at least one unranked pick.');
      const ids = new Set(rows.map(row => row.id));
      editRanking(board, lens, () => {
        const remaining = board.lists[lens].filter(row => !ids.has(row.id));
        board.lists[lens] = remaining.concat(rows.map(row => ({ ...row, tier: 'A' })));
      });
      selection.unrankedOnly = false;
      dialog.close();
      changed('Ranked ' + rows.length + ' in ' + heading + '.', '.board-title');
    });
  panel.body.append(checklist);
  panel.open();
}

function yearComparisonDialog(page, board, alternatives) {
  const panel = makeDialog('Compare years', board.name + ' · Full ranked lists, including tiers. Filters and unranked picks are excluded. Matches use title, credit, context, trip start and release or event year.');
  const years = select(alternatives.map(item => [item.year, item.year]), alternatives[0].year);
  const lenses = model.lenses(board, page.year);
  const lens = select(lenses.map(value => [value, model.lensLabel(board, value)]),
    lenses.includes(selection.view) ? selection.view : lenses[0]);
  const summary = element('p');
  summary.setAttribute('role', 'status');
  const details = element('div');
  function update() {
    const other = alternatives[years.selectedIndex];
    showRankingChanges(board, other.board, lens.value, other.year, page.year, summary, details);
  }
  panel.body.append(field('Compare ' + page.year + ' with', years), field('List', lens), summary, details);
  years.addEventListener('change', update);
  lens.addEventListener('change', update);
  update();
  panel.open(years);
}

function yearbookImage(preview, section) {
  const canvas = element('canvas');
  canvas.width = 1080;
  canvas.height = 1350;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', 'Image of the selected favorites shown in the text preview');
  canvas.className = 'yearbook-image';
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Image rendering is unavailable in this browser.');
  const rows = [...section.querySelectorAll('.yearbook-row')];
  const paper = '#fffaf0';
  const ink = '#211d35';
  const accent = '#c4b0ff';
  ctx.fillStyle = ink;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = accent;
  ctx.fillRect(58, 62, 96, 10);
  ctx.font = 'bold 78px Georgia, serif';
  ctx.fillStyle = paper;
  ctx.fillText(preview.querySelector('h2').textContent, 58, 167);
  function linesFor(text, width, maximum, minimum) {
    for (let size = maximum; size >= minimum; size -= 2) {
      ctx.font = '600 ' + size + 'px system-ui, sans-serif';
      if (ctx.measureText(text).width <= width) return { lines: [text], size };
      const words = text.split(/\s+/);
      let line = '';
      for (let i = 0; i < words.length - 1; i++) {
        line = line ? line + ' ' + words[i] : words[i];
        if (ctx.measureText(line).width > width) break;
        const rest = words.slice(i + 1).join(' ');
        if (ctx.measureText(rest).width <= width) return { lines: [line, rest], size };
      }
    }
    throw new Error('A title or heading is too long for this image. Try hiding credits or printing the list.');
  }
  ctx.fillStyle = accent;
  const heading = linesFor(section.querySelector('h3').textContent, 956, 42, 26);
  heading.lines.forEach((line, index) => ctx.fillText(line, 60, 231 + index * 46));
  const spacing = Math.min(170, Math.floor(1000 / rows.length));
  for (const [index, row] of rows.entries()) {
    const y = 307 + index * spacing;
    ctx.fillStyle = '#504960';
    ctx.fillRect(60, y, 960, 2);
    ctx.fillStyle = accent;
    ctx.font = 'bold 40px Georgia, serif';
    ctx.fillText(row.querySelector('strong').textContent, 60, y + spacing / 2 + 13);
    ctx.fillStyle = paper;
    const { lines, size: height } = linesFor(row.querySelector('span').textContent, 850, rows.length > 5 ? 38 : 48, 24);
    const center = y + spacing / 2 + height * .32;
    lines.forEach((line, i) => ctx.fillText(line, 164, center + (i - (lines.length - 1) / 2) * (height + 4)));
  }
  return canvas;
}

function yearbookDialog(page) {
  const lists = Ranking.ballot(page, '').lists;
  const options = element('fieldset', undefined, 'ballot-choices');
  options.append(element('legend', 'Lists to print'));
  const includeCredits = input('checkbox', '', { checked: false });
  const limit = select([['10', 'Top 10'], ['5', 'Top 5'], ['all', 'All ranked picks']], '10');
  const preview = element('article', undefined, 'yearbook');
  const feedback = element('p', '', 'form-help');
  feedback.setAttribute('role', 'status');
  const panel = makeDialog('Print yearbook',
    'Review the titles before printing. Only selected lists and optional credits appear. Turn off browser headers and footers to hide the file path.');
  dialog.addEventListener('close', () => document.querySelector('.print-yearbook')?.remove(), { once: true });
  const choices = lists.map(list => {
    const board = page.boards.find(item => item.name === list.board);
    const label = list.board + ' · ' + model.listHeading(board, list.lens, page.year);
    const check = input('checkbox', '', { checked: false });
    options.append(field(label, check));
    return { list, label, check };
  });
  if (lists.length) panel.body.append(options);
  if (page.favoriteDays?.picks.length) {
    const days = page.favoriteDays;
    const approvals = new Set();
    const approvalGroup = element('fieldset', undefined, 'ballot-choices');
    approvalGroup.append(element('legend', 'Favorite Days · approve titles for this print or image only'));
    panel.body.append(approvalGroup);
    for (const { id } of model.orderedList(days, 'experienced')) {
      const pick = days.picks.find(item => item.id === id);
      const check = input('checkbox', '', { checked: false });
      check.addEventListener('change', () => check.checked ? approvals.add(id) : approvals.delete(id));
      approvalGroup.append(field(pick.title, check));
    }
    const list = { get entries() { return dayChapter(model, days, approvals).map(title => ({ title })); } };
    choices.push({ list, label: 'Favorite Days', check: { get checked() { return approvals.size > 0; } } });
  }
  const print = button('Print or save PDF', () => {
    document.querySelector('.print-yearbook')?.remove();
    const copy = preview.cloneNode(true);
    copy.classList.add('print-yearbook');
    document.body.append(copy);
    const cleanup = () => copy.remove();
    window.addEventListener('afterprint', cleanup, { once: true });
    try {
      window.print();
    } catch (error) {
      cleanup();
      panel.error.textContent = error.message;
    }
  }, 'primary');
  const imagePreview = element('div');
  const image = button('Preview image', () => showImage(0), 'small');
  function showImage(index) {
    const sections = preview.querySelectorAll('section');
    const section = sections[index];
    const number = sections.length > 1 ? '-' + (index + 1) : '';
    imagePreview.replaceChildren();
    panel.error.textContent = '';
    if (sections.length > 1) {
      const previous = button('Previous image', () => showImage(index - 1), 'small');
      const next = button('Next image', () => showImage(index + 1), 'small');
      previous.disabled = index === 0;
      next.disabled = index === sections.length - 1;
      const caption = element('p', (index + 1) + ' of ' + sections.length + ' · ' + section.querySelector('h3').textContent);
      caption.setAttribute('role', 'status');
      imagePreview.append(caption, previous, next);
    }
    try {
      const canvas = yearbookImage(preview, section);
      const save = button('Download PNG', () => {
        canvas.toBlob(blob => {
          if (!dialog.contains(canvas)) return;
          if (blob) download('favorites-' + (page.year ?? 'all-time') + number + '.png', blob, 'image/png');
          else panel.error.textContent = 'Image unavailable. Try printing this list.';
        }, 'image/png');
      }, 'primary');
      imagePreview.append(canvas, save);
      save.focus();
    } catch (error) {
      panel.error.textContent = error.message;
      (imagePreview.querySelector('button:enabled') || image).focus();
    }
  }
  function refresh() {
    const chosen = choices.filter(item => item.check.checked);
    panel.error.textContent = '';
    imagePreview.replaceChildren();
    print.disabled = !chosen.length;
    preview.hidden = !chosen.length;
    preview.replaceChildren(element('h2', (page.year ?? 'All-time') + ' Favorites'));
    let count = 0;
    for (const { list, label } of chosen) {
      const section = element('section');
      section.append(element('h3', label));
      const entries = limit.value === 'all' ? list.entries : list.entries.slice(0, Number(limit.value));
      for (const [index, pick] of entries.entries()) {
        const row = element('div', undefined, 'yearbook-row');
        row.append(element('strong', pick.tier ?? String(index + 1)),
          element('span', [pick.title, includeCredits.checked && pick.credit].filter(Boolean).join(' · ')));
        section.append(row);
      }
      count += entries.length;
      preview.append(section);
    }
    image.disabled = !chosen.length || (limit.value === 'all' && chosen.some(item => item.list.entries.length > 10));
    feedback.textContent = chosen.length ? chosen.length + ' selected · ' + count + ' entries' : 'Select a list to preview.';
  }
  if (choices.length) {
    panel.body.append(field('Show per list', limit), field('Print credits', includeCredits), feedback, preview, element('p', 'Preview one PNG per selected list. Choose Top 10 or Top 5 if any list exceeds ten picks.', 'form-help'), image, imagePreview);
    panel.body.addEventListener('change', refresh);
    panel.footer.append(print);
    refresh();
  } else panel.body.append(element('p', 'Rank a pick to start your yearbook.'));
  panel.footer.append(button('Done', () => dialog.close(), 'quiet'));
  panel.open();
}

function inboxDialog(page, inbox) {
  const panel = makeDialog('Unranked inbox',
    (page.year ?? 'All-time') + ' · A pick on two lists counts once on each. Open a list to review its unranked picks.');
  const choices = element('div', undefined, 'media-review');
  for (const { board, lens, count } of inbox) {
    const heading = board.name + ' · ' + model.listHeading(board, lens, page.year);
    const open = button(heading + ' (' + count + ')', () => {
      dialog.close();
      selection = { year: page, board, view: lens, unrankedOnly: true };
      render('#unranked-only', true);
    }, 'small');
    choices.append(open);
  }
  panel.body.append(choices);
  panel.footer.append(button('Done', () => dialog.close(), 'quiet'));
  panel.open(choices.firstElementChild);
}

function groupBallotDialog(page) {
  const files = input('file', '', { accept: '.json,application/json', multiple: true });
  const include = input('checkbox', '', { checked: Boolean(page) });
  include.disabled = !page;
  const partial = input('checkbox', '');
  const output = element('div', undefined, 'comparison');
  const feedback = element('p', '', 'form-help');
  feedback.setAttribute('role', 'status');
  const panel = makeDialog('Group ranking', 'Choose up to ten ballot files from one year or All-time. Each person gets one vote. By default everyone must rank a pick. Missing votes (—) never affect the mean.');
  const matching = comparisonFields();
  panel.body.append(field('Ballot files', files), field('Include my current rankings', include), matching.controls,
    field('Include picks with at least two votes on shared lists', partial), feedback, output);
  panel.footer.append(button('Done', () => dialog.close(), 'quiet'));
  let version = 0;
  async function refresh() {
    const request = ++version;
    const chosen = Array.from(files.files);
    output.replaceChildren();
    panel.error.textContent = '';
    feedback.textContent = '';
    if (!chosen.length) return;
    try {
      if (chosen.length > 10 || chosen.reduce((sum, source) => sum + source.size, 0) > Ranking.maxBallotBytes * 3) {
        throw new Error('Select up to 10 ballots totaling at most 12 MB.');
      }
      const ballots = include.checked ? [Ranking.ballot(page, 'You')] : [];
      const seen = new Set(ballots.map(ballot => JSON.stringify(ballot.lists)));
      let repeated = false;
      for (const source of chosen) {
        if (source.size > Ranking.maxBallotBytes) throw new Error('Each file must be at most 4 MB.');
        const data = await source.text();
        if (request !== version || !dialog.contains(output)) return;
        const ballot = Ranking.readBallot(data);
        const signature = JSON.stringify(ballot.lists);
        if (seen.has(signature)) repeated = true;
        seen.add(signature);
        ballots.push(ballot);
      }
      const results = Ranking.groupResults(ballots.map(matching.copy), partial.checked);
      const names = ballots.map((item, i) => (i + 1) + '. ' + (item.name.trim() || 'Guest'));
      feedback.textContent = (ballots[0].year ?? 'All-time') + ' · ' + ballots.length + ' voters · ' + results.length +
        ' common lists. Votes appear in this order: ' + names.join(' · ');
      if (repeated) feedback.textContent += ' Identical lists counted separately. Check for duplicate voters.';
      if (!results.length) output.append(element('p', 'Choose ballots with a shared board and list.'));
      for (const { first, ranked, standings, uncertain, incompatible } of results) {
        const card = element('details', undefined, 'comparison-card');
        const board = page?.boards.find(item => model.key(item.name) === model.key(first.board));
        const lens = ballots[0].year === null ? 'All-time' : board ? model.lensLabel(board, first.lens) : first.lens;
        card.append(element('summary', first.board + ' · ' + lens));
        card.open = true;
        output.append(card);
        if (incompatible) {
          card.append(element('p', 'Mixed tiers and positions. Choose lists with matching formats.'));
          continue;
        }
        card.append(element('p', ranked ? 'Lower mean position wins. Equal means tie.' :
          'Lower mean tier distance wins. S = 0, A = 1, B = 2, C = 3, D = 4. Equal means tie.'));
        if (uncertain) card.append(element('p', 'Repeated matches excluded: ' + uncertain));
        if (!standings.length) card.append(element('p', partial.checked ? 'No unique picks with two votes.' : 'No unique picks shared by everyone.'));
        const rows = element('ul');
        for (const item of standings) {
          rows.append(element('li', '#' + item.rank + ' · ' + pickDescription(item.pick) +
            ' · Mean ' + (item.sum / item.count).toFixed(2) + ' · Votes ' + item.count + ' of ' +
            ballots.length + ': ' + item.votes.map(vote => vote ?? '—').join(' / ')));
        }
        card.append(rows);
      }
    } catch (error) {
      if (request === version) {
        output.replaceChildren();
        feedback.textContent = '';
        panel.error.textContent = error.message;
      }
    }
  }
  panel.body.addEventListener('change', refresh);
  panel.open(files);
}

function neighborDialog(board, lens, ranked, heading, filtered) {
  const ids = ranked.map(item => item.id);
  const picks = new Map(board.picks.map(pick => [pick.id, pick]));
  const start = input('number', '1', { min: 1, max: ids.length - 1, required: true });
  const panel = makeDialog('Review neighbors', heading + ' · Choose which pick comes first, then compare the next pair.' +
    (filtered ? ' Positions refer to matching picks. Hidden picks keep their slots.' : ''));
  const progress = element('p', '', 'form-help');
  progress.setAttribute('role', 'status');
  const stage = element('div', undefined, 'faceoff');
  const preview = element('details', undefined, 'comparison-card');
  preview.append(element('summary', 'Preview changes'));
  let game = Ranking.neighborReview(ids);
  const undo = button('Undo choice', () => { game.undo(); draw(); }, 'quiet');
  const skip = button('Skip pair', () => { game.decide(false); draw(); }, 'small');
  const apply = button('Apply changes', () => {
    editRanking(board, lens, () => model.reorderSubset(board, lens, ids, game.result()));
    dialog.close();
    changed('Neighbor review applied.', '.board-title');
  }, 'primary');
  function draw() {
    stage.replaceChildren();
    const pair = game.pair;
    progress.textContent = pair ? 'Positions ' + (game.position + 1) + ' and ' + (game.position + 2) + ' of ' + ids.length :
      'End of list. Review your changes before applying.';
    if (pair) {
      pair.forEach((id, index) => {
        stage.append(button(pickDescription(picks.get(id)), () => {
          game.decide(index === 1);
          draw();
        }, 'faceoff-choice'));
      });
    }
    undo.disabled = !game.canUndo;
    skip.disabled = !pair;
    start.disabled = game.canUndo;
    const updates = element('ul');
    game.result().forEach((id, index) => {
      if (id !== ids[index]) updates.append(element('li', '#' + (index + 1) + ' · ' + pickDescription(picks.get(id))));
    });
    preview.querySelector('ul')?.remove();
    preview.append(updates);
    preview.hidden = apply.disabled = !updates.childElementCount;
    (stage.firstElementChild ?? (apply.disabled ? undo : apply)).focus();
  }
  start.addEventListener('change', () => {
    if (!start.reportValidity()) return;
    game = Ranking.neighborReview(ids, start.valueAsNumber - 1);
    draw();
  });
  panel.body.append(field('Starting position', start), progress, stage, preview);
  panel.footer.append(apply, undo, skip, button('Cancel', () => dialog.close(), 'quiet'));
  draw();
  panel.open(start);
}

function showRankingChanges(board, previous, lens, from, to, summary, details) {
  const result = Ranking.compareYears(board, previous, lens);
  summary.textContent = from + ' → ' + to + ' · ' + result.shared.length + ' shared · ' +
    result.uncertain.length + ' uncertain matches excluded';
  details.replaceChildren();
  function group(label, rows, describe, open = false) {
    if (!rows.length) return;
    const section = element('details', undefined, 'comparison-card');
    section.open = open;
    const list = element('ul');
    for (const row of rows) list.append(element('li', describe(row)));
    section.append(element('summary', label + ' (' + rows.length + ')'), list);
    details.append(section);
  }
  const describe = row => row.rank + ' · ' + pickDescription(row.pick);
  const describeChange = row => {
    const change = row.movement === null ? '' : row.movement === 0 ? ' · unchanged' :
      ' · ' + (row.movement > 0 ? 'up ' : 'down ') + Math.abs(row.movement);
    return row.previous + ' → ' + row.current + change + ' · ' + pickDescription(row.pick);
  };
  const moved = result.shared.filter(row => row.movement);
  if (result.shared.length && board.format === previous.format) {
    const up = moved.filter(row => row.movement > 0).length;
    summary.textContent += ' · ' + up + ' up · ' + (moved.length - up) + ' down · ' +
      (result.shared.length - moved.length) + ' unchanged';
  }
  group('Shared picks', result.shared, describeChange, true);
  if (moved.length) {
    const section = details.lastElementChild;
    const biggest = input('checkbox', '');
    const list = section.querySelector('ul');
    const sorted = moved.sort((a, b) => Math.abs(b.movement) - Math.abs(a.movement));
    biggest.addEventListener('change', () => {
      const rows = biggest.checked ? sorted : result.shared;
      list.replaceChildren(...rows.map(row => element('li', describeChange(row))));
    });
    list.before(field('Show changes only, largest moves first', biggest));
  }
  group('Only ranked in ' + to, result.currentOnly, describe);
  group('Only ranked in ' + from, result.previousOnly, describe);
  group('Repeated titles or conflicting details', result.uncertain, pickDescription);
  if (!details.childElementCount) details.append(element('p', 'Neither list has ranked picks.'));
}

function backupComparisonDialog(page, board) {
  const scope = page.year ?? 'All-time';
  const panel = makeDialog('Compare backup', scope + ' · ' + board.name +
    ' · Choose a backup to review its full ranked lists against this page. The file stays local. Filters and unranked picks are excluded.');
  const source = input('file', '', { accept: '.json,application/json' });
  const lenses = model.lenses(board, page.year);
  const lens = select(lenses.map(value => [value, model.lensLabel(board, value)]),
    lenses.includes(selection.view) ? selection.view : lenses[0]);
  const summary = element('p');
  summary.setAttribute('role', 'status');
  const details = element('div');
  let previous;
  let request = 0;
  function show() {
    if (!previous) return;
    showRankingChanges(board, previous, lens.value, 'backup', 'current archive', summary, details);
    if (board.format !== previous.format) summary.textContent += ' Format changed. Compare tiers and positions separately.';
  }
  source.addEventListener('change', async () => {
    const version = ++request;
    previous = null;
    details.replaceChildren();
    summary.textContent = '';
    panel.error.textContent = '';
    const file = source.files[0];
    if (!file) return;
    try {
      const text = await file.text();
      if (version !== request || !dialog.contains(details)) return;
      const data = model.readArchive(text);
      const other = page.year === null ? data.allTime : data.years.find(item => item.year === page.year);
      if (!other) throw new Error('The backup has no page for ' + scope + '.');
      previous = other.boards.find(item => model.key(item.name) === model.key(board.name) && item.kind === board.kind);
      if (!previous) throw new Error('No matching board with the same name and list type in this backup.');
      show();
    } catch (error) {
      panel.error.textContent = error instanceof SyntaxError ? 'Choose a valid archive JSON file.' : error.message;
    }
  });
  lens.addEventListener('change', show);
  panel.body.append(field('Backup to compare', source), field('List', lens), summary, details);
  panel.footer.append(button('Done', () => dialog.close(), 'quiet'));
  panel.open(source);
}
