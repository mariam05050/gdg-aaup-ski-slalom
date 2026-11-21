import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LEADERBOARD_KEY,
  createLeaderboard,
  normalizePlayerName,
  rankLeaderboard,
} from '../src/leaderboard.js';

class FakeStorage {
  constructor(seed = {}) {
    this.values = new Map(Object.entries(seed));
    this.setCalls = 0;
    this.removeCalls = [];
    this.clearCalls = 0;
    this.fail = '';
  }

  getItem(key) {
    if (this.fail === 'read') throw new Error('read denied');
    return this.values.has(key) ? this.values.get(key) : null;
  }

  setItem(key, value) {
    if (this.fail === 'write') throw new Error('quota');
    this.setCalls += 1;
    this.values.set(key, value);
  }

  removeItem(key) {
    if (this.fail === 'delete') throw new Error('delete denied');
    this.removeCalls.push(key);
    this.values.delete(key);
  }

  clear() {
    this.clearCalls += 1;
    this.values.clear();
  }
}

test('normalized names trim, collapse, compose Unicode, and compare case-insensitively', () => {
  assert.equal(normalizePlayerName('  A\u0301LICE   Skier  '), 'álice skier');
  assert.equal(normalizePlayerName('Álice Skier'), 'álice skier');
});

test('higher score wins; equal-score longer survival replaces; worse and duplicate attempts do not write', () => {
  const storage = new FakeStorage();
  let timestamp = 100;
  const board = createLeaderboard({ storage, now: () => timestamp++ });
  assert.equal(board.saveAttempt({ name: 'Alice', score: 100, activeMs: 10_000.4 }).status, 'saved');
  assert.equal(board.saveAttempt({ name: 'ALICE', score: 90, activeMs: 60_000 }).status, 'kept');
  assert.equal(storage.setCalls, 1);
  assert.equal(board.saveAttempt({ name: ' alice ', score: 100, activeMs: 10_001 }).status, 'updated');
  assert.equal(storage.setCalls, 2);
  const duplicate = board.saveAttempt({ name: 'Alice', score: 100, activeMs: 10_001 });
  assert.equal(duplicate.status, 'kept');
  assert.equal(storage.setCalls, 2);
  assert.deepEqual(board.load().entries.map(({ name, score, activeMs, savedAt }) => ({ name, score, activeMs, savedAt })), [
    { name: 'alice', score: 100, activeMs: 10_001, savedAt: 101 },
  ]);
});

test('exact score/survival ties share competition ranks and sort by timestamp then normalized name', () => {
  const ranked = rankLeaderboard([
    { name: 'D', normalizedName: 'd', score: 80, activeMs: 8_000, savedAt: 4 },
    { name: 'C', normalizedName: 'c', score: 90, activeMs: 7_000, savedAt: 3 },
    { name: 'B', normalizedName: 'b', score: 90, activeMs: 9_000, savedAt: 2 },
    { name: 'A', normalizedName: 'a', score: 90, activeMs: 9_000, savedAt: 1 },
    { name: 'E', normalizedName: 'e', score: 80, activeMs: 8_000, savedAt: 4 },
  ]);
  assert.deepEqual(ranked.map((entry) => [entry.name, entry.rank]), [
    ['A', 1], ['B', 1], ['C', 3], ['D', 4], ['E', 4],
  ]);
});

test('blank names and malformed result fields are rejected before storage writes', () => {
  const storage = new FakeStorage();
  const board = createLeaderboard({ storage, now: () => 1 });
  for (const result of [
    { name: '   ', score: 1, activeMs: 1 },
    { name: 'Valid', score: 1.5, activeMs: 1 },
    { name: 'Valid', score: 1, activeMs: '1' },
    { name: 'Valid', score: 1, activeMs: 60_001 },
  ]) assert.equal(board.saveAttempt(result).status, 'error');
  assert.equal(storage.setCalls, 0);
});

test('malformed or duplicate stored records are rejected instead of silently trusted', () => {
  for (const raw of [
    '{not json',
    '{}',
    JSON.stringify([{ name: 'A', normalizedName: 'a', score: -1, activeMs: 1, savedAt: 1 }]),
    JSON.stringify([
      { name: 'A', normalizedName: 'a', score: 1, activeMs: 1, savedAt: 1 },
      { name: 'a', normalizedName: 'a', score: 2, activeMs: 2, savedAt: 2 },
    ]),
  ]) {
    const board = createLeaderboard({ storage: new FakeStorage({ [LEADERBOARD_KEY]: raw }) });
    assert.equal(board.load().ok, false);
  }
});

test('read, write, and delete failures return accurate errors without throwing', () => {
  const readStorage = new FakeStorage();
  readStorage.fail = 'read';
  assert.equal(createLeaderboard({ storage: readStorage }).load().ok, false);

  const writeStorage = new FakeStorage();
  writeStorage.fail = 'write';
  const write = createLeaderboard({ storage: writeStorage, now: () => 1 })
    .saveAttempt({ name: 'Skier', score: 10, activeMs: 1000 });
  assert.equal(write.ok, false);
  assert.match(write.error, /write failed/u);

  const deleteStorage = new FakeStorage({ [LEADERBOARD_KEY]: '[]' });
  deleteStorage.fail = 'delete';
  const removed = createLeaderboard({ storage: deleteStorage }).clear();
  assert.equal(removed.ok, false);
  assert.match(removed.error, /delete failed/u);
});

test('clear removes only this game key and never calls storage.clear', () => {
  const storage = new FakeStorage({ [LEADERBOARD_KEY]: '[]', unrelated: 'keep me' });
  const result = createLeaderboard({ storage }).clear();
  assert.equal(result.ok, true);
  assert.deepEqual(storage.removeCalls, [LEADERBOARD_KEY]);
  assert.equal(storage.clearCalls, 0);
  assert.equal(storage.getItem('unrelated'), 'keep me');
});
