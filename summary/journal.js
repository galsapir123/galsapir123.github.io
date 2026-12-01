import { validateRecords, decodeBackup } from './model.js?v=3';

export const MAX_CUSTOMERS = 100;
export const LEGACY_CUSTOMER_ID = 'legacy-customer';

export function normalizedName(name) {
  return name.normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('he-IL');
}

export function customerName(value) {
  if (typeof value !== 'string' || !value.trim() || value.length > 80) {
    throw new Error('יש להזין שם לקוח באורך של עד 80 תווים.');
  }
  return value.trim().replace(/\s+/g, ' ');
}

export function emptyJournal() {
  return { version: 2, customers: [{ id: LEGACY_CUSTOMER_ID, name: 'כללי' }], records: [] };
}

export function validateJournal(data) {
  if (!data || data.version !== 2 || !Array.isArray(data.customers)
    || !data.customers.length || data.customers.length > MAX_CUSTOMERS) {
    throw new Error('מבנה יומן הלקוחות אינו תקין. אפשר לשמור עד 100 לקוחות.');
  }
  const ids = new Set();
  const names = new Set();
  const customers = data.customers.map(customer => {
    if (!customer || typeof customer.id !== 'string' || !customer.id || customer.id.length > 100 || ids.has(customer.id)) {
      throw new Error('נמצא מזהה לקוח לא תקין.');
    }
    const name = customerName(customer.name);
    const key = normalizedName(name);
    if (names.has(key)) throw new Error('כבר קיים לקוח בשם הזה.');
    ids.add(customer.id); names.add(key);
    return { id: customer.id, name };
  });
  const records = validateRecords(data.records);
  if (records.some(record => !ids.has(record.customerId))) {
    throw new Error('נמצא צילום המשויך ללקוח שאינו קיים. הנתונים לא שונו.');
  }
  return { version: 2, customers, records };
}

export function decodeJournal(text) {
  const data = JSON.parse(text);
  if (data?.version === 1) {
    const journal = emptyJournal();
    // Old entries have no customer. Preserve all of them under a neutral tab.
    journal.records = decodeBackup(text).map(record => ({ ...record, customerId: LEGACY_CUSTOMER_ID }));
    return validateJournal(journal);
  }
  return validateJournal(data);
}

export function mergeJournals(current, imported, newId = () => crypto.randomUUID()) {
  current = validateJournal(current);
  imported = validateJournal(imported);
  const customers = [...current.customers];
  const customerMap = new Map();
  for (const incoming of imported.customers) {
    // Match names across devices. An ID collision with a different name must not mix customers.
    const sameName = customers.find(customer => normalizedName(customer.name) === normalizedName(incoming.name));
    if (sameName) { customerMap.set(incoming.id, sameName.id); continue; }
    const id = customers.some(customer => customer.id === incoming.id) ? newId() : incoming.id;
    customers.push({ id, name: incoming.name });
    customerMap.set(incoming.id, id);
  }
  const ids = new Set(current.records.map(record => record.id));
  const fresh = imported.records.filter(record => !ids.has(record.id))
    .map(record => ({ ...record, customerId: customerMap.get(record.customerId) }));
  return validateJournal({ version: 2, customers, records: [...current.records, ...fresh] });
}

export function filenameLabel(name) {
  return name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-').trim().slice(0, 60);
}
