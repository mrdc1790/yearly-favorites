'use strict';

const mediaImport = typeof module === 'object' ? require('./media-import.js') : MediaImport;

const BoardModel = (() => {
  const archiveVersion = 7;
  const templateKind = 'yearly-favorites-template';
  const tvCriteria = [
    ['story', 'Writing and storytelling', 30],
    ['characters', 'Characters and performances', 25],
    ['payoff', 'Consistency and payoff', 20],
    ['originality', 'Originality and ambition', 15],
    ['craft', 'Direction and craft', 10],
  ];
  const tiers = ['S', 'A', 'B', 'C', 'D'];
  const unranked = 'unranked';
  const placementValues = [...tiers, unranked];
  const colors = {
    plum: 'Plum', rose: 'Rose', mint: 'Mint', gold: 'Gold', blue: 'Blue', orange: 'Orange', slate: 'Slate',
  };
  const layouts = [
    ['Movies', 'release', 'plum'],
    ['TV shows', 'release', 'blue'],
    ['Books', 'release', 'gold'],
    ['Albums', 'release', 'rose'],
    ['Artists', 'experience', 'orange'],
    ['Live sets', 'event', 'mint'],
    ['Festivals', 'event', 'gold'],
    ['Vacations and trips', 'experience', 'blue'],
    ['Video games', 'release', 'slate'],
  ].map(([name, kind, color]) => ({ name, kind, color, format: 'ranked' }));

  const emptyArchive = () => ({ schemaVersion: archiveVersion, years: [], templates: [], allTime: null });
  const defaultTemplate = () => ({ name: 'Year in favorites', boards: layouts.map(board => ({ ...board })) });
  const validYear = year => Number.isInteger(year) && year >= 1900 && year <= 9999;
  const key = text => text.trim().toLowerCase();

  function requireValue(condition, message) {
    if (!condition) throw new Error(message);
  }

  function distinct(items, getKey, message) {
    requireValue(new Set(items.map(getKey)).size === items.length, message);
  }

  function parseLayout(board) {
    requireValue(typeof board?.name === 'string' && board.name.trim(), 'A board needs a name.');
    requireValue(['experience', 'release', 'event'].includes(board.kind), 'Unknown board list type.');
    requireValue(typeof board.color === 'string' && Object.hasOwn(colors, board.color), 'Unknown board color.');
    requireValue(['ranked', 'tiers'].includes(board.format), 'Unknown board format.');
    const { name, kind, color, format } = board;
    return { name: name.trim(), kind, color, format };
  }

  function templateFromYear(year, name) {
    return parseTemplate({ name, boards: year.boards });
  }

  function parseTemplate(data) {
    requireValue(typeof data?.name === 'string' && data.name.trim(), 'A template needs a name.');
    requireValue(Array.isArray(data.boards) && data.boards.length, 'A template needs at least one board.');
    const boards = data.boards.map(parseLayout);
    distinct(boards, board => key(board.name), 'A template has duplicate board names.');
    return { name: data.name.trim(), boards };
  }

  function readTemplate(text) {
    const data = JSON.parse(text);
    requireValue(data?.kind === templateKind && data.schemaVersion === 1, 'Choose a Yearly Favorites template file.');
    return parseTemplate(data);
  }

  function writeTemplate(template) {
    return JSON.stringify({ kind: templateKind, schemaVersion: 1, ...parseTemplate(template) }, null, 2) + '\n';
  }

  function makeYear(year, template = defaultTemplate()) {
    requireValue(validYear(year), 'Enter a year from 1900 to 9999.');
    return { year, title: '', intro: '', boards: parseTemplate(template).boards.map(makeBoard) };
  }

  function makeBoard(config) {
    return { ...parseLayout(config), picks: [], lists: { experienced: [], origin: [] } };
  }

  function lensLabel(board, lens) {
    if (lens === 'experienced') return ({
      movies: 'Watched', 'tv shows': 'Watched', books: 'Read', albums: 'Listened to',
      'video games': 'Played', 'vacations and trips': 'Trips taken',
    })[key(board.name)] ?? 'Experienced';
    return board.kind === 'event' ? 'Happened' : 'Released';
  }

  function lenses(board, year) {
    return year === null || board.kind === 'experience' ? ['experienced'] : ['experienced', 'origin'];
  }

  function listHeading(board, lens, year) {
    return year === null ? 'All-time ranking' : `${lensLabel(board, lens)} in ${year}`;
  }

  function makeAllTime(template = defaultTemplate()) {
    return { year: null, title: '', intro: '', boards: parseTemplate(template).boards.map(makeBoard) };
  }

  function genresFrom(text) {
    const genres = text.split(/[;,]/).map(genre => genre.trim()).filter(Boolean);
    return [...new Map(genres.map(genre => [key(genre), genre])).values()];
  }

  const albumSections = [
    ['Hip-Hop', /\b(?:hip[ -]?hop|rap|trap|drill|boom bap|grime)\b/i],
    ['Electronic', /\b(?:electronic|edm|house|techno|trance|dubstep|dnb|drum (?:and|&) bass|garage|breakbeat|ambient|bass music|idm)\b/i],
    ['Other', /^other(?: genres)?$/i],
    ['Rock', /\b(?:rock|metal|punk|grunge)\b/i],
    ['Pop', /\bpop\b/i],
    ['R&B / Soul', /\b(?:r\s*&\s*b|rnb|soul|funk)\b/i],
    ['Jazz', /\bjazz\b/i],
  ];

  function albumMatches(pick, section) {
    if (!section) return true;
    if (section === 'Other' && pick.spotify?.playlists?.some(list =>
      / - Fav Albums - Other Genres$/i.test(list.name))) return true;
    if (section === 'Untagged') return !pick.genres?.length;
    return pick.genres?.some(genre => albumSections.find(([label]) => label === section)?.[1].test(genre) ||
      key(genre) === key(section)) ?? false;
  }

  function isTripBoard(board) {
    return ['vacations and trips', 'vacations', 'trips', 'travel'].includes(key(board.name)) ||
      Boolean(board.picks?.some(pick => pick.trip));
  }

  function tripDetails(value) {
    if (value == null) return null;
    const { start = '', end = '', companions = [] } = value;
    const validDate = date => date === '' || (typeof date === 'string' && mediaImport.sourceDate(date) === date &&
      validYear(Number(date.slice(0, 4))));
    requireValue(validDate(start) && validDate(end), 'Enter valid trip dates.');
    requireValue(!end || (start && end >= start), 'The return date needs to be on or after departure.');
    requireValue(Array.isArray(companions) && companions.every(name => typeof name === 'string'), 'Enter valid companion names.');
    const names = [...new Map(companions.map(name => name.trim()).filter(Boolean).map(name => [key(name), name])).values()];
    return start || names.length ? { start, end, companions: names } : null;
  }

  function tripsOn(picks, first, last = first) {
    return picks.filter(pick => pick.trip?.start && pick.trip.start <= last &&
      (pick.trip.end || pick.trip.start) >= first).sort((a, b) => a.trip.start.localeCompare(b.trip.start));
  }

  function parsePickRanking(ranking) {
    if (ranking == null) return null;
    const { name, entries } = ranking;
    const singleLine = value => typeof value === 'string' && value.trim() && !/[\r\n]/.test(value);
    requireValue(singleLine(name), 'Name the ranking inside this card.');
    requireValue(Array.isArray(entries) && entries.length && entries.every(singleLine),
      'Add at least one entry, with one title per line.');
    distinct(entries, key, 'Use distinct titles in a ranking. Add a season or album name to tell matching titles apart.');
    return { name: name.trim(), entries: entries.map(entry => entry.trim()) };
  }

  function pickMetadata(pick) {
    const { credit = '', genres = [], context = '', rating = null } = pick;
    const trip = tripDetails(pick.trip);
    const ranking = parsePickRanking(pick.ranking);
    requireValue(!trip?.start || Number(trip.start.slice(0, 4)) === pick.experiencedYear,
      'The departure year must match the trip year.');
    requireValue(typeof credit === 'string' && typeof context === 'string' &&
      Array.isArray(genres) && genres.every(genre => typeof genre === 'string') &&
      (rating === null || (Number.isFinite(rating) && rating >= 0 && rating <= 10)), 'Invalid pick details.');
    const tags = genresFrom(genres.join(';'));
    const { runtimeMinutes, releaseType } = pick;
    requireValue(runtimeMinutes == null || (Number.isFinite(runtimeMinutes) && runtimeMinutes > 0), 'Enter a positive runtime.');
    requireValue(!releaseType || ['ep', 'album'].includes(releaseType), 'Invalid release type.');
    const spotify = pick.spotify;
    if (spotify != null) {
      requireValue(typeof spotify === 'object' && !Array.isArray(spotify), 'Invalid Spotify links.');
      requireValue(!spotify.album || /^[A-Za-z0-9]{22}$/.test(spotify.album), 'Invalid Spotify album ID.');
      requireValue(Array.isArray(spotify.playlists) && spotify.playlists.every(list =>
        typeof list?.id === 'string' && /^[A-Za-z0-9]{22}$/.test(list.id) &&
        typeof list.name === 'string' && list.name.trim()), 'Invalid Spotify playlist links.');
    }
    return {
      ...(runtimeMinutes != null ? { runtimeMinutes } : {}),
      ...(releaseType ? { releaseType } : {}),
      ...(credit.trim() ? { credit: credit.trim() } : {}),
      ...(context.trim() ? { context: context.trim() } : {}),
      ...(tags.length ? { genres: tags } : {}),
      ...(rating !== null ? { rating } : {}),
      ...(trip ? { trip } : {}),
      ...(ranking ? { ranking } : {}),
      ...(spotify && (spotify.album || spotify.playlists.length) ? {
        spotify: { album: spotify.album || '', playlists: [...new Map(spotify.playlists.map(list =>
          [list.id, { id: list.id, name: list.name.trim() }])).values()] },
      } : {}),
    };
  }

  function pickKey(pick) {
    return JSON.stringify([pick.title, pick.credit ?? '', pick.context ?? '', pick.trip?.start ?? ''].map(key));
  }

  function mediaSources(pick) {
    return [pick.mediaOrigin, pick.secondOrigin].filter(Boolean);
  }

  function sourceConflict(a, b) {
    return mediaSources(a).some(left => mediaSources(b).some(right =>
      left.provider === right.provider && left.id !== right.id));
  }

  function mergeTarget(existing, pick, allowTitleMatch) {
    const exact = [];
    const fallback = [];
    const identity = pickKey(pick);
    const album = pick.spotify?.album;
    const sources = mediaSources(pick);
    for (const other of existing) {
      const otherAlbum = other.spotify?.album;
      const otherSources = mediaSources(other);
      const sameAlbum = album && album === otherAlbum;
      const sameSource = sources.some(left => otherSources.some(right =>
        left.provider === right.provider && left.id === right.id));
      const differentYear = pick.originYear && other.originYear && pick.originYear !== other.originYear;
      const differentId = (album && otherAlbum && !sameAlbum) || sourceConflict(pick, other);
      if (sameAlbum || sameSource) {
        if (differentId || differentYear) return { reason: 'Conflicting source IDs or years' };
        exact.push(other);
      } else if (!differentId && !differentYear && (identity === pickKey(other) ||
        (allowTitleMatch && key(pick.title) === key(other.title) &&
          (!pick.credit || !other.credit) && !pick.context && !other.context))) {
        fallback.push(other);
      }
    }
    const matches = exact.length ? exact : fallback;
    return matches.length > 1 ? { reason: 'Multiple matching cards' } : { duplicate: matches[0], exact: exact.length === 1 };
  }

  function mergeArchive(current, incoming) {
    const archive = readArchive(JSON.stringify(current));
    const counts = { added: 0, linked: 0, existing: 0, skipped: 0, conflicts: [] };
    for (const sourcePage of [...incoming.years, incoming.allTime].filter(Boolean)) {
      let targetPage = sourcePage.year === null ? archive.allTime : archive.years.find(page => page.year === sourcePage.year);
      if (!targetPage) {
        if (!sourcePage.boards.some(board => board.picks.length)) continue;
        targetPage = { year: sourcePage.year, title: sourcePage.title, intro: sourcePage.intro, boards: [] };
        if (sourcePage.year === null) archive.allTime = targetPage;
        else archive.years.push(targetPage);
      }
      for (const source of sourcePage.boards) {
        if (!source.picks.length) continue;
        let target = targetPage.boards.find(board => key(board.name) === key(source.name));
        if (!target) {
          target = makeBoard(source);
          targetPage.boards.push(target);
        }
        if (source.kind !== target.kind) {
          counts.skipped += source.picks.length;
          continue;
        }
        const ids = new Map();
        const incomingTitles = new Map();
        for (const pick of source.picks) incomingTitles.set(key(pick.title), (incomingTitles.get(key(pick.title)) ?? 0) + 1);
        // Resolve every candidate before adding links. Otherwise input order
        // decides which of two editions claims an unlinked card.
        const claims = new Map();
        const plans = source.picks.map(pick => {
          const allowTitleMatch = source.kind === 'release' && incomingTitles.get(key(pick.title)) === 1;
          const match = mergeTarget(target.picks, pick, allowTitleMatch);
          if (match.duplicate) claims.set(match.duplicate, (claims.get(match.duplicate) ?? 0) + 1);
          return { pick, ...match };
        });
        let allocated;
        let id = target.picks.reduce((max, pick) => Math.max(max, pick.id), 0);
        for (const { pick, duplicate, reason, exact } of plans) {
          if (reason || claims.get(duplicate) > 1) {
            counts.conflicts.push({ year: sourcePage.year, board: source.name, title: pick.title,
              reason: reason ?? 'Multiple incoming cards match one card' });
            continue;
          }
          if (duplicate) {
            // A title match alone cannot establish a cross-provider identity.
            if (exact && key(target.name) === 'movies' && pick.secondOrigin && !duplicate.secondOrigin && duplicate.mediaOrigin) {
              const missing = mediaSources(pick).find(item => item.provider !== duplicate.mediaOrigin.provider);
              if (missing) {
                duplicate.secondOrigin = missing;
                counts.linked++;
                continue;
              }
            }
            if (pick.spotify) {
              const merged = pickMetadata({ ...duplicate, spotify: {
                album: duplicate.spotify?.album || pick.spotify.album,
                playlists: [...pick.spotify.playlists, ...(duplicate.spotify?.playlists ?? [])],
              } }).spotify;
              const addRuntime = key(target.name) === 'albums' && pick.spotify.album &&
                pick.spotify.album === duplicate.spotify?.album &&
                duplicate.runtimeMinutes == null && pick.runtimeMinutes != null;
              if (addRuntime) duplicate.runtimeMinutes = pick.runtimeMinutes;
              if (addRuntime || JSON.stringify(merged) !== JSON.stringify(duplicate.spotify)) {
                duplicate.spotify = merged;
                counts.linked++;
                continue;
              }
            }
            counts.existing++;
            continue;
          }
          if (id === Number.MAX_SAFE_INTEGER) {
            // A valid sparse backup may already use the highest safe ID.
            id = 0;
            allocated = new Set(target.picks.map(item => item.id));
          }
          do { id++; } while (allocated?.has(id));
          ids.set(pick.id, id);
          target.picks.push({ ...pick, id });
          counts.added++;
        }
        for (const lens of lenses(source, sourcePage.year)) {
          for (const placement of orderedList(source, lens)) {
            if (ids.has(placement.id)) target.lists[lens].push({ ...placement, id: ids.get(placement.id) });
          }
        }
      }
    }
    return { archive: readArchive(JSON.stringify(archive)), ...counts };
  }

  function parseYearPage(year) {
    requireValue(validYear(year?.year) && typeof year.title === 'string' && typeof year.intro === 'string', 'Invalid year or year details.');
    return { year: year.year, title: year.title, intro: year.intro };
  }

  function parseTvScores(scores) {
    if (scores == null) return null;
    requireValue(typeof scores === 'object' && !Array.isArray(scores) &&
      typeof scores.provisional === 'boolean', 'TV scores need valid criteria and a provisional status.');
    const inputs = {};
    for (const [id] of tvCriteria) {
      const value = scores[id] ?? null;
      requireValue(value === null || (Number.isInteger(value) && value >= 1 && value <= 5),
        'TV ratings need whole numbers from 1 to 5.');
      inputs[id] = value;
    }
    return Object.values(inputs).some(value => value !== null) || scores.provisional
      ? { ...inputs, provisional: scores.provisional } : null;
  }

  function tvScore(scores) {
    if (!scores || tvCriteria.some(([id]) => scores[id] == null)) return null;
    return tvCriteria.reduce((total, [id, , weight]) => total + scores[id] * weight, 0) / 50;
  }

  function tvScoreLabel(scores) {
    const total = tvScore(scores);
    return total === null ? '' : total.toFixed(2) + '/10' + (scores.provisional ? ' · Provisional' : '');
  }

  function parseMediaOrigin(source, secondary = false) {
    if (source == null) return null;
    const { provider, id, date, rating } = source;
    const ratingOnly = secondary && provider === 'letterboxd' && date === null && source.ratedDate != null;
    requireValue(mediaImport.validOrigin(provider, id, rating)
      && (ratingOnly || (typeof date === 'string' && mediaImport.sourceDate(date) === date)),
    'Invalid imported media source.');
    const result = { provider, id, date, rating };
    for (const field of ['ratedDate', 'reviewDate', 'loggedDate']) {
      if (source[field] == null) continue;
      requireValue((field === 'reviewDate' || provider === 'letterboxd') &&
        typeof source[field] === 'string' && mediaImport.sourceDate(source[field]) === source[field],
      'Invalid imported media date.');
      result[field] = source[field];
    }
    return result;
  }

  function parseSources(pick) {
    const mediaOrigin = parseMediaOrigin(pick.mediaOrigin);
    const secondOrigin = parseMediaOrigin(pick.secondOrigin, true);
    if (secondOrigin) {
      requireValue([mediaOrigin?.provider, secondOrigin.provider].sort().join() === 'imdb,letterboxd',
        'A second source requires one IMDb and one Letterboxd record.');
    }
    return { ...(mediaOrigin ? { mediaOrigin } : {}), ...(secondOrigin ? { secondOrigin } : {}) };
  }

  function parsePick(pick) {
    requireValue(Number.isSafeInteger(pick?.id) && pick.id > 0 && typeof pick.title === 'string' &&
      typeof pick.note === 'string', 'A pick has an invalid ID, title, or note.');
    requireValue(pick.originYear === null || validYear(pick.originYear), 'A pick has an invalid release or event year.');
    requireValue(pick.experiencedYear === null || validYear(pick.experiencedYear), 'A pick has an invalid experience year.');
    const { id, title, note, originYear, experiencedYear } = pick;
    const tvScores = parseTvScores(pick.tvScores);
    return { id, title, note, originYear, experiencedYear, ...(tvScores ? { tvScores } : {}),
      ...parseSources(pick), ...pickMetadata(pick) };
  }

  function parseBoard(data, year, version) {
    const board = makeBoard(data);
    requireValue(Array.isArray(data.picks), 'A board needs a pick list.');
    board.picks = data.picks.map(parsePick);
    distinct(board.picks, pick => pick.id, 'A board has duplicate pick IDs.');
    requireValue(board.kind !== 'experience' || board.picks.every(pick => pick.originYear === null),
      'An experience-only board contains a release or event year.');
    const picks = new Map(board.picks.map(pick => [pick.id, pick]));
    const placed = new Set();

    for (const [lens, dateField] of [['experienced', 'experiencedYear'], ['origin', 'originYear']]) {
      const list = data.lists?.[lens];
      requireValue(Array.isArray(list), 'A board is missing a ranking.');
      requireValue(lenses(board, year).includes(lens) || list.length === 0, 'A single-list board has a second ranking.');
      board.lists[lens] = list.map(placement => {
        const pick = picks.get(placement?.id);
        requireValue(pick && (version >= 7 ? placementValues : tiers).includes(placement.tier) && (year === null || pick[dateField] === year),
          'A ranking has an unknown pick, tier, or mismatched year.');
        placed.add(placement.id);
        return { id: placement.id, tier: placement.tier };
      });
      distinct(board.lists[lens], placement => placement.id, 'A ranking contains the same pick twice.');
    }
    requireValue(placed.size === picks.size, 'A pick is missing from both rankings.');
    return board;
  }

  function migrateYear(oldYear) {
    const year = parseYearPage(oldYear);
    requireValue(Array.isArray(oldYear.categories), 'A year is missing its categories.');
    const boards = oldYear.categories.map(category => {
      requireValue(typeof category?.name === 'string' && Array.isArray(category.entries), 'Invalid legacy category.');
      const layout = layouts.find(board => key(board.name) === key(category.name)) ??
        { kind: 'experience', color: 'slate', format: 'ranked' };
      const board = makeBoard({ ...layout, name: category.name });
      for (const [index, entry] of category.entries.entries()) {
        requireValue(typeof entry?.title === 'string' && typeof entry.note === 'string', 'A pick is missing its title or note.');
        const id = index + 1;
        board.picks.push({ id, title: entry.title, note: entry.note, originYear: null, experiencedYear: year.year });
        board.lists.experienced.push({ id, tier: 'A' });
      }
      return board;
    });
    return { ...year, boards };
  }

  function readArchive(text) {
    const data = JSON.parse(text);
    requireValue(data?.kind !== templateKind, 'This is a template. Import it from Templates.');
    requireValue(Array.isArray(data?.years) && [1, 2, 3, 4, 5, 6, archiveVersion].includes(data.schemaVersion), 'Unsupported archive format.');
    const archive = emptyArchive();
    archive.years = data.years.map(input => {
      const year = data.schemaVersion === 1 ? migrateYear(input) : parseYearPage(input);
      if (data.schemaVersion !== 1) {
        requireValue(Array.isArray(input.boards), 'A year is missing its boards.');
        year.boards = input.boards.map(board => parseBoard(board, year.year, data.schemaVersion));
      }
      if (input.favoriteDays != null) {
        const days = parseBoard(input.favoriteDays, year.year, archiveVersion);
        requireValue(days.kind === 'experience' && days.format === 'ranked', 'Invalid Favorite Days board.');
        distinct(days.picks, pick => pick.note, 'Duplicate favorite date.');
        for (const pick of days.picks) {
          requireValue(/^\d{4}-\d{2}-\d{2}$/.test(pick.note) && Number(pick.note.slice(0, 4)) === year.year &&
            Number.isFinite(Date.parse(pick.note)) && new Date(pick.note).toISOString().startsWith(pick.note),
          'Invalid favorite date.');
        }
        year.favoriteDays = days;
      }
      distinct(year.boards, board => key(board.name), 'A year has duplicate board names.');
      return year;
    });
    distinct(archive.years, year => year.year, 'An archive has duplicate years.');

    if (data.schemaVersion !== 1) {
      requireValue(Array.isArray(data.templates), 'An archive is missing its template library.');
      archive.templates = data.templates.map(parseTemplate);
      distinct(archive.templates, template => key(template.name), 'An archive has duplicate template names.');
    }
    if (data.schemaVersion >= 3 && data.allTime != null) {
      const page = data.allTime;
      requireValue(page.year === null && typeof page.title === 'string' &&
        typeof page.intro === 'string' && Array.isArray(page.boards), 'Invalid all-time page.');
      const boards = page.boards.map(board => parseBoard(board, null, data.schemaVersion));
      distinct(boards, board => key(board.name), 'All-time has duplicate board names.');
      archive.allTime = { year: null, title: page.title, intro: page.intro, boards };
    }
    return archive;
  }

  function savePick(board, year, id, fields, placements) {
    const current = board.picks.find(pick => pick.id === id);
    requireValue(id == null || Boolean(current), 'This pick is no longer on the board.');
    const active = lenses(board, year).filter(lens => placements[lens]);
    requireValue(active.length, 'Choose at least one list for this pick.');
    requireValue(Boolean(fields.title.trim()), 'Enter a title for this pick.');
    requireValue(active.every(lens => placementValues.includes(placements[lens])), 'Choose a valid tier.');

    const trip = tripDetails(Object.hasOwn(fields, 'trip') ? fields.trip : current?.trip);
    const pick = {
      ...fields,
      title: fields.title.trim(),
      note: fields.note.trim(),
      experiencedYear: trip?.start ? Number(trip.start.slice(0, 4)) :
        fields.experiencedYear ?? (active.includes('experienced') ? year : null),
      originYear: board.kind === 'experience' ? null : fields.originYear ?? (active.includes('origin') ? year : null),
    };
    requireValue(pick.experiencedYear === null || validYear(pick.experiencedYear), 'Enter a valid experience year.');
    requireValue(pick.originYear === null || validYear(pick.originYear), 'Enter a valid release or event year.');
    requireValue(year === null || !active.includes('experienced') || pick.experiencedYear === year,
      `To rank this under ${listHeading(board, 'experienced', year)}, its experience year needs to be ${year}.`);
    requireValue(!active.includes('origin') || pick.originYear === year,
      `To rank this under ${lensLabel(board, 'origin')} in ${year}, its year needs to be ${year}.`);

    const tvScores = parseTvScores(Object.hasOwn(fields, 'tvScores') ? fields.tvScores : current?.tvScores);
    if (tvScores) pick.tvScores = tvScores;
    else delete pick.tvScores;

    Object.assign(pick, parseSources({
      mediaOrigin: fields.mediaOrigin ?? current?.mediaOrigin,
      secondOrigin: fields.secondOrigin ?? current?.secondOrigin,
    }));
    const metadata = pickMetadata({ ...current, ...pick, trip });
    for (const field of ['runtimeMinutes', 'releaseType', 'credit', 'genres', 'context', 'rating', 'trip', 'spotify', 'ranking']) delete pick[field];
    Object.assign(pick, metadata);
    const used = new Set(board.picks.map(item => item.id));
    pick.id = id ?? 1;
    if (!current) {
      while (used.has(pick.id)) pick.id += 1;
    }
    if (current) {
      board.picks[board.picks.indexOf(current)] = pick;
    } else board.picks.push(pick);

    for (const lens of lenses(board, year)) {
      const list = board.lists[lens];
      const index = list.findIndex(placement => placement.id === pick.id);
      const tier = placements[lens];
      if (list[index]?.tier === tier) continue;
      if (index !== -1) list.splice(index, 1);
      if (tier) list.push({ id: pick.id, tier });
    }
    return pick.id;
  }

  function planImportedMedia(board, year, rows, lens) {
    requireValue(lenses(board, year).includes(lens), 'Choose an available list for this board.');
    const sourceKey = source => source.provider + ':' + source.id;
    const existing = new Map();
    for (const pick of board.picks) {
      for (const source of mediaSources(pick)) {
        const id = sourceKey(source);
        existing.set(id, existing.has(id) ? null : pick);
      }
    }
    const placed = new Set(board.lists[lens].map(item => item.id));
    const seen = new Set();
    const dateField = lens === 'origin' ? 'originYear' : 'experiencedYear';
    const plans = rows.map(row => {
      const id = sourceKey(row.mediaOrigin);
      if (seen.has(id)) return { row, status: 'existing' };
      seen.add(id);
      const movies = key(board.name) === 'movies';
      let pick = existing.get(id);
      const attach = pick === undefined;
      if (attach && movies && row.originYear) {
        const matches = board.picks.filter(other => key(other.title) === key(row.title) &&
          other.originYear === row.originYear);
        if (matches.length > 1) return { row, status: 'conflict' };
        pick = matches[0];
      }
      if (pick === undefined) return { row, status: 'new' };
      if (!pick || sourceConflict(pick, row) ||
          (movies && row.originYear && pick.originYear && row.originYear !== pick.originYear)) {
        return { row, status: 'conflict' };
      }
      if (placed.has(pick.id)) return attach ? { row, status: 'attach', pick } : { row, status: 'existing' };
      if ((!attach && row.mediaOrigin.provider !== 'imdb') || !movies ||
          (pick[dateField] !== null && pick[dateField] !== year) ||
          (lens === 'origin' && row.originYear !== year)) return { row, status: 'conflict' };
      return { row, status: 'link', pick, dateField, attach };
    });
    const claims = new Set();
    const ambiguous = new Set();
    for (const plan of plans) {
      if (plan.status !== 'attach' && !plan.attach) continue;
      if (claims.has(plan.pick)) ambiguous.add(plan.pick);
      claims.add(plan.pick);
    }
    return plans.map(plan => ambiguous.has(plan.pick) ? { row: plan.row, status: 'conflict' } : plan);
  }

  function addImportedMedia(board, year, rows, lens = 'experienced') {
    const added = [];
    for (const plan of planImportedMedia(board, year, rows, lens)) {
      if (plan.status === 'new') {
        added.push(savePick(board, year, null, { ...plan.row, note: '' }, { [lens]: unranked }));
      } else if (plan.pick) {
        if (plan.status === 'attach' || plan.attach) {
          plan.pick[plan.pick.mediaOrigin ? 'secondOrigin' : 'mediaOrigin'] = parseMediaOrigin(plan.row.mediaOrigin);
        }
        if (plan.status === 'link') {
          plan.pick[plan.dateField] = year;
          board.lists[lens].push({ id: plan.pick.id, tier: unranked });
        }
        added.push(plan.pick.id);
      }
    }
    return added;
  }

  function planFilmRatings(board, rows) {
    requireValue(key(board.name) === 'movies', 'Choose Movies to link ratings.');
    const identity = item => JSON.stringify([key(item.title), item.originYear]);
    const counts = new Map();
    const sourceKey = source => source.provider + ':' + source.id;
    for (const row of rows) {
      for (const id of [identity(row), ...row.sources.map(sourceKey)]) counts.set(id, (counts.get(id) || 0) + 1);
    }
    const plans = [];
    for (const row of rows) {
      if (!row.title || !validYear(row.originYear)) continue;
      const matches = board.picks.filter(pick => identity(pick) === identity(row));
      if (!matches.length) continue;
      const [pick] = matches;
      const existing = mediaSources(pick);
      const missing = row.sources.filter(source => !existing.some(item => item.provider === source.provider));
      const conflict = matches.length > 1 || counts.get(identity(row)) > 1 || row.sources.some(source =>
        counts.get(sourceKey(source)) > 1 ||
        existing.some(item => item.provider === source.provider && item.id !== source.id) ||
        board.picks.some(other => other !== pick && mediaSources(other).some(item => sourceKey(item) === sourceKey(source))));
      if (conflict || !row.sources.length || (!existing.length && !missing[0]?.date)) {
        plans.push({ title: row.title, status: 'hold' });
      } else if (missing.length) {
        plans.push({ title: row.title, year: row.originYear, id: pick.id, missing, status: 'attach' });
      }
    }
    return plans;
  }

  function applyFilmRatings(board, plans) {
    const updated = [];
    for (const plan of plans) {
      const pick = board.picks.find(item => item.id === plan.id);
      requireValue(plan.status === 'attach' && pick && key(pick.title) === key(plan.title) &&
        pick.originYear === plan.year && key(board.name) === 'movies', 'Preview the current Movies board again.');
      for (const source of plan.missing) {
        requireValue(!mediaSources(pick).some(item => item.provider === source.provider), 'Keep existing ratings.');
        const field = pick.mediaOrigin ? 'secondOrigin' : 'mediaOrigin';
        Object.assign(pick, parseSources({ ...pick, [field]: source }));
      }
      updated.push(pick.id);
    }
    return updated;
  }

  function mediaOriginLabel(source) {
    if (!source) return '';
    const [provider, dateLabel] = {
      imdb: ['IMDb', 'rated'], goodreads: ['Goodreads', 'read'], letterboxd: ['Letterboxd', 'watched'],
    }[source.provider];
    const score = source.rating === null ? '' : ' ' + source.rating + '/' + (source.provider === 'imdb' ? '10' : '5') + ' ·';
    const missing = source.rating === null && source.provider !== 'goodreads' ? ' · no score imported ·' : '';
    const dates = source.date ? [dateLabel + ' ' + source.date] : [];
    if (source.ratedDate) dates.push('rated ' + source.ratedDate);
    if (source.reviewDate) dates.push('reviewed ' + source.reviewDate);
    if (source.loggedDate) dates.push('logged ' + source.loggedDate);
    return provider + score + missing + ' ' + dates.join(' · ');
  }

  function removePick(board, id) {
    board.picks = board.picks.filter(pick => pick.id !== id);
    for (const lens of lenses(board)) board.lists[lens] = board.lists[lens].filter(placement => placement.id !== id);
  }

  function orderedList(board, lens) {
    const list = board.lists[lens];
    if (board.format === 'tiers') return placementValues.flatMap(tier => list.filter(item => item.tier === tier));
    return [...list.filter(item => item.tier !== unranked), ...list.filter(item => item.tier === unranked)];
  }

  function releaseKind(pick) {
    if (pick.releaseType) return pick.releaseType;
    if (pick.runtimeMinutes == null) return '';
    return pick.runtimeMinutes < 30 ? 'ep' : 'album';
  }

  // Compare the full annual lists, including pending picks and order within tiers.
  // A shared event date alone says nothing about a person's two rankings.
  function sameEventLists(board, year) {
    if (board.kind !== 'event' || !validYear(year) || !board.picks.length ||
        board.picks.some(pick => pick.originYear !== year || pick.experiencedYear !== year)) return false;
    const a = orderedList(board, 'experienced');
    const b = orderedList(board, 'origin');
    return a.length === board.picks.length && b.length === a.length &&
      a.every((row, i) => row.id === b[i].id && row.tier === b[i].tier);
  }

  function filteredList(board, lens, { search = '', unrankedOnly = false, releaseFilter = '', genre = '', albumSection = '', companion = '', newOnly = false, year } = {}) {
    const picks = new Map(board.picks.map(pick => [pick.id, pick]));
    return orderedList(board, lens).filter(({ id, tier }) => {
      if (unrankedOnly && tier !== unranked) return false;
      const pick = picks.get(id);
      if (search && ![pick.title, pick.credit, pick.context].some(value => value && key(value).includes(key(search)))) return false;
      return (!genre || pick.genres?.some(tag => key(tag) === genre)) &&
        (!releaseFilter || releaseKind(pick) === releaseFilter) &&
        albumMatches(pick, albumSection) &&
        (!companion || pick.trip?.companions.some(name => key(name) === companion)) &&
        (!newOnly || (pick.experiencedYear === year && pick.originYear === year));
    });
  }

  function reorder(board, lens, ids) {
    const placements = new Map(board.lists[lens].map(item => [item.id, item]));
    requireValue(board.format === 'ranked' && ids.length === placements.size &&
      new Set(ids).size === placements.size && ids.every(id => placements.has(id)), 'The ranking changed. Start again.');
    board.lists[lens] = ids.map(id => placements.get(id));
  }

  function reorderSubset(board, lens, ids, order) {
    const selected = new Set(ids);
    requireValue(!board.lists[lens].some(item => selected.has(item.id) && item.tier === unranked), 'Rank these picks before reordering them.');
    requireValue(order.length === selected.size && new Set(order).size === selected.size &&
      order.every(id => selected.has(id)), 'The visible picks changed. Start again.');
    let index = 0;
    const combined = board.lists[lens].map(({ id }) => selected.has(id) ? order[index++] : id);
    requireValue(index === order.length, 'The visible picks changed. Start again.');
    reorder(board, lens, combined);
  }

  function changeFormat(board, format) {
    if (board.format === 'tiers' && format === 'ranked') {
      for (const lens of lenses(board)) board.lists[lens] = orderedList(board, lens);
    }
    board.format = format;
  }

  function movePick(board, lens, id, beforeId, tier) {
    if (!lenses(board).includes(lens) || id === beforeId) return false;
    const list = board.lists[lens];
    const index = list.findIndex(placement => placement.id === id);
    if (index < 0) return false;
    const current = list[index];
    const nextTier = board.format === 'tiers' ? tier :
      tier === unranked ? unranked : current.tier === unranked ? 'A' : current.tier;
    if (!placementValues.includes(nextTier)) return false;
    const target = list.find(placement => placement.id === beforeId);
    const sameGroup = (a, b) => board.format === 'tiers' ? a === b : (a === unranked) === (b === unranked);
    if (beforeId !== null && (!target || !sameGroup(target.tier, nextTier))) return false;
    const visible = list.filter(item => sameGroup(item.tier, current.tier));
    if (current.tier === nextTier && (visible[visible.indexOf(current) + 1]?.id ?? null) === beforeId) return false;
    list.splice(index, 1);
    current.tier = nextTier;
    list.splice(target ? list.indexOf(target) : list.length, 0, current);
    return true;
  }

  function escapeMarkdown(text) {
    return text.replace(/[\\`*_{}\[\]<>&()#+.!|~-]/g, '\\$&');
  }

  function singleLine(text) {
    return escapeMarkdown(text.replace(/\s+/g, ' ').trim());
  }

  function yearMarkdown(year) {
    const lines = [`# ${year.year ?? 'All-time favorites'}${year.title.trim() ? ` · ${singleLine(year.title)}` : ''}`, ''];
    if (year.intro.trim()) lines.push(escapeMarkdown(year.intro.trim()), '');
    for (const board of year.boards) {
      if (!board.picks.length) continue;
      lines.push(`## ${singleLine(board.name)}`, '');
      const picks = new Map(board.picks.map(pick => [pick.id, pick]));
      for (const lens of lenses(board, year.year)) {
        const list = orderedList(board, lens);
        if (!list.length) continue;
        lines.push(`### ${listHeading(board, lens, year.year)}`, '');
        let tier;
        for (const [index, placement] of list.entries()) {
          if ((board.format === 'tiers' || placement.tier === unranked) && tier !== placement.tier) {
            tier = placement.tier;
            lines.push(tier === unranked ? '#### Unranked' : `#### ${tier} tier`, '');
          }
          const pick = picks.get(placement.id);
          const dates = [];
          if (pick.credit) dates.push(singleLine(pick.credit));
          if (pick.context) dates.push(singleLine(pick.context));
          if (pick.genres) dates.push(pick.genres.map(singleLine).join(', '));
          if (pick.rating != null) dates.push(`Personal score ${pick.rating}/10`);
          if (pick.trip?.start) dates.push([pick.trip.start, pick.trip.end].filter(Boolean).join(' to '));
          if (pick.trip?.companions.length) dates.push('With ' + pick.trip.companions.map(singleLine).join(', '));
          const rating = tvScoreLabel(pick.tvScores);
          if (rating) dates.push('TV score ' + rating);
          dates.push(...mediaSources(pick).map(mediaOriginLabel));
          if (pick.originYear !== null) dates.push(`${lensLabel(board, 'origin')} ${pick.originYear}`);
          if (pick.experiencedYear !== null) dates.push(`Experienced ${pick.experiencedYear}`);
          const prefix = board.format === 'tiers' || placement.tier === unranked ? '-' : `${index + 1}.`;
          lines.push(`${prefix} **${singleLine(pick.title) || 'Untitled pick'}**${dates.length ? ` (${dates.join(' · ')})` : ''}`);
          const indent = ' '.repeat(prefix.length + 1);
          if (pick.note.trim()) {
            const note = escapeMarkdown(pick.note.trim()).replace(/\r?\n/g, `\n${indent}`);
            lines.push(indent + note);
          }
          if (pick.ranking) {
            lines.push('', `${indent}**${singleLine(pick.ranking.name)}**`, '');
            for (const [rank, entry] of pick.ranking.entries.entries()) {
              lines.push(`${indent}${rank + 1}. ${singleLine(entry)}`);
            }
          }
          if (board.format === 'tiers' && list[index + 1]?.tier !== tier) lines.push('');
        }
        lines.push('');
      }
    }
    return lines.join('\n');
  }

  return {
    colors, tiers, unranked, emptyArchive, defaultTemplate, validYear, key, parseLayout, makeBoard, makeYear, lenses, lensLabel,
    readArchive, readTemplate, writeTemplate, templateFromYear, savePick, removePick, orderedList, changeFormat,
    movePick, yearMarkdown, tvCriteria, tvScore, tvScoreLabel, planImportedMedia, addImportedMedia, mediaOriginLabel, mediaSources, sourceConflict,
    planFilmRatings, applyFilmRatings,
    listHeading, makeAllTime, genresFrom, pickKey, filteredList, releaseKind, reorderSubset, sameEventLists,
    isTripBoard, albumSections, albumMatches, tripDetails, tripsOn, mergeArchive,
  };
})();

if (typeof module === 'object') module.exports = BoardModel;
