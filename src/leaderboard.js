import { cleanPlayerName, validatePlayerName } from './playerName.js';

export const LEADERBOARD_KEY = 'gdg-aaup:ski-slalom:leaderboard:v1';
const MAX_ACTIVE_MS = 60_000;

export function normalizePlayerName(value) {
  return cleanPlayerName(String(value)).toLowerCase();
}

function validInteger(value, maximum = Number.MAX_SAFE_INTEGER) {
  return Number.isSafeInteger(value) && value >= 0 && value <= maximum;
}

export function isLeaderboardEntry(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const checked = validatePlayerName(typeof value.name === 'string' ? value.name : '');
  return !checked.error
    && value.name === checked.name
    && value.normalizedName === normalizePlayerName(value.name)
    && validInteger(value.score)
    && validInteger(value.activeMs, MAX_ACTIVE_MS)
    && validInteger(value.savedAt);
}

function compareText(left, right) {
  return left < right ? -1 : left > right ? 1 : 0;
}

export function sortLeaderboard(entries) {
  return [...entries].sort((left, right) => right.score - left.score
    || right.activeMs - left.activeMs
    || left.savedAt - right.savedAt
    || compareText(left.normalizedName, right.normalizedName));
}

export function rankLeaderboard(entries) {
  return sortLeaderboard(entries).map((entry, index, sorted) => {
    const previous = sorted[index - 1];
    const rank = previous && previous.score === entry.score && previous.activeMs === entry.activeMs
      ? sorted[index - 1].rank
      : index + 1;
    const ranked = { ...entry, rank };
    sorted[index] = ranked;
    return ranked;
  });
}

function validateStoredEntries(value) {
  if (!Array.isArray(value) || value.some((entry) => !isLeaderboardEntry(entry))) return false;
  return new Set(value.map((entry) => entry.normalizedName)).size === value.length;
}

function storageMessage(action) {
  return `Browser storage ${action} failed. Scores remain local and may be unavailable in private or restricted browsing.`;
}

export function createLeaderboard({ storage, now = () => Date.now() } = {}) {
  function getStorage() {
    const resolved = typeof storage === 'function' ? storage() : storage;
    if (!resolved) throw new Error('Storage unavailable');
    return resolved;
  }

  function load() {
    let raw;
    try {
      raw = getStorage().getItem(LEADERBOARD_KEY);
    } catch {
      return { ok: false, entries: [], error: storageMessage('read') };
    }
    if (raw === null) return { ok: true, entries: [], error: '' };
    try {
      const parsed = JSON.parse(raw);
      if (!validateStoredEntries(parsed)) throw new Error('Invalid leaderboard data');
      return { ok: true, entries: rankLeaderboard(parsed), error: '' };
    } catch {
      return { ok: false, entries: [], error: 'Saved leaderboard data is invalid. An organizer can clear only this game’s data and start again.' };
    }
  }

  function saveAttempt({ name, score, activeMs }) {
    const checked = validatePlayerName(typeof name === 'string' ? name : '');
    const roundedActiveMs = typeof activeMs === 'number' && Number.isFinite(activeMs) ? Math.round(activeMs) : NaN;
    if (checked.error || !validInteger(score) || !validInteger(roundedActiveMs, MAX_ACTIVE_MS)) {
      return { ok: false, status: 'error', entries: [], error: 'This completed result is invalid and was not saved.' };
    }
    const current = load();
    if (!current.ok) return { ...current, status: 'error' };
    const normalizedName = normalizePlayerName(checked.name);
    const existing = current.entries.find((entry) => entry.normalizedName === normalizedName);
    const improves = !existing || score > existing.score
      || (score === existing.score && roundedActiveMs > existing.activeMs);
    if (!improves) {
      return { ok: true, status: 'kept', entries: current.entries, error: '', entry: existing };
    }
    const currentTime = now();
    const savedAt = typeof currentTime === 'number' && Number.isFinite(currentTime) ? Math.round(currentTime) : NaN;
    if (!validInteger(savedAt)) {
      return { ok: false, status: 'error', entries: current.entries, error: 'The device clock produced an invalid save time. This result was not saved.' };
    }
    const entry = { name: checked.name, normalizedName, score, activeMs: roundedActiveMs, savedAt };
    const next = current.entries.filter((item) => item.normalizedName !== normalizedName);
    next.push(entry);
    const sorted = sortLeaderboard(next).map(({ rank: _rank, ...item }) => item);
    try {
      getStorage().setItem(LEADERBOARD_KEY, JSON.stringify(sorted));
    } catch {
      return { ok: false, status: 'error', entries: current.entries, error: storageMessage('write') };
    }
    return { ok: true, status: existing ? 'updated' : 'saved', entries: rankLeaderboard(sorted), error: '', entry };
  }

  function clear() {
    try {
      getStorage().removeItem(LEADERBOARD_KEY);
      return { ok: true, entries: [], error: '' };
    } catch {
      return { ok: false, entries: load().entries, error: storageMessage('delete') };
    }
  }

  return { load, saveAttempt, clear };
}
