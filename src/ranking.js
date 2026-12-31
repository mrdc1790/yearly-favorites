'use strict';

const rankingModel = typeof module === 'object' ? require('./model.js') : BoardModel;

const Ranking = (() => {
  const ballotKind = 'yearly-favorites-ballot';
  const maxBallotBytes = 4_000_000;

  // Preview a single list. Never infer a personal score from a provider or rubric.
  function scoreOrder(board, lens, selected, thresholds = null) {
    const scores = new Map(board.picks.map(pick => [pick.id, pick.rating]));
    const list = board.lists[lens];
    const rows = rankingModel.orderedList(board, lens).filter(row => selected.has(row.id));
    if (rows.length !== selected.size || rows.some(row => !Number.isFinite(scores.get(row.id)))) {
      throw new Error('Select only scored picks from this list.');
    }
    if (board.format === 'tiers') {
      if (!Array.isArray(thresholds) || thresholds.length !== rankingModel.tiers.length - 1 ||
          thresholds.some((n, i) => !Number.isFinite(n) || n <= 0 || n > 10 || (i && n >= thresholds[i - 1]))) {
        throw new Error('Enter descending minimums for S through C, above 0 and at most 10.');
      }
      const tiers = new Map(rows.map(({ id }) => {
        const index = thresholds.findIndex(min => scores.get(id) >= min);
        return [id, rankingModel.tiers.at(index)];
      }));
      // Keep all manual ordering within tiers. Only change chosen tier labels.
      return list.map(row => tiers.has(row.id) ? { ...row, tier: tiers.get(row.id) } : row);
    }
    const waiting = rows.filter(row => row.tier === rankingModel.unranked);
    if (waiting.length && waiting.length !== rows.length) throw new Error('Review ranked and unranked cards separately.');
    rows.sort((a, b) => scores.get(b.id) - scores.get(a.id));
    if (waiting.length) {
      return list.filter(row => !selected.has(row.id)).concat(rows.map(row => ({ ...row, tier: 'A' })));
    }
    let next = 0;
    return list.map(row => selected.has(row.id) ? rows[next++] : row);
  }

  function neighborReview(ids, start = 0) {
    if (!Number.isInteger(start) || start < 0 || start >= ids.length - 1) throw new Error('Choose a pair inside the list.');
    const order = [...ids];
    const swaps = [];
    let position = start;
    function swap() {
      [order[position], order[position + 1]] = [order[position + 1], order[position]];
    }
    return {
      get position() { return position; },
      get pair() { return position + 1 < order.length ? order.slice(position, position + 2) : null; },
      get canUndo() { return swaps.length > 0; },
      decide(reverse) {
        if (!this.pair) return;
        if (reverse) swap();
        swaps.push(reverse);
        position++;
      },
      undo() {
        if (!swaps.length) return;
        position--;
        if (swaps.pop()) swap();
      },
      result() { return [...order]; },
    };
  }

  function faceOff(ids) {
    const ordered = ids.slice(0, 1);
    const history = [];
    let low = 0;
    let high = ordered.length;
    const middle = () => Math.floor((low + high) / 2);
    return {
      get pair() {
        return ordered.length < ids.length ? [ids[ordered.length], ordered[middle()]] : null;
      },
      get complete() { return ordered.length === ids.length; },
      get progress() { return ordered.length; },
      get canUndo() { return history.length > 0; },
      choose(challengerWins) {
        if (this.complete) return;
        history.push({ low, high, size: ordered.length });
        if (challengerWins) high = middle();
        else low = middle() + 1;
        if (low === high) {
          ordered.splice(low, 0, ids[ordered.length]);
          low = 0;
          high = ordered.length;
        }
      },
      undo() {
        const previous = history.pop();
        if (!previous) return;
        if (previous.size < ordered.length) ordered.splice(ordered.indexOf(ids[previous.size]), 1);
        ({ low, high } = previous);
      },
      result() { return [...ordered]; },
    };
  }

  function ballot(page, name) {
    const lists = [];
    for (const board of page?.boards ?? []) {
      const picks = new Map(board.picks.map(pick => [pick.id, pick]));
      for (const lens of rankingModel.lenses(board, page.year)) {
        const entries = rankingModel.orderedList(board, lens).filter(item => item.tier !== rankingModel.unranked).map(({ id, tier }) => {
          const pick = picks.get(id);
          return { title: pick.title, credit: pick.credit ?? '', context: pick.context ?? '', tier: board.format === 'tiers' ? tier : null };
        }).filter(pick => pick.title.trim());
        if (entries.length) lists.push({ board: board.name, lens, entries });
      }
    }
    return { kind: ballotKind, schemaVersion: 1, year: page?.year ?? null, name, lists };
  }

  function writeBallot(data) {
    const text = JSON.stringify(data, null, 2) + '\n';
    if (new TextEncoder().encode(text).length > maxBallotBytes) {
      throw new Error('This ballot exceeds 4 MB. Choose fewer lists and try again.');
    }
    readBallot(text);
    return text;
  }

  function readBallot(text) {
    const data = JSON.parse(text);
    const validText = (value, limit) => typeof value === 'string' && value.length <= limit;
    const validEntry = item => validText(item?.title, 2000) && item.title.trim() &&
      validText(item.credit, 2000) && validText(item.context, 2000) &&
      (item.tier === null || rankingModel.tiers.includes(item.tier));
    const validList = list => validText(list?.board, 500) && list.board.trim() &&
      ['experienced', 'origin'].includes(list.lens) && Array.isArray(list.entries) && list.entries.length &&
      list.entries.length <= 5000 && list.entries.every(validEntry);
    if (data?.kind !== ballotKind || data.schemaVersion !== 1 ||
      !(data.year === null || rankingModel.validYear(data.year)) || !validText(data.name, 80) ||
      !Array.isArray(data.lists) || !data.lists.length || data.lists.length > 300 || !data.lists.every(validList) ||
      new Set(data.lists.map(listKey)).size !== data.lists.length) {
      throw new Error('Choose a valid Yearly Favorites ballot exported from Share ballot.');
    }
    return data;
  }

  function listKey(list) {
    return JSON.stringify([rankingModel.key(list.board), list.lens]);
  }

  function comparisonCopy(ballot, omitCredit, omitContext) {
    if (!omitCredit && !omitContext) return ballot;
    return { ...ballot, lists: ballot.lists.map(list => ({
      ...list, entries: list.entries.map(entry => ({
        ...entry, credit: omitCredit ? '' : entry.credit, context: omitContext ? '' : entry.context,
      })),
    })) };
  }

  function ranksByEntry(list) {
    const ranks = new Map();
    for (const [index, pick] of (list?.entries ?? []).entries()) {
      const key = JSON.stringify([pick.title, pick.credit, pick.context].map(rankingModel.key));
      if (ranks.has(key)) ranks.get(key).repeated = true;
      else ranks.set(key, { index, pick });
    }
    return ranks;
  }

  function compare(own, friend) {
    const other = new Map(friend.lists.map(list => [listKey(list), list]));
    const yours = new Map(own.lists.map(list => [listKey(list), list]));
    return [...new Set([...yours.keys(), ...other.keys()])].map(key => {
      const left = yours.get(key);
      const right = other.get(key);
      const rightRanks = ranksByEntry(right);
      const overlap = [];
      const ambiguous = [];
      for (const [key, { index, pick, repeated }] of ranksByEntry(left)) {
        const match = rightRanks.get(key);
        if (!match) continue;
        if (repeated || match.repeated) {
          ambiguous.push(pick);
          continue;
        }
        overlap.push({ pick, yours: pick.tier ?? index + 1, theirs: match.pick.tier ?? match.index + 1,
          total: index + match.index });
      }
      overlap.sort((first, second) => first.total - second.total);
      return { left, right, overlap, ambiguous };
    });
  }

  function agreement(overlap) {
    if (!overlap.length) return null;
    const ranked = overlap.every(item => Number.isInteger(item.yours) && Number.isInteger(item.theirs));
    const tiers = overlap.every(item => typeof item.yours === 'string' && typeof item.theirs === 'string');
    if (!ranked && !tiers) return null;
    const value = rank => tiers ? rankingModel.tiers.indexOf(rank) : rank;
    const gaps = overlap.map(item => ({ ...item, gap: Math.abs(value(item.yours) - value(item.theirs)) }));
    const exact = gaps.filter(item => item.gap === 0).length;
    gaps.sort((a, b) => b.gap - a.gap);
    return { exact, unit: tiers ? 'tier' : 'position', gaps };
  }

  function groupResults(ballots, allowPartial = false) {
    if (ballots.length < 2 || ballots.some(ballot => ballot.year !== ballots[0].year)) {
      throw new Error('Choose at least two ballots from the same year or all-time scope.');
    }
    const lists = ballots.map(ballot => new Map(ballot.lists.map(list => [listKey(list), list])));
    const results = [];
    for (const [key, first] of lists[0]) {
      const common = lists.map(byName => byName.get(key));
      if (common.some(list => !list)) continue;
      const ranked = common.every(list => list.entries.every(item => item.tier === null));
      const tiered = common.every(list => list.entries.every(item => item.tier !== null));
      if (!ranked && !tiered) {
        results.push({ first, incompatible: true });
        continue;
      }
      const maps = common.map(ranksByEntry);
      const standings = [];
      let uncertain = 0;
      const candidates = allowPartial ? new Map(maps.flatMap(map => [...map])) : maps[0];
      for (const [identity, entry] of candidates) {
        const matches = maps.map(map => map.get(identity));
        const count = matches.filter(Boolean).length;
        if (count < (allowPartial ? 2 : ballots.length)) continue;
        if (matches.some(item => item?.repeated)) {
          uncertain++;
          continue;
        }
        const votes = matches.map(item => !item ? null : ranked ? item.index + 1 : item.pick.tier);
        const sum = votes.filter(vote => vote !== null).reduce((total, vote) => total + (ranked ? vote : rankingModel.tiers.indexOf(vote)), 0);
        standings.push({ pick: entry.pick, votes, sum, count });
      }
      const byMean = (a, b) => a.sum * b.count - b.sum * a.count;
      standings.sort(byMean);
      let rank = 0;
      for (const [index, item] of standings.entries()) {
        if (!index || byMean(standings[index - 1], item) !== 0) rank = index + 1;
        item.rank = rank;
      }
      results.push({ first, ranked, standings, uncertain });
    }
    return results;
  }

  function compareYears(current, previous, lens) {
    function index(board) {
      const picks = new Map(board.picks.map(pick => [pick.id, pick]));
      const groups = new Map();
      let position = 0;
      for (const item of rankingModel.orderedList(board, lens)) {
        if (item.tier === rankingModel.unranked) continue;
        const pick = picks.get(item.id);
        const key = rankingModel.pickKey(pick);
        const rank = board.format === 'tiers' ? item.tier : '#' + (++position);
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push({ pick, rank });
      }
      return groups;
    }
    const now = index(current);
    const then = index(previous);
    const result = { shared: [], currentOnly: [], previousOnly: [], uncertain: [] };
    for (const key of new Set([...now.keys(), ...then.keys()])) {
      const left = now.get(key) ?? [];
      const right = then.get(key) ?? [];
      if (!right.length) result.currentOnly.push(...left);
      else if (!left.length) result.previousOnly.push(...right);
      else if (left.length !== 1 || right.length !== 1) result.uncertain.push(left[0].pick);
      else {
        const a = left[0].pick;
        const b = right[0].pick;
        const sourceConflict = rankingModel.sourceConflict(a, b);
        const albumConflict = a.spotify?.album && b.spotify?.album && a.spotify.album !== b.spotify.album;
        if (sourceConflict || albumConflict || a.originYear !== b.originYear) {
          result.uncertain.push(a);
        } else {
          const currentRank = left[0].rank;
          const previousRank = right[0].rank;
          const position = rank => current.format === 'tiers' ? rankingModel.tiers.indexOf(rank) : Number(rank.slice(1));
          const movement = current.format === previous.format ? position(previousRank) - position(currentRank) : null;
          result.shared.push({ pick: a, current: currentRank, previous: previousRank, movement });
        }
      }
    }
    return result;
  }

  return { comparisonCopy, neighborReview, scoreOrder, groupResults, agreement, compareYears, faceOff, ballot, writeBallot, readBallot, maxBallotBytes, compare };
})();

if (typeof module === 'object') module.exports = Ranking;
