'use strict';

const MediaImport = (() => {
  const providers = {
    movies: ['imdb', 'IMDb ratings or Letterboxd diary', new Set(['movie', 'short', 'tv movie'])],
    'tv shows': ['imdb', 'IMDb ratings', new Set(['tv series', 'tv mini series', 'tv miniseries', 'tv special'])],
    books: ['goodreads', 'Goodreads library', null],
  };

  function configuration(boardName) {
    const key = boardName.trim().toLowerCase();
    return Object.hasOwn(providers, key) ? providers[key] : undefined;
  }

  function csvRows(text, delimiter = ',') {
    const rows = [];
    let row = [], field = '', quoted = false, endedQuote = false;
    text = text.replace(/^\uFEFF/, '');
    function finishField() {
      row.push(field);
      field = '';
      endedQuote = false;
    }
    function finishRow() {
      finishField();
      if (row.some(cell => cell.trim())) rows.push(row);
      row = [];
    }
    for (let i = 0; i < text.length; i++) {
      const char = text[i];
      if (quoted) {
        if (char === '"' && text[i + 1] === '"') {
          field += '"';
          i++;
        } else if (char === '"') {
          quoted = false;
          endedQuote = true;
        } else field += char;
      } else if (char === delimiter) finishField();
      else if (char === '\r' || char === '\n') {
        if (char === '\r' && text[i + 1] === '\n') i++;
        finishRow();
      } else if (char === '"' && field === '' && !endedQuote) quoted = true;
      else if (char === '"' || endedQuote) throw new Error('Unexpected characters after a CSV quote.');
      else field += char;
    }
    if (quoted) throw new Error('A quoted CSV field is incomplete.');
    finishRow();
    return rows;
  }

  function sourceDate(value) {
    const match = /^(\d{4})([-/])(\d{1,2})\2(\d{1,2})$/.exec(value);
    if (!match) return null;
    const day = [match[1], match[3].padStart(2, '0'), match[4].padStart(2, '0')].join('-');
    const parsed = new Date(day + 'T00:00:00Z');
    return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === day ? day : null;
  }

  const letterboxdId = /^(?:boxd\.it\/[a-zA-Z0-9]+|letterboxd\.com\/(?:film\/[a-z0-9-]+|[a-zA-Z0-9_-]+\/film\/[a-z0-9-]+(?:\/\d+)?))$/;

  function validOrigin(provider, id, rating) {
    if (typeof id !== 'string') return false;
    const ratingInRange = (scale, minimum, step) => rating === null ||
      (Number.isFinite(rating) && rating >= minimum && rating <= scale && Number.isInteger(rating / step));
    if (provider === 'letterboxd') return letterboxdId.test(id) && ratingInRange(5, 0.5, 0.5);
    if (provider === 'imdb') return /^tt\d{6,}$/.test(id) && ratingInRange(10, 1, 1);
    if (provider === 'goodreads') return /^\d+$/.test(id) && ratingInRange(5, 1, 1);
    return false;
  }

  function candidates(text, boardName, year, lens = 'experienced') {
    const config = configuration(boardName);
    if (!Array.isArray(config)) throw new Error('Choose the Movies, TV shows, or Books board to import.');
    const [defaultProvider, , titleTypes] = config;
    const [header, ...records] = csvRows(text);
    const names = header?.map(cell => cell.trim().toLowerCase()) ?? [];
    const letterboxd = boardName.trim().toLowerCase() === 'movies' &&
      (names.includes('letterboxd uri') || names.includes('watched date'));
    const provider = letterboxd ? 'letterboxd' : defaultProvider;
    const imdb = provider === 'imdb';
    if (lens === 'origin' && (!imdb || boardName.trim().toLowerCase() !== 'movies')) {
      throw new Error('Released list import uses an IMDb movie ratings CSV.');
    }
    const required = letterboxd ? ['Letterboxd URI', 'Name', 'Watched Date', 'Rating']
      : imdb ? ['Const', 'Title', 'Title Type', 'Date Rated', 'Your Rating']
        : ['Book Id', 'Title', 'Date Read', 'My Rating'];
    const indices = required.map(name => {
      const position = names.indexOf(name.toLowerCase());
      if (position < 0) throw new Error('Missing CSV column ' + name + '.');
      if (position !== names.lastIndexOf(name.toLowerCase())) throw new Error('Duplicate CSV column ' + name + '.');
      return position;
    });
    const originIndex = names.indexOf(provider === 'goodreads' ? 'year published' : 'year');
    const releaseIndex = names.indexOf('release date');
    const result = { rows: [], missingDate: 0, outsideYear: 0, wrongType: 0, invalid: 0, repeated: 0 };
    const directors = imdb && boardName.trim().toLowerCase() === 'movies' ? names.indexOf('directors') : -1;
    if (directors >= 0 && names.lastIndexOf('directors') !== directors) throw new Error('Duplicate CSV column Directors.');
    const dateColumns = letterboxd ? { ratedDate: 'date rated', reviewDate: 'review date', loggedDate: 'date' }
      : imdb ? { reviewDate: 'review date' } : {};
    for (const name of Object.values(dateColumns)) {
      if (names.indexOf(name) !== names.lastIndexOf(name)) throw new Error('Duplicate CSV column ' + name + '.');
    }
    const used = new Set();
    for (const row of records) {
      const [rawId, title, ...fields] = indices.map(index => row[index]?.trim() ?? '');
      const id = letterboxd && rawId.startsWith('https://')
        ? rawId.slice('https://'.length).replace(/^www\./, '').replace(/\/$/, '') : rawId;
      const type = imdb ? fields[0].toLowerCase() : '';
      if (imdb && !titleTypes.has(type)) {
        result.wrongType++;
        continue;
      }
      const date = sourceDate(fields[imdb ? 1 : 0]);
      if (!date) {
        result.missingDate++;
        continue;
      }
      const releaseDate = lens === 'origin' ? sourceDate(row[releaseIndex]?.trim() ?? '') : null;
      if (lens === 'origin' && !releaseDate) {
        result.missingDate++;
        continue;
      }
      if (Number((releaseDate ?? date).slice(0, 4)) !== year) {
        result.outsideYear++;
        continue;
      }
      const rawRating = fields[imdb ? 2 : 1];
      const rating = !imdb && (rawRating === '' || rawRating === '0') ? null : Number(rawRating);
      if (!title || !validOrigin(provider, id, rating) || (imdb && rating === null)) {
        result.invalid++;
        continue;
      }
      if (used.has(id)) {
        result.repeated++;
        continue;
      }
      used.add(id);
      const origin = Number(releaseDate?.slice(0, 4) ?? row[originIndex]?.trim());
      const dates = {};
      for (const [field, name] of Object.entries(dateColumns)) {
        const value = sourceDate(row[names.indexOf(name)]?.trim() ?? '');
        if (value) dates[field] = value;
      }
      result.rows.push({
        ...(directors >= 0 && row[directors]?.trim() ? { credit: row[directors].trim() } : {}),
        title, originYear: Number.isInteger(origin) && origin >= 1900 && origin <= 9999 ? origin : null,
        mediaOrigin: { provider, id, date, rating, ...dates },
      });
    }
    return result;
  }

  // A Films export is evidence for existing movies only. Its header may follow a title block.
  function filmRatings(text) {
    const rows = csvRows(text);
    const start = rows.slice(0, 5).findIndex(row => row.includes('IMDb date rated') && row.includes('Letterboxd date rated'));
    if (start < 0) return null;
    const header = rows[start];
    const columns = ['Title', 'Release year', 'IMDb ID', 'IMDb / 10', 'IMDb date rated',
      'Letterboxd URL', 'Letterboxd / 5', 'Letterboxd date rated', 'Last watched (Letterboxd)'];
    const indices = columns.map(name => {
      const index = header.indexOf(name);
      if (index < 0 || index !== header.lastIndexOf(name)) throw new Error('Expected one Films column named ' + name + '.');
      return index;
    });
    return rows.slice(start + 1).map(row => {
      const [title, year, imdb, score, rated, url, stars, date, watched] = indices.map(i => row[i]?.trim() ?? '');
      const sources = [];
      if (validOrigin('imdb', imdb, Number(score)) && sourceDate(rated)) {
        sources.push({ provider: 'imdb', id: imdb, rating: Number(score), date: sourceDate(rated) });
      }
      const id = url.replace(/^https:\/\/(?:www\.)?/, '').replace(/\/$/, '');
      if (validOrigin('letterboxd', id, Number(stars)) && sourceDate(date)) {
        sources.push({ provider: 'letterboxd', id, rating: Number(stars), date: sourceDate(watched), ratedDate: sourceDate(date) });
      }
      return { title, originYear: Number(year), sources };
    });
  }

  return { candidates, configuration, csvRows, sourceDate, validOrigin, filmRatings };
})();

if (typeof module === 'object') module.exports = MediaImport;
