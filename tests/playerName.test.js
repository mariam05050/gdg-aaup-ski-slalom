import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanPlayerName, validatePlayerName } from '../src/playerName.js';

test('names trim edges, collapse whitespace, and normalize Unicode', () => {
  assert.equal(cleanPlayerName('  Jose\u0301\t  أحمد  '), 'José أحمد');
  assert.equal(validatePlayerName('علی\u200cرضا').error, '');
});

test('empty and whitespace-only names cannot continue', () => {
  for (const value of ['', '   ', '\n\t']) assert.ok(validatePlayerName(value).error);
});

test('30 Unicode characters are allowed; 31 are rejected after cleanup', () => {
  assert.equal(validatePlayerName('  ' + '😀'.repeat(30) + '  ').error, '');
  assert.ok(validatePlayerName('😀'.repeat(31)).error);
  assert.ok(validatePlayerName('a\u0000b').error);
});
