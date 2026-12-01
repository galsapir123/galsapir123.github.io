import test from 'node:test';
import assert from 'node:assert/strict';
import { decodeJournal, validateJournal, mergeJournals, LEGACY_CUSTOMER_ID } from '../journal.js';
import { monthRecords, total } from '../model.js';

const row = { id: 'photo-a', date: '2026-12-01', address: 'הרצל 24', agorot: 50000 };
const customers = [{ id: 'a', name: 'עמיר' }, { id: 'b', name: 'לקוח נוסף' }];
const journal = { version: 2, customers, records: [
  { ...row, customerId: 'a' },
  { ...row, id: 'photo-b', agorot: 75000, customerId: 'b' },
] };

test('old saved records and backups migrate without losing dates, addresses or money', () => {
  const migrated = decodeJournal(JSON.stringify({ version: 1, records: [row] }));
  assert.equal(migrated.version, 2);
  assert.equal(migrated.customers[0].name, 'כללי');
  assert.deepEqual(migrated.records, [{ ...row, customerId: LEGACY_CUSTOMER_ID }]);
  assert.equal(total(migrated.records), 50000);
  assert.deepEqual(decodeJournal(JSON.stringify(migrated)), migrated);
});

test('same month and same address stay separate between customers in table and export data', () => {
  assert.equal(total(monthRecords(journal.records, '2026-12', 'a')), 50000);
  assert.equal(total(monthRecords(journal.records, '2026-12', 'b')), 75000);
  assert.deepEqual(monthRecords(journal.records, '2026-11', 'a'), []);
});

test('renaming a customer keeps all photos associated by ID', () => {
  const renamed = validateJournal({ ...journal, customers: [{ id: 'a', name: 'שם חדש' }, customers[1]] });
  assert.equal(monthRecords(renamed.records, '2026-12', 'a').length, 1);
  assert.equal(renamed.customers[0].name, 'שם חדש');
});

test('unknown customer references and ambiguous duplicate names cannot be saved', () => {
  assert.throws(() => validateJournal({ ...journal, records: [{ ...row, customerId: 'missing' }] }));
  assert.throws(() => validateJournal({ ...journal, customers: [{ id: 'a', name: 'עמיר' }, { id: 'b', name: '  עמיר  ' }] }));
  assert.throws(() => validateJournal({ ...journal, customers: [] }));
});

test('restoring all customers does not duplicate existing records or overwrite edits', () => {
  const imported = { ...journal, records: [...journal.records, { ...row, id: 'new', customerId: 'b' }] };
  const merged = mergeJournals(journal, imported);
  assert.equal(merged.customers.length, 2);
  assert.equal(merged.records.length, 3);
  assert.equal(merged.records.find(record => record.id === 'new').customerId, 'b');
});

test('matching customer names across devices remap records to the existing customer', () => {
  const imported = { version: 2, customers: [{ id: 'other-device', name: 'עמיר' }], records: [{ ...row, id: 'new', customerId: 'other-device' }] };
  const merged = mergeJournals(journal, imported);
  assert.equal(merged.customers.length, 2);
  assert.equal(merged.records.find(record => record.id === 'new').customerId, 'a');
});

test('colliding customer IDs with different names do not mix their photos', () => {
  const imported = { version: 2, customers: [{ id: 'a', name: 'עסק אחר' }], records: [{ ...row, id: 'new', customerId: 'a' }] };
  const merged = mergeJournals(journal, imported, () => 'new-customer');
  assert.equal(merged.records.find(record => record.id === 'new').customerId, 'new-customer');
  assert.equal(total(monthRecords(merged.records, '2026-12', 'a')), 50000);
});
