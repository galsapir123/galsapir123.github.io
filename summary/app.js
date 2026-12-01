import { STORAGE_KEY, MAX_RECORDS, todayISO, validDate, shiftMonth, monthName, displayDate, money, parsePrice, monthRecords, total, csvFor, shootLabel, propertyLabel } from './model.js?v=3';
import { emptyJournal, decodeJournal, validateJournal, mergeJournals, customerName, normalizedName, MAX_CUSTOMERS, filenameLabel } from './journal.js?v=3';
import { createReport } from './report.js?v=3';

const $ = id => document.getElementById(id);
let records = [];
let customers = emptyJournal().customers;
let selectedCustomer = customers[0].id;
let customerDialogId = null;
let lastCommitError = '';
const CUSTOMER_PREFERENCE = 'shoots-active-customer';
let selectedMonth = todayISO().slice(0, 7);
let lastToday = todayISO();
let editingId = null;
let automaticDate = true;
let readOnly = false;
let reportFiles = [];
let reportURLs = [];
let reportGeneration = 0;
let reportContext = null;
let reportRecipient = '';
let toastTimer;

function notify(message) {
  clearTimeout(toastTimer);
  $('toast').textContent = message;
  $('toast').hidden = false;
  toastTimer = setTimeout(() => { $('toast').hidden = true; }, 4500);
}

function readJournal() {
  const raw = localStorage.getItem(STORAGE_KEY);
  return raw === null ? emptyJournal() : decodeJournal(raw);
}

function applyJournal(journal) {
  records = journal.records;
  customers = journal.customers;
  if (!customers.some(customer => customer.id === selectedCustomer)) selectedCustomer = customers[0].id;
}

function activeCustomer() {
  return customers.find(customer => customer.id === selectedCustomer);
}

function selectedRecords() {
  return monthRecords(records, selectedMonth, selectedCustomer);
}

function storageFailure(error) {
  readOnly = true;
  $('storage-error').hidden = false;
  $('storage-error').textContent = 'לא ניתן לקרוא את השמירה בדפדפן. כדי לשמור על הנתונים, השינויים נעצרו. בדוק שהדפדפן מאפשר שמירה ורענן את העמוד. ' + error.message;
  $('save-status').lastElementChild.textContent = 'השמירה אינה זמינה';
  $('submit-shoot').disabled = true;
  $('backup-import').disabled = true;
  $('add-customer').disabled = true;
  $('rename-customer').disabled = true;
}

// Re-read before each write so another open tab's changes are preserved.
function commit(transform) {
  if (readOnly) return false;
  lastCommitError = '';
  try {
    const next = validateJournal(transform(readJournal()));
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    applyJournal(next);
    render();
    return true;
  } catch (error) {
    lastCommitError = error.name === 'QuotaExceededError' ? 'אין מספיק מקום לשמירה. הורד גיבוי ופנה מקום בדפדפן. השינויים לא נשמרו.' : error.message;
    notify(lastCommitError);
    return false;
  }
}

function iconButton(icon, label, action, id) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = `icon-button ${action}`;
  button.setAttribute('aria-label', label);
  button.title = label;
  button.dataset.action = action;
  button.dataset.id = id;
  button.disabled = readOnly;
  button.innerHTML = `<svg aria-hidden="true"><use href="#i-${icon}"/></svg>`;
  return button;
}

function render() {
  const monthly = selectedRecords();
  renderCustomers();
  const query = $('address-search').value.trim().toLocaleLowerCase('he-IL');
  const shown = monthly.filter(record => record.address.toLocaleLowerCase('he-IL').includes(query));
  $('month-label').textContent = monthName(selectedMonth);
  $('month-input').value = selectedMonth;
  $('current-month').hidden = selectedMonth === todayISO().slice(0, 7);
  $('previous-month').disabled = selectedMonth === '1900-01';
  $('next-month').disabled = selectedMonth === '9999-12';
  $('shoot-count').textContent = monthly.length;
  $('total-amount').textContent = money(total(monthly));
  $('table-total').textContent = money(total(monthly));
  $('table-title').textContent = `${activeCustomer().name} · ${monthName(selectedMonth)}`;
  $('table-count').textContent = propertyLabel(monthly.length);
  $('csv-export').disabled = monthly.length === 0;
  $('report-export').disabled = monthly.length === 0;
  const fragment = document.createDocumentFragment();
  for (const record of shown) {
    const row = document.createElement('tr');
    const dateCell = document.createElement('td');
    dateCell.className = 'row-date';
    const time = document.createElement('time'); time.dateTime = record.date; time.textContent = displayDate(record.date); dateCell.append(time);
    const addressCell = document.createElement('td'); addressCell.className = 'row-address'; addressCell.textContent = record.address;
    const priceCell = document.createElement('td'); priceCell.className = 'money'; priceCell.textContent = money(record.agorot);
    const actions = document.createElement('td');
    const group = document.createElement('div'); group.className = 'row-actions';
    group.append(iconButton('edit', `עריכת ${record.address}`, 'edit', record.id), iconButton('trash', `מחיקת ${record.address}`, 'delete', record.id));
    actions.append(group); row.append(dateCell, addressCell, priceCell, actions); fragment.append(row);
  }
  $('shoot-rows').replaceChildren(fragment);
  $('empty-state').hidden = shown.length > 0;
  $('empty-state').querySelector('h3').textContent = query ? 'לא נמצאו צילומים לכתובת הזו' : 'חודש חדש, צילומים חדשים';
  $('empty-state').querySelector('p').textContent = query ? 'נסה כתובת אחרת או נקה את החיפוש.' : `הוסף צילום עבור ${activeCustomer().name} והסיכום יתעדכן כאן.`;
  $('focus-address').hidden = Boolean(query);
  $('search-note').hidden = !query;
  $('search-note').textContent = `מוצגים ${shown.length} מתוך ${monthly.length} צילומים. הסכום והייצוא כוללים את כל צילומי הלקוח בחודש הזה.`;
}

function renderCustomers() {
  const tabs = document.createDocumentFragment();
  customers.forEach((customer, index) => {
    const selected = customer.id === selectedCustomer;
    const tab = document.createElement('button');
    tab.type = 'button';
    tab.className = 'customer-tab';
    tab.id = `customer-tab-${index}`;
    tab.dataset.customerId = customer.id;
    tab.setAttribute('role', 'tab');
    tab.setAttribute('aria-selected', String(selected));
    tab.setAttribute('aria-controls', 'customer-workspace');
    tab.tabIndex = selected ? 0 : -1;
    const name = document.createElement('span'); name.textContent = customer.name;
    const count = document.createElement('span'); count.className = 'customer-tab-count';
    count.textContent = monthRecords(records, selectedMonth, customer.id).length;
    count.setAttribute('aria-hidden', 'true');
    tab.append(name, count); tabs.append(tab);
    if (selected) $('customer-workspace').setAttribute('aria-labelledby', tab.id);
  });
  $('customer-tabs').replaceChildren(tabs);
  $('customer-context').textContent = `מציג צילומים עבור ${activeCustomer().name}`;
  if (!editingId) $('form-tag').textContent = `עבור ${activeCustomer().name}`;
  $('add-customer').disabled = readOnly || customers.length >= MAX_CUSTOMERS;
}

function selectCustomer(id) {
  if (!customers.some(customer => customer.id === id)) return;
  if (selectedCustomer !== id) {
    selectedCustomer = id;
    resetForm();
    $('shoot-price').value = '';
    $('address-search').value = '';
  }
  try { localStorage.setItem(CUSTOMER_PREFERENCE, id); } catch { /* Selecting a tab can still work without saving the preference. */ }
  render();
}

function openCustomerDialog(rename = false) {
  if (readOnly) return;
  customerDialogId = rename ? selectedCustomer : null;
  $('customer-dialog-title').textContent = rename ? 'שינוי שם הלקוח' : 'לקוח חדש';
  $('customer-name').value = rename ? activeCustomer().name : '';
  $('customer-error').hidden = true;
  $('customer-dialog').showModal();
  $('customer-name').focus();
  $('customer-name').select();
}

function changeMonth(month) {
  if (!/^\d{4}-\d{2}$/.test(month) || !validDate(month + '-01')) return;
  selectedMonth = month;
  $('address-search').value = '';
  render();
}

function refreshDate() {
  const today = todayISO();
  $('today-label').textContent = `היום: ${displayDate(today)}`;
  if (automaticDate && !editingId) $('shoot-date').value = today;
  if (today !== lastToday) {
    if (selectedMonth === lastToday.slice(0, 7)) changeMonth(today.slice(0, 7));
    lastToday = today;
  }
}

function updateDateHint() {
  $('auto-date').hidden = !automaticDate || Boolean(editingId);
  $('reset-date').hidden = automaticDate || Boolean(editingId);
  $('date-hint').textContent = editingId ? 'שינוי התאריך יעביר את הצילום לחודש המתאים.' : automaticDate ? 'התאריך מתעדכן אוטומטית. אפשר לשנות אותו.' : 'תאריך ידני. הצילום יתווסף לחודש של התאריך שבחרת.';
}

function resetForm() {
  const lastPrice = $('shoot-price').value;
  $('shoot-form').reset();
  $('shoot-price').value = lastPrice;
  editingId = null; automaticDate = true;
  $('form-title').textContent = 'הוספת צילום'; $('form-tag').textContent = `עבור ${activeCustomer().name}`;
  $('submit-shoot').querySelector('span').textContent = 'הוסף צילום';
  $('cancel-edit').hidden = true;
  $('edit-customer-field').hidden = true;
  refreshDate(); updateDateHint();
}

function editRecord(record) {
  editingId = record.id; automaticDate = false;
  $('shoot-date').value = record.date;
  $('shoot-address').value = record.address;
  $('shoot-price').value = (record.agorot / 100).toFixed(2);
  $('form-title').textContent = 'עריכת צילום'; $('form-tag').textContent = 'מצב עריכה';
  $('submit-shoot').querySelector('span').textContent = 'שמירת שינויים';
  $('cancel-edit').hidden = false;
  $('edit-customer').replaceChildren(...customers.map(customer => {
    const option = document.createElement('option'); option.value = customer.id; option.textContent = customer.name;
    return option;
  }));
  $('edit-customer').value = record.customerId;
  $('edit-customer-field').hidden = false;
  updateDateHint(); $('shoot-address').focus();
  $('shoot-form').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'center' });
}

function confirmAction(title, description, label = 'אישור') {
  $('confirm-title').textContent = title;
  $('confirm-description').textContent = description;
  $('confirm-ok').textContent = label;
  const dialog = $('confirm-dialog');
  dialog.returnValue = '';
  dialog.showModal();
  $('confirm-cancel').focus();
  return new Promise(resolve => dialog.addEventListener('close', () => resolve(dialog.returnValue === 'ok'), { once: true }));
}

function download(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a'); link.href = url; link.download = filename;
  document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

function clearReport() {
  reportGeneration++;
  reportURLs.forEach(url => URL.revokeObjectURL(url));
  reportURLs = []; reportFiles = [];
  $('report-preview').replaceChildren(); $('report-downloads').replaceChildren();
  $('share-report').disabled = true;
}

function openReport() {
  clearReport();
  const month = selectedMonth;
  const monthly = selectedRecords();
  reportContext = { month, monthly };
  $('report-title').textContent = 'הכנת סיכום לשיתוף';
  $('report-description').textContent = `${activeCustomer().name} · ${monthName(month)} · ${shootLabel(monthly.length)} · ${money(total(monthly))}`;
  $('report-recipient').value = activeCustomer().name;
  $('report-preview').textContent = 'בחר למי הסיכום מיועד ולחץ על ״הכנת התמונה״.';
  $('share-help').textContent = 'לאחר הכנת התמונה אפשר לשתף אותה או להוריד אותה.';
  $('report-dialog').showModal();
  $('report-recipient').focus();
}

async function generateReport(event) {
  event.preventDefault();
  if (!reportContext) return;
  clearReport();
  const generation = reportGeneration;
  const { month, monthly } = reportContext;
  reportRecipient = $('report-recipient').value.trim().replace(/\s+/g, ' ');
  $('report-title').textContent = 'מכינים את הסיכום…';
  $('report-preview').textContent = 'מכינים את תמונת הסיכום…';
  $('share-help').textContent = 'התמונה תהיה מוכנה בעוד רגע.';
  try {
    const files = await createReport(monthly, month, reportRecipient);
    if (generation !== reportGeneration) return;
    reportFiles = files;
    $('report-title').textContent = 'הסיכום שלך מוכן לשיתוף';
    $('report-preview').replaceChildren();
    files.forEach((file, index) => {
      const url = URL.createObjectURL(file); reportURLs.push(url);
      const image = document.createElement('img'); image.src = url; image.alt = `סיכום ${monthName(month)}, עמוד ${index + 1} מתוך ${files.length}`;
      $('report-preview').append(image);
      const link = document.createElement('a'); link.href = url; link.download = file.name;
      link.textContent = files.length > 1 ? `הורדת תמונה ${index + 1}` : 'הורדת התמונה';
      $('report-downloads').append(link);
    });
    const canShare = Boolean(navigator.share && navigator.canShare?.({ files }));
    $('share-report').disabled = !canShare;
    $('share-help').textContent = canShare
      ? `בחר בוואטסאפ בחלון השיתוף.${files.length > 1 ? ` הסיכום חולק ל־${files.length} תמונות כדי לשמור על קריאות.` : ''} אפשר גם להוריד את התמונה ולצרף אותה לשיחה.`
      : 'הדפדפן הזה אינו תומך בשיתוף תמונות ישירות. הורד את התמונה וצרף אותה לשיחה בוואטסאפ. בטלפון עם דפדפן תומך אפשר לשתף מכאן ישירות.';
  } catch (error) {
    if (generation === reportGeneration) $('report-preview').textContent = 'לא הצלחנו להכין את התמונה. נסה שוב. ' + error.message;
  }
}

$('shoot-form').addEventListener('submit', event => {
  event.preventDefault();
  if (automaticDate && !editingId) refreshDate();
  const address = $('shoot-address').value.trim();
  const date = $('shoot-date').value;
  if (!address || !validDate(date)) { notify('יש להזין כתובת ותאריך תקינים.'); return; }
  try {
    const id = editingId || crypto.randomUUID();
    const customerId = editingId ? $('edit-customer').value : selectedCustomer;
    const record = { id, address, date, agorot: parsePrice($('shoot-price').value), customerId };
    const wasEditing = Boolean(editingId);
    const saved = commit(journal => {
      const existing = journal.records;
      if (wasEditing && !existing.some(item => item.id === id)) throw new Error('הצילום נמחק בחלון אחר. אפשר להוסיף אותו כצילום חדש לאחר ביטול העריכה.');
      if (!wasEditing && existing.length >= MAX_RECORDS) throw new Error('הגעת למספר הרשומות המרבי. הורד גיבוי לפני המשך העבודה.');
      return { ...journal, records: wasEditing ? existing.map(item => item.id === id ? record : item) : [...existing, record] };
    });
    if (saved) { selectCustomer(customerId); changeMonth(date.slice(0, 7)); resetForm(); $('shoot-address').focus(); notify(wasEditing ? 'השינויים נשמרו' : 'הצילום נוסף ונשמר'); }
  } catch (error) { notify(error.message); }
});

$('add-customer').addEventListener('click', () => openCustomerDialog());
$('rename-customer').addEventListener('click', () => openCustomerDialog(true));
$('cancel-customer').addEventListener('click', () => $('customer-dialog').close());
$('customer-form').addEventListener('submit', event => {
  event.preventDefault();
  try {
    const name = customerName($('customer-name').value);
    const id = customerDialogId || crypto.randomUUID();
    const saved = commit(journal => {
      if (journal.customers.some(customer => customer.id !== id && normalizedName(customer.name) === normalizedName(name))) {
        throw new Error('כבר קיים לקוח בשם הזה.');
      }
      if (customerDialogId && !journal.customers.some(customer => customer.id === id)) throw new Error('הלקוח אינו קיים. רענן את הדף ונסה שוב.');
      return { ...journal, customers: customerDialogId
        ? journal.customers.map(customer => customer.id === id ? { ...customer, name } : customer)
        : [...journal.customers, { id, name }] };
    });
    if (!saved) throw new Error(lastCommitError || 'לא ניתן לשמור את הלקוח כרגע.');
    $('customer-dialog').close();
    selectCustomer(id);
    focusCustomerTab();
    notify(customerDialogId ? 'שם הלקוח עודכן' : 'הלקוח נוסף. אפשר להוסיף את הצילום הראשון שלו.');
  } catch (error) {
    $('customer-error').textContent = error.message;
    $('customer-error').hidden = false;
  }
});
function focusCustomerTab() {
  const tab = [...$('customer-tabs').children].find(button => button.dataset.customerId === selectedCustomer);
  tab?.focus();
  tab?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}
$('customer-tabs').addEventListener('click', event => {
  const tab = event.target.closest('[role="tab"]');
  if (tab) { selectCustomer(tab.dataset.customerId); focusCustomerTab(); }
});
$('customer-tabs').addEventListener('keydown', event => {
  const index = customers.findIndex(customer => customer.id === selectedCustomer);
  let next;
  if (event.key === 'ArrowLeft') next = (index + 1) % customers.length;
  if (event.key === 'ArrowRight') next = (index - 1 + customers.length) % customers.length;
  if (event.key === 'Home') next = 0;
  if (event.key === 'End') next = customers.length - 1;
  if (next === undefined) return;
  event.preventDefault(); selectCustomer(customers[next].id); focusCustomerTab();
});

$('shoot-date').addEventListener('change', () => { automaticDate = false; updateDateHint(); });
$('reset-date').addEventListener('click', () => { automaticDate = true; refreshDate(); updateDateHint(); });
$('cancel-edit').addEventListener('click', resetForm);
$('previous-month').addEventListener('click', () => changeMonth(shiftMonth(selectedMonth, -1)));
$('next-month').addEventListener('click', () => changeMonth(shiftMonth(selectedMonth, 1)));
$('current-month').addEventListener('click', () => changeMonth(todayISO().slice(0, 7)));
$('month-input').addEventListener('change', event => changeMonth(event.target.value));
$('address-search').addEventListener('input', render);
$('focus-address').addEventListener('click', () => $('shoot-address').focus());
$('shoot-rows').addEventListener('click', async event => {
  const button = event.target.closest('button[data-action]'); if (!button || readOnly) return;
  const record = records.find(item => item.id === button.dataset.id); if (!record) return;
  if (button.dataset.action === 'edit') { editRecord(record); return; }
  if (await confirmAction('למחוק את הצילום?', `${record.address} · ${displayDate(record.date)} · ${money(record.agorot)}`, 'מחיקת צילום')) {
    if (commit(journal => ({ ...journal, records: journal.records.filter(item => item.id !== record.id) }))) {
      if (editingId === record.id) resetForm(); notify('הצילום נמחק');
    }
  }
});
$('confirm-cancel').addEventListener('click', () => $('confirm-dialog').close('cancel'));
$('confirm-ok').addEventListener('click', () => $('confirm-dialog').close('ok'));
$('csv-export').addEventListener('click', () => download(new Blob([csvFor(selectedRecords())], { type: 'text/csv;charset=utf-8' }), `shoots-${filenameLabel(activeCustomer().name)}-${selectedMonth}.csv`));
$('report-export').addEventListener('click', openReport);
$('report-form').addEventListener('submit', generateReport);
$('report-recipient').addEventListener('input', () => {
  // Invalidate the previous image immediately when its recipient is changed.
  clearReport();
  $('report-title').textContent = 'הכנת סיכום לשיתוף';
  $('report-preview').textContent = 'לחץ על ״הכנת התמונה״ כדי לעדכן את השם בסיכום.';
  $('share-help').textContent = 'אפשר לשנות את שם הלקוח או להשאיר את השדה ריק.';
});
$('close-report').addEventListener('click', () => $('report-dialog').close());
$('report-dialog').addEventListener('close', () => { clearReport(); reportContext = null; });
$('share-report').addEventListener('click', async () => {
  // Files are prepared before the click so native sharing keeps its user activation.
  if (!reportFiles.length) return;
  try { await navigator.share({ files: reportFiles, title: reportRecipient ? `סיכום צילומים — ${reportRecipient}` : 'סיכום צילומים' }); }
  catch (error) { if (error.name !== 'AbortError') notify('השיתוף לא הושלם. אפשר להוריד את התמונה ולצרף אותה בוואטסאפ.'); }
});
$('backup-export').addEventListener('click', () => {
  try {
    const current = readJournal();
    download(new Blob([JSON.stringify({ ...current, exportedAt: new Date().toISOString() }, null, 2)], { type: 'application/json' }), `shoots-backup-${todayISO()}.json`);
    notify('קובץ הגיבוי כולל את כל הלקוחות וכל החודשים');
  } catch (error) { notify('הורדת הגיבוי נכשלה: ' + error.message); }
});
$('backup-import').addEventListener('click', () => $('backup-file').click());
$('backup-file').addEventListener('change', async event => {
  const file = event.target.files[0]; event.target.value = ''; if (!file) return;
  try {
    if (file.size > 10 * 1024 * 1024) throw new Error('קובץ הגיבוי גדול מדי.');
    const imported = decodeJournal(await file.text());
    if (!await confirmAction('לשחזר את הגיבוי?', `הקובץ מכיל ${imported.customers.length} לקוחות ו־${imported.records.length} צילומים. לקוחות עם אותו שם יאוחדו; צילומים שכבר קיימים יישארו כפי שהם.`, 'שחזור הגיבוי')) return;
    let added = 0;
    if (commit(current => {
      const next = mergeJournals(current, imported);
      added = next.records.length - current.records.length;
      return next;
    })) notify(`נוספו ${added} צילומים מהגיבוי`);
  } catch (error) { notify('לא ניתן לשחזר את הקובץ: ' + error.message); }
});
window.addEventListener('storage', event => {
  if (event.key !== STORAGE_KEY && event.key !== null) return;
  try { applyJournal(readJournal()); render(); } catch (error) { storageFailure(error); render(); }
});
document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshDate(); });
window.addEventListener('focus', refreshDate);
setInterval(refreshDate, 30000);

try {
  applyJournal(readJournal());
  const preference = localStorage.getItem(CUSTOMER_PREFERENCE);
  if (customers.some(customer => customer.id === preference)) selectedCustomer = preference;
  // Test write access without altering the actual journal.
  const probe = 'shoots-storage-probe'; localStorage.setItem(probe, '1'); localStorage.removeItem(probe);
} catch (error) { storageFailure(error); }
refreshDate(); updateDateHint(); render();
