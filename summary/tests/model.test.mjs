import test from 'node:test';
import assert from 'node:assert/strict';
import { todayISO, validDate, shiftMonth, parsePrice, monthRecords, total, csvFor, decodeBackup } from '../model.js';

const sample = [
  { id: 'a', date: '2026-12-01', address: 'הרצל 24, ראשון לציון', agorot: 50000 },
  { id: 'b', date: '2026-11-30', address: 'נובמבר', agorot: 45000 },
  { id: 'c', date: '2026-12-02', address: 'רוטשילד 18', agorot: 55050 },
];

test('Israeli calendar date changes at local midnight, not UTC midnight', () => {
  assert.equal(todayISO(new Date('2026-11-30T21:59:59Z')), '2026-11-30');
  assert.equal(todayISO(new Date('2026-11-30T22:00:00Z')), '2026-12-01');
  assert.equal(todayISO(new Date('2026-07-01T21:00:00Z')), '2026-07-02');
});

test('calendar validation and month navigation respect real dates and year boundaries', () => {
  assert.equal(validDate('2026-02-29'), false);
  assert.equal(validDate('2028-02-29'), true);
  assert.equal(validDate('2026-04-31'), false);
  assert.equal(validDate('2026-12-01'), true);
  assert.equal(validDate('1899-12-31'), false);
  assert.equal(shiftMonth('2026-12', 1), '2027-01');
  assert.equal(shiftMonth('2027-01', -1), '2026-12');
});

test('month totals use exact integer agorot and exclude other months', () => {
  const december = monthRecords(sample, '2026-12');
  assert.deepEqual(december.map(row => row.id), ['a', 'c']);
  assert.equal(total(december), 105050);
  assert.equal(parsePrice('0.10') + parsePrice('0.20'), 30);
  assert.equal(parsePrice('0'), 0);
  for (const value of ['', '-1', 'Infinity', '1e3', '0.001', '1000001']) assert.throws(() => parsePrice(value));
});

test('backup restore rejects invalid data before it can replace saved records', () => {
  assert.deepEqual(decodeBackup(JSON.stringify({ version: 1, records: sample })), sample);
  assert.throws(() => decodeBackup(JSON.stringify({ version: 2, records: sample })));
  assert.throws(() => decodeBackup(JSON.stringify({ version: 1, records: [sample[0], sample[0]] })));
  assert.throws(() => decodeBackup(JSON.stringify({ version: 1, records: [{ ...sample[0], date: '2026-02-30' }] })));
  assert.throws(() => decodeBackup(JSON.stringify({ version: 1, records: [{ ...sample[0], agorot: 12.5 }] })));
});

test('CSV preserves Hebrew and commas, includes cents, and escapes formulas', () => {
  const csv = csvFor([{ ...sample[0], address: '=HYPERLINK("bad")', agorot: 1050 }]);
  assert.ok(csv.startsWith('\uFEFF'));
  assert.ok(csv.includes('"\'=HYPERLINK(""bad"")"'));
  assert.ok(csv.includes('"10.50"'));
  assert.ok(csvFor([sample[0]]).includes('"הרצל 24, ראשון לציון"'));
});
