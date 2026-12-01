// Data and date helpers. Prices are stored as integer agorot to avoid rounding errors.
// Retain the original key so existing journals remain available after rebranding.
export const STORAGE_KEY = 'mondo-shoots-v1';
export const MAX_RECORDS = 10000;
export const MAX_PRICE = 1000000;

export function todayISO(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jerusalem', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now);
  const part = name => parts.find(item => item.type === name).value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}

export function validDate(value) {
  if (typeof value !== 'string' || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T12:00:00Z`);
  return value >= '1900-01-01' && !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}

export function shiftMonth(month, offset) {
  const [year, number] = month.split('-').map(Number);
  const next = new Date(Date.UTC(year, number - 1 + offset, 1));
  return next.toISOString().slice(0, 7);
}

export function monthName(month) {
  return new Intl.DateTimeFormat('he-IL', { month: 'long', year: 'numeric', timeZone: 'UTC' })
    .format(new Date(`${month}-01T12:00:00Z`));
}

export function displayDate(date) { return date.split('-').reverse().join('.'); }

export function money(agorot) {
  return '₪' + new Intl.NumberFormat('he-IL', {
    minimumFractionDigits: agorot % 100 ? 2 : 0, maximumFractionDigits: 2,
  }).format(agorot / 100);
}

export function parsePrice(value) {
  const text = String(value).trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(text) || Number(text) > MAX_PRICE) {
    throw new Error('יש להזין מחיר בין 0 ל־1,000,000 ₪, עם עד שתי ספרות אחרי הנקודה.');
  }
  return Math.round(Number(text) * 100);
}

export function validateRecords(records) {
  if (!Array.isArray(records) || records.length > MAX_RECORDS) throw new Error('מבנה קובץ הגיבוי אינו תקין.');
  const ids = new Set();
  return records.map(record => {
    if (!record || typeof record.id !== 'string' || !record.id || record.id.length > 100 || ids.has(record.id)
      || !validDate(record.date) || typeof record.address !== 'string' || !record.address.trim()
      || record.address.length > 200 || !Number.isSafeInteger(record.agorot)
      || record.agorot < 0 || record.agorot > MAX_PRICE * 100) {
      throw new Error('נמצאה רשומה לא תקינה. הנתונים הקיימים לא שונו.');
    }
    ids.add(record.id);
    const clean = { id: record.id, date: record.date, address: record.address.trim(), agorot: record.agorot };
    if (record.customerId !== undefined) {
      if (typeof record.customerId !== 'string' || !record.customerId || record.customerId.length > 100) {
        throw new Error('שיוך הלקוח בצילום אינו תקין.');
      }
      clean.customerId = record.customerId;
    }
    return clean;
  });
}

export function decodeBackup(text) {
  const data = JSON.parse(text);
  if (!data || data.version !== 1 || !Array.isArray(data.records)) throw new Error('זה אינו קובץ גיבוי נתמך של יומן הצילומים.');
  return validateRecords(data.records);
}

export function monthRecords(records, month, customerId) {
  return records.filter(record => record.date.slice(0, 7) === month && (customerId === undefined || record.customerId === customerId))
    .sort((a, b) => a.date.localeCompare(b.date));
}

export function shootLabel(count) { return count === 1 ? 'צילום אחד' : `${count} צילומים`; }
export function propertyLabel(count) { return count === 1 ? 'נכס אחד' : `${count} נכסים`; }

export function total(records) { return records.reduce((sum, record) => sum + record.agorot, 0); }

// A leading apostrophe prevents an address from being interpreted as a spreadsheet formula.
function csvCell(value) {
  let text = String(value);
  if (/^[\s\u200e\u200f]*[=+@\-\t\r]/u.test(text)) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}

export function csvFor(records) {
  const rows = [['תאריך', 'כתובת הנכס', 'מחיר בש״ח'],
    ...records.map(record => [displayDate(record.date), record.address, (record.agorot / 100).toFixed(2)]),
    ['סה״כ', '', (total(records) / 100).toFixed(2)]];
  return '\uFEFF' + rows.map(row => row.map(csvCell).join(',')).join('\r\n');
}
