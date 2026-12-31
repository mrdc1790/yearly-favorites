'use strict';

const sheetMedia = typeof module === 'object' ? require('./media-import.js') : MediaImport;
const sheetModel = typeof module === 'object' ? require('./model.js') : BoardModel;

const SheetImport = (() => {
  const normalize = value => value.trim().toLowerCase().replace(/\s+/g, ' ');
  const releaseHeaders = ['release year', 'release date', 'album release date', 'publication year',
    'year published', 'original publication year', 'first year', 'event year', 'set year'];
  const experienceHeaders = ['experience year', 'experienced year', 'year experienced', 'year read', 'date read',
    'year watched', 'watched date', 'last watched (trakt)', 'listened date', 'last played', 'set date', 'trip date', 'date'];

  function yearFrom(value) {
    const partial = /^(\d{4})(?:[-/](\d{1,2}))?$/.exec(value);
    if (partial) {
      const month = Number(partial[2] ?? 1);
      const year = Number(partial[1]);
      return sheetModel.validYear(year) && month >= 1 && month <= 12 ? year : null;
    }
    const date = sheetMedia.sourceDate(value.replace(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/, '$3-$1-$2'));
    const year = Number(date?.slice(0, 4));
    return sheetModel.validYear(year) ? year : null;
  }

  function historicalRows(headers, records, pageYear) {
    const required = ['title', 'credit', 'source_id', 'page_or_region', 'source_row', 'category', 'rank_as_written',
      'tie_or_tier', 'score_as_written', 'rubric_reference', 'date_as_written', 'date_precision',
      'verified_date_or_range', 'candidate_id'];
    if (pageYear !== null) throw new Error('Open All-time favorites to review a dated ranking. A snapshot date cannot establish an experience year.');
    if (new Set(headers).size !== headers.length || required.some(name => !headers.includes(name))) {
      throw new Error('Use the complete candidate CSV from review_snapshot.py.');
    }
    const positions = new Set();
    const ids = new Set();
    const titles = new Set();
    let snapshot;
    const rows = records.map((cells, index) => {
      const evidence = Object.fromEntries(headers.map((name, i) => [name, cells[i]?.trim()]));
      const { title, credit, category, source_id, page_or_region, source_row, candidate_id, verified_date_or_range } = evidence;
      const scope = JSON.stringify([source_id, category, verified_date_or_range]);
      if (cells.length !== headers.length || !title || !category || !source_id || !page_or_region || !source_row ||
          !candidate_id || normalize(evidence.date_precision) !== 'day' || !verified_date_or_range ||
          sheetMedia.sourceDate(verified_date_or_range) !== verified_date_or_range || (snapshot && scope !== snapshot)) {
        throw new Error('Check the snapshot date, category and source identifiers at record ' + (index + 2) + '.');
      }
      snapshot = scope;
      const location = JSON.stringify([page_or_region, source_row]);
      const identity = JSON.stringify([normalize(title), normalize(credit)]);
      if (positions.has(location) || ids.has(candidate_id) || titles.has(identity)) {
        throw new Error('Resolve the repeated source row, candidate ID or title and credit at record ' + (index + 2) + '.');
      }
      positions.add(location);
      ids.add(candidate_id);
      titles.add(identity);
      return { evidence, pick: { title, credit, note: '', context: '', genres: [], experiencedYear: null, originYear: null },
        placements: { experienced: sheetModel.unranked } };
    });
    if (!rows.length) throw new Error('This snapshot has no candidates.');
    return { rows, skipped: 0, repeated: 0, invalidDates: 0, snapshot: rows[0].evidence };
  }

  function candidates(text, pageYear, kind, assumeYear) {
    const leadingLines = text.trimStart().split(/\r?\n/, 12);
    const rows = sheetMedia.csvRows(text, leadingLines.some(line => line.includes('\t')) ? '\t' : ',');
    const titleHeaders = ['album name', 'album', 'title', 'tv show', 'show', 'movie', 'book', 'game',
      'artist(s)', 'artist name', 'artist', 'destination', 'trip', 'name'];
    const headerIndex = rows.slice(0, 12).findIndex(row => {
      const names = row.map(normalize);
      return names.some(name => titleHeaders.includes(name));
    });
    if (headerIndex < 0) throw new Error('Include a header row with Title, Album Name, Artist(s), or another supported title column.');
    const headers = rows[headerIndex].map(normalize);
    if (headers.includes('candidate_id') || headers.includes('verified_date_or_range')) {
      return historicalRows(headers, rows.slice(headerIndex + 1), pageYear);
    }
    const get = (row, aliases) => {
      for (const name of aliases) {
        const value = row[headers.indexOf(name)]?.trim();
        if (value) return value;
      }
      return '';
    };
    const playlist = headers.includes('album name') && headers.some(name => ['track uri', 'track name'].includes(name));
    const result = { rows: [], skipped: 0, repeated: 0, invalidDates: 0 };
    const seen = new Map();
    const issues = [];
    for (const [index, row] of rows.slice(headerIndex + 1).entries()) {
      const record = headerIndex + index + 2;
      const title = get(row, playlist ? ['album name'] : titleHeaders);
      const setDate = get(row, ['set date', 'date']);
      const event = get(row, ['event', 'venue', 'location', 'platform']);
      const experience = get(row, experienceHeaders);
      const release = get(row, playlist ? ['album release date', 'release year'] : releaseHeaders);
      const experiencedYear = yearFrom(experience) ?? (!experience && assumeYear ? pageYear : null);
      const originDate = kind === 'experience' ? '' : release || (kind === 'event' ? setDate : '');
      const originYear = yearFrom(originDate);
      if ((experience && !experiencedYear) || (originDate && !originYear)) {
        result.invalidDates++;
        issues.push({ record, title, reason: [experience && !experiencedYear && 'Invalid experience date',
          originDate && !originYear && 'Invalid release or event date'].filter(Boolean).join(' · ') });
      }
      const scoreHeaders = ['score / 10', 'rating / 10', 'personal score', 'hip-hop rubric total', 'edm rubric total'];
      const rawRating = get(row, kind === 'event' ? [...scoreHeaders, 'rating'] : scoreHeaders);
      const rating = Number(rawRating);
      const validScore = Number.isFinite(rating) && rating >= 0 && rating <= 10;
      if (rawRating && !validScore) {
        issues.push({ record, title, reason: 'Ignored score. Expected a number from 0 to 10.' });
      }
      const artistIsTitle = Boolean(get(row, ['artist(s)', 'artist name', 'artist'])) && title === get(row, ['artist(s)', 'artist name', 'artist']);
      const credit = get(row, artistIsTitle ? ['billed as'] :
        ['credit', 'album artist name(s)', 'album artist', 'artist name(s)', 'artist(s)', 'artist', 'author', 'director']);
      const album = /^(?:spotify:album:|https:\/\/open\.spotify\.com\/album\/)([A-Za-z0-9]{22})(?:[?#].*)?$/
        .exec(get(row, ['album uri', 'album url']))?.[1];
      const minutes = Number(get(row, ['album runtime minutes', 'release runtime minutes']));
      const pick = { title, credit,
        ...(Number.isFinite(minutes) && minutes > 0 ? { runtimeMinutes: minutes } : {}),
        genres: sheetModel.genresFrom(get(row, ['genres', 'genre', 'tags'])),
        context: kind === 'event' ? [event, setDate].filter(Boolean).join(' · ') : event,
        note: get(row, ['notes', 'note']), experiencedYear, originYear,
        ...(rawRating && validScore ? { rating } : {}),
        ...(album ? { spotify: { album, playlists: [] } } : {}),
      };
      const rawTier = get(row, ['tier']).toUpperCase().replace(/\s+TIER$/, '');
      const tier = sheetModel.tiers.includes(rawTier) ? rawTier : sheetModel.unranked;
      if (rawTier && tier === sheetModel.unranked && rawTier !== sheetModel.unranked.toUpperCase()) {
        issues.push({ record, title, reason: 'Unknown tier. This row starts unranked.' });
      }
      const placements = {};
      if (pageYear === null || experiencedYear === pageYear) placements.experienced = tier;
      if (pageYear !== null && originYear === pageYear) placements.origin = tier;
      const status = normalize(get(row, ['reading status', 'status']));
      const waiting = ['to-read', 'to read', 'unread', 'want to read', 'unplayed',
        'backlog', 'want to play', 'not started', 'unlistened', 'to listen', 'unwatched', 'watchlist'].includes(status);
      if (!title || !Object.keys(placements).length || waiting) {
        const reason = !title ? 'Missing title' : waiting ? 'Pending status: ' + status : 'No matching date for this year';
        issues.push({ record, title, reason });
        result.skipped++;
        continue;
      }
      const id = album || (playlist && get(row, ['album uri', 'album url', 'album id'])) ||
        JSON.stringify([sheetModel.pickKey(pick), originYear]);
      if (seen.has(id)) {
        issues.push({ record, title, reason: 'Repeated from record ' + seen.get(id) });
        result.repeated++;
        continue;
      }
      seen.set(id, record);
      result.rows.push({ pick, placements, record });
    }
    if (issues.length) result.issues = issues;
    return result;
  }

  function planPick(board, year, { pick, placements }) {
    const album = pick.spotify?.album;
    const key = sheetModel.pickKey(pick);
    const byAlbum = album ? board.picks.filter(other => other.spotify?.album === album) : [];
    const matches = byAlbum.length ? byAlbum : board.picks.filter(other =>
      sheetModel.pickKey(other) === key &&
      (!album || !other.spotify?.album) &&
      (!pick.originYear || !other.originYear || pick.originYear === other.originYear));
    if (!matches.length) return { status: 'added', placements };
    if (matches.length > 1) return { status: 'conflict' };

    const [current] = matches;
    const combined = {};
    for (const lens of sheetModel.lenses(board, year)) {
      const placed = board.lists[lens].find(item => item.id === current.id);
      if (placed) combined[lens] = placed.tier;
    }
    const missing = Object.keys(placements).filter(lens => !combined[lens]);
    if (pick.originYear && current.originYear && pick.originYear !== current.originYear) {
      return { status: 'conflict' };
    }
    if (!missing.length) return { status: 'existing' };
    if (year !== null && missing.some(lens => {
      const knownYear = lens === 'origin' ? current.originYear : current.experiencedYear;
      return knownYear != null && knownYear !== year;
    })) return { status: 'conflict' };
    return { status: 'linked', current, placements: { ...placements, ...combined } };
  }

  function apply(target, year, rows) {
    // savePick replaces whole picks and splices placements. Stage both until all rows validate.
    const board = { ...target, picks: [...target.picks], lists: {
      experienced: [...target.lists.experienced], origin: [...target.lists.origin],
    } };
    const counts = { added: 0, linked: 0, existing: 0, conflict: 0 };
    for (const row of rows) {
      const plan = planPick(board, year, row);
      if (plan.status === 'added') {
        sheetModel.savePick(board, year, null, row.pick, plan.placements);
      } else if (plan.status === 'linked') {
        sheetModel.savePick(board, year, plan.current.id, plan.current, plan.placements);
      }
      counts[plan.status]++;
    }
    if (counts.added || counts.linked) {
      target.picks = board.picks;
      target.lists = board.lists;
    }
    return counts;
  }

  return { candidates, planPick, apply };
})();

if (typeof module === 'object') module.exports = SheetImport;
