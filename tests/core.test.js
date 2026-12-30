import test from 'node:test';
import assert from 'node:assert/strict';
import { num, fabricTotals, progress, stamp, mergeRemote, mergeImport, validRecord, checkNumber, cutLength } from '../core.js';

test('decimal comma and junk', () => {
  assert.equal(num('1,5'), 1.5);
  assert.equal(num(' 2.25 '), 2.25);
  assert.equal(num(''), null);
  assert.equal(num('1,5 m'), null);
});
test('fabric totals, width missing marks them as partial', () => {
  const t = fabricTotals([{ length: '2', width: '150' }, { length: '1,5' }]);
  assert.deepEqual(t, { m: 3.5, m2: 3, partial: true });
});
test('progress ignores empty tasks', () => {
  assert.equal(progress([{ text: 'a', done: true }, { text: 'b' }, { text: ' ' }]), 50);
  assert.equal(progress([]), null);
});
test('a local edit is newer than what it edits, even with a slow clock', () => {
  assert.equal(stamp({ updatedAt: 5000 }, 10), 5001);
});

const r = (updatedAt, extra) => ({ id: 'a', type: 'note', updatedAt, ...extra });
test('newer cloud record wins, newer local record stays', () => {
  assert.equal(mergeRemote(r(1, { dirty: 1 }), r(2)).updatedAt, 2);
  assert.equal(mergeRemote(r(3, { dirty: 1 }), r(2)), null);
  assert.equal(mergeRemote(r(2, { dirty: 0 }), r(2)), null);
});
test('empty device takes everything; a deletion travels to the second device', () => {
  assert.equal(mergeRemote(undefined, r(1)).dirty, 0);
  assert.equal(mergeRemote(r(1, { dirty: 0 }), r(2, { deleted: true })).deleted, true);
});
test('restoring a backup brings back deleted items but never overwrites newer ones', () => {
  const back = mergeImport(r(9, { deleted: true }), r(2, { name: 'x' }), 100);
  assert.equal(back.name, 'x'); assert.equal(back.updatedAt, 100); assert.equal(back.dirty, 1);
  assert.equal(mergeImport(r(9), r(2)), null);
  assert.equal(mergeImport(undefined, r(2)).dirty, 1);
});
test('broken records are refused', () => {
  assert.equal(validRecord(r(1)), true);
  assert.equal(validRecord({ id: '<x>', type: 'note', updatedAt: 1 }), false);
  assert.equal(validRecord({ id: 'a', type: 'note' }), false);
});

test('number fields: empty and 0 length are fine, negatives and text are not', () => {
  assert.deepEqual(checkNumber('', { high: 50 }), {});
  assert.deepEqual(checkNumber('0', { high: 50 }), {});
  assert.deepEqual(checkNumber('1,5', { high: 50 }), {});
  assert.ok(checkNumber('-3').error);
  assert.ok(checkNumber('abc').error);
  assert.ok(checkNumber('0', { positive: true }).error);
  assert.ok(checkNumber('150', { high: 50 }).unusual);
  assert.ok(checkNumber('1.5', { positive: true, low: 20 }).unusual);
});

test('cutting fabric', () => {
  assert.equal(cutLength('2.8', '0.4'), '2.4');
  assert.equal(cutLength('2,8', '2,8'), '0');
  assert.equal(cutLength('1', '1.2'), null);
  assert.equal(cutLength('1', '0'), null);
  assert.equal(cutLength('', '1'), null);
});
