import { displayDate, money, monthName, total, todayISO, shootLabel } from './model.js?v=3';
import { filenameLabel } from './journal.js?v=3';

const PAGE_SIZE = 20;
const WIDTH = 1200;
const colors = { ink: '#123c32', green: '#07583f', pale: '#e8f0e1', gold: '#b68c37', muted: '#718078', line: '#dedfd5' };

function setText(ctx, size, weight = 400, color = colors.ink, align = 'right') {
  ctx.font = `${weight} ${size}px Heebo, Arial, sans-serif`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.direction = 'rtl';
}

function wrapAddress(ctx, text, width) {
  const lines = [];
  let line = '';
  // Break long uninterrupted addresses too; never clip or omit part of an address.
  for (const char of text) {
    if (ctx.measureText(line + char).width > width && line) { lines.push(line); line = ''; }
    line += char;
  }
  if (line) lines.push(line);
  return lines;
}

function rule(ctx, y, color = colors.line) {
  ctx.strokeStyle = color; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(60, y); ctx.lineTo(WIDTH - 60, y); ctx.stroke();
}

function roundBox(ctx, x, y, w, h, color, radius = 18) {
  ctx.fillStyle = color; ctx.beginPath(); ctx.roundRect(x, y, w, h, radius); ctx.fill();
}

async function renderPage(records, allRecords, month, recipient, pageIndex, pageCount) {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  let ctx = canvas.getContext('2d');
  setText(ctx, 28, 500);
  const rows = records.map(record => {
    const lines = wrapAddress(ctx, record.address.replace(/\s+/g, ' '), 570);
    return { ...record, lines, height: Math.max(94, lines.length * 40 + 36) };
  });
  canvas.height = 785 + rows.reduce((sum, row) => sum + row.height, 0);
  ctx = canvas.getContext('2d');
  ctx.fillStyle = '#faf8f2'; ctx.fillRect(0, 0, WIDTH, canvas.height);
  if (recipient) {
    let fontSize = 42;
    setText(ctx, fontSize, 800);
    while (ctx.measureText(`לכבוד ${recipient}`).width > 720 && fontSize > 22) setText(ctx, --fontSize, 800);
    const lines = wrapAddress(ctx, `לכבוד ${recipient}`, 720);
    lines.forEach((line, index) => ctx.fillText(line, WIDTH - 66, (lines.length === 1 ? 79 : 45) + index * 34));
    setText(ctx, 23, 400, colors.muted); ctx.fillText('סיכום צילומי נכסים', WIDTH - 66, lines.length > 2 ? 145 : 128);
  } else {
    setText(ctx, 49, 800); ctx.fillText('סיכום צילומי נכסים', WIDTH - 66, 87);
  }
  setText(ctx, 22, 400, colors.muted, 'left'); ctx.fillText(`הופק ב־${displayDate(todayISO())}`, 65, 87);
  rule(ctx, 165, colors.gold);
  setText(ctx, 44, 800); ctx.fillText(`סיכום חודש ${monthName(month)}`, WIDTH - 65, 224);
  setText(ctx, 25, 400, colors.muted); ctx.fillText(`${shootLabel(allRecords.length)}  ·  פירוט הצילומים והסכום לתשלום`, WIDTH - 65, 281);
  roundBox(ctx, 60, 325, WIDTH - 120, 154, colors.pale);
  setText(ctx, 27, 600); ctx.fillText('סה״כ לתשלום', WIDTH - 90, 365);
  setText(ctx, 66, 800, colors.green, 'left'); ctx.direction = 'ltr'; ctx.fillText(money(total(allRecords)), 90, 419);
  let y = 520;
  roundBox(ctx, 60, y, WIDTH - 120, 63, colors.green, 8);
  setText(ctx, 24, 600, '#fff'); ctx.fillText('תאריך', WIDTH - 85, y + 32);
  ctx.fillText('כתובת הנכס', 886, y + 32);
  setText(ctx, 24, 600, '#fff', 'left'); ctx.fillText('מחיר', 85, y + 32);
  y += 63;
  for (const row of rows) {
    ctx.fillStyle = '#fff'; ctx.fillRect(60, y, WIDTH - 120, row.height);
    setText(ctx, 24, 400, colors.muted); ctx.direction = 'ltr'; ctx.fillText(displayDate(row.date), WIDTH - 85, y + row.height / 2);
    setText(ctx, 28, 500);
    row.lines.forEach((line, index) => ctx.fillText(line, 886, y + (row.height - (row.lines.length - 1) * 40) / 2 + index * 40));
    setText(ctx, 28, 650, colors.ink, 'left'); ctx.direction = 'ltr'; ctx.fillText(money(row.agorot), 85, y + row.height / 2);
    y += row.height; rule(ctx, y);
  }
  roundBox(ctx, 60, y, WIDTH - 120, 72, colors.pale, 6);
  setText(ctx, 28, 700); ctx.fillText(pageCount > 1 ? 'סה״כ החודש (כל העמודים)' : 'סה״כ לתשלום', WIDTH - 85, y + 36);
  setText(ctx, 32, 800, colors.green, 'left'); ctx.direction = 'ltr'; ctx.fillText(money(total(allRecords)), 85, y + 36);
  setText(ctx, 24, 500, colors.ink, 'center'); ctx.fillText('תודה על שיתוף הפעולה', WIDTH / 2, y + 119);
  setText(ctx, 18, 400, colors.muted, 'center'); ctx.fillText(`סיכום עבודה בלבד · אינו חשבונית מס${pageCount > 1 ? ` · עמוד ${pageIndex + 1} מתוך ${pageCount}` : ''}`, WIDTH / 2, y + 159);
  const blob = await new Promise((resolve, reject) => canvas.toBlob(value => value ? resolve(value) : reject(new Error('יצירת התמונה נכשלה.')), 'image/png'));
  return new File([blob], `shoots-${recipient ? filenameLabel(recipient) + '-' : ''}${month}${pageCount > 1 ? `-${pageIndex + 1}` : ''}.png`, { type: 'image/png' });
}

export async function createReport(records, month, recipient = '') {
  // Wait for the locally hosted Hebrew font before drawing Hebrew onto the canvas.
  await document.fonts.load('500 28px Heebo');
  await document.fonts.ready;
  const pageCount = Math.ceil(records.length / PAGE_SIZE);
  const files = [];
  for (let index = 0; index < pageCount; index++) {
    files.push(await renderPage(records.slice(index * PAGE_SIZE, (index + 1) * PAGE_SIZE), records, month, recipient, index, pageCount));
  }
  return files;
}
