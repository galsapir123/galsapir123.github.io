import { STORAGE_KEY, MAX_RECORDS, todayISO, validDate, shiftMonth, monthName, displayDate, money, parsePrice, validateRecords, decodeBackup, monthRecords, total, csvFor, shootLabel, propertyLabel } from './model.js?v=2';
import { createReport } from './report.js?v=2';

const $ = id => document.getElementById(id);
let records = [];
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

function readRecords() {
  const raw = localStorage.getItem(STORAGE_KEY);
  return raw === null ? [] : decodeBackup(raw);
}

function storageFailure(error) {
  readOnly = true;
  $('storage-error').hidden = false;
  $('storage-error').textContent = 'לא ניתן לקרוא את השמירה בדפדפן. כדי לשמור על הנתונים, השינויים נעצרו. בדוק שהדפדפן מאפשר שמירה ורענן את העמוד. ' + error.message;
  $('save-status').lastElementChild.textContent = 'השמירה אינה זמינה';
  $('submit-shoot').disabled = true;
  $('backup-import').disabled = true;
}

// Re-read before each write so another open tab's changes are preserved.
function commit(transform) {
  if (readOnly) return false;
  try {
    const next = validateRecords(transform(readRecords()));
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, records: next }));
    records = next;
    render();
    return true;
  } catch (error) {
    notify(error.name === 'QuotaExceededError' ? 'אין מספיק מקום לשמירה. הורד גיבוי ופנה מקום בדפדפן. הצילום לא נשמר.' : error.message);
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
  const monthly = monthRecords(records, selectedMonth);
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
  $('table-title').textContent = `צילומי ${monthName(selectedMonth)}`;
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
  $('empty-state').querySelector('p').textContent = query ? 'נסה כתובת אחרת או נקה את החיפוש.' : 'הוסף את הצילום הראשון והסיכום יתעדכן כאן.';
  $('focus-address').hidden = Boolean(query);
  $('search-note').hidden = !query;
  $('search-note').textContent = `מוצגים ${shown.length} מתוך ${monthly.length} צילומים. הסכום והייצוא כוללים את כל החודש.`;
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
  $('form-title').textContent = 'הוספת צילום'; $('form-tag').textContent = 'צילום חדש';
  $('submit-shoot').querySelector('span').textContent = 'הוסף צילום';
  $('cancel-edit').hidden = true;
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
  const monthly = monthRecords(records, month);
  reportContext = { month, monthly };
  $('report-title').textContent = 'הכנת סיכום לשיתוף';
  $('report-description').textContent = `${monthName(month)} · ${shootLabel(monthly.length)} · ${money(total(monthly))}`;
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
    const record = { id, address, date, agorot: parsePrice($('shoot-price').value) };
    const wasEditing = Boolean(editingId);
    const saved = commit(existing => {
      if (wasEditing && !existing.some(item => item.id === id)) throw new Error('הצילום נמחק בחלון אחר. אפשר להוסיף אותו כצילום חדש לאחר ביטול העריכה.');
      if (!wasEditing && existing.length >= MAX_RECORDS) throw new Error('הגעת למספר הרשומות המרבי. הורד גיבוי לפני המשך העבודה.');
      return wasEditing ? existing.map(item => item.id === id ? record : item) : [...existing, record];
    });
    if (saved) { changeMonth(date.slice(0, 7)); resetForm(); $('shoot-address').focus(); notify(wasEditing ? 'השינויים נשמרו' : 'הצילום נוסף ונשמר'); }
  } catch (error) { notify(error.message); }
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
    if (commit(existing => existing.filter(item => item.id !== record.id))) {
      if (editingId === record.id) resetForm(); notify('הצילום נמחק');
    }
  }
});
$('confirm-cancel').addEventListener('click', () => $('confirm-dialog').close('cancel'));
$('confirm-ok').addEventListener('click', () => $('confirm-dialog').close('ok'));
$('csv-export').addEventListener('click', () => download(new Blob([csvFor(monthRecords(records, selectedMonth))], { type: 'text/csv;charset=utf-8' }), `shoots-${selectedMonth}.csv`));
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
    const current = readRecords();
    download(new Blob([JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), records: current }, null, 2)], { type: 'application/json' }), `shoots-backup-${todayISO()}.json`);
    notify('קובץ הגיבוי כולל את כל החודשים');
  } catch (error) { notify('הורדת הגיבוי נכשלה: ' + error.message); }
});
$('backup-import').addEventListener('click', () => $('backup-file').click());
$('backup-file').addEventListener('change', async event => {
  const file = event.target.files[0]; event.target.value = ''; if (!file) return;
  try {
    if (file.size > 10 * 1024 * 1024) throw new Error('קובץ הגיבוי גדול מדי.');
    const imported = decodeBackup(await file.text());
    if (!await confirmAction('לשחזר את הגיבוי?', `הקובץ מכיל ${imported.length} צילומים. צילומים חדשים יתווספו לכל החודשים; צילומים שכבר קיימים יישארו כפי שהם.`, 'שחזור הגיבוי')) return;
    let added = 0;
    if (commit(existing => {
      const ids = new Set(existing.map(item => item.id));
      const fresh = imported.filter(item => !ids.has(item.id)); added = fresh.length;
      return [...existing, ...fresh];
    })) notify(`נוספו ${added} צילומים מהגיבוי`);
  } catch (error) { notify('לא ניתן לשחזר את הקובץ: ' + error.message); }
});
window.addEventListener('storage', event => {
  if (event.key !== STORAGE_KEY && event.key !== null) return;
  try { records = readRecords(); render(); } catch (error) { storageFailure(error); render(); }
});
document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshDate(); });
window.addEventListener('focus', refreshDate);
setInterval(refreshDate, 30000);

try {
  records = readRecords();
  // Test write access without altering the actual journal.
  const probe = 'shoots-storage-probe'; localStorage.setItem(probe, '1'); localStorage.removeItem(probe);
} catch (error) { storageFailure(error); }
refreshDate(); updateDateHint(); render();
