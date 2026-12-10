'use strict';

const invoiceColumns = [
  ['name', 'Ürün / Hizmet Açıklaması', 'Ürün', 'Hizmet', 'Açıklama', 'Ürün Adı', 'Ürün / Hizmet', 'Mal Hizmet'],
  ['quantity', 'Miktar', 'Adet'],
  ['unit', 'Birim', 'Ölçü Birimi'],
  ['price', 'Birim Fiyat', 'Birim Fiyatı', 'Birim Fiyat (TL)'],
  ['vat', 'KDV (%)', 'KDV', 'KDV Oranı', 'KDV Oranı (%)']
];

function columnKey(value) {
  return String(value ?? '').toLocaleLowerCase('tr-TR').normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '').replaceAll('ı','i').replace(/[^a-z0-9]/g, '');
}

function importInvoiceRows(book) {
  const sheet = book.Sheets[book.SheetNames[0]];
  if (!sheet?.['!ref']) throw new Error('İlk sayfada veri bulunamadı.');
  const range = XLSX.utils.decode_range(sheet['!ref']);
  const valueAt = (r,c) => sheet[XLSX.utils.encode_cell({r,c})];
  const columns = {};
  for (let c = range.s.c; c <= range.e.c; c++) {
    const heading = columnKey(valueAt(range.s.r,c)?.v);
    const match = invoiceColumns.find(([, ...labels]) => labels.some(label => columnKey(label) === heading));
    if (!match) continue;
    if (match[0] in columns) throw new Error('Tekrarlanan sütun: ' + match[1]);
    columns[match[0]] = c;
  }
  const missing = invoiceColumns.filter(([key]) => !(key in columns));
  if (missing.length) throw new Error('Eksik sütun: ' + missing.map(col => col[1]).join(', '));
  const items = [];
  for (let r = range.s.r + 1; r <= range.e.r; r++) {
    const item = {};
    const cells = Object.fromEntries(Object.entries(columns).map(([key,c]) => [key,valueAt(r,c)]));
    if (Object.values(cells).every(cell => !cell?.f && String(cell?.v ?? '').trim() === '')) continue;
    for (const [key,label] of invoiceColumns) {
      const cell = cells[key];
      let value = String(cell?.v ?? '').trim();
      const fail = () => { throw new Error('Satır ' + (r + 1) + ' · ' + label + ' alanını kontrol edin.'); };
      if (!value || cell.t === 'e') fail();
      if (['price','quantity','vat'].includes(key)) {
        if (key === 'vat') value = value.replace(/^%|%$/g,'').trim();
        let n = cell.t === 'n' ? cell.v : number(value);
        if (key === 'vat' && cell.t === 'n' && String(cell.w).includes('%')) n *= 100;
        if (!Number.isFinite(n) || n < 0 || (key === 'quantity' && n === 0) || (key === 'vat' && n > 100)) fail();
        value = n.toLocaleString('tr-TR',{useGrouping:false,maximumSignificantDigits:15});
      }
      item[key] = value;
    }
    items.push(item);
  }
  if (!items.length) throw new Error('Başlıkların altında en az bir kalem girin.');
  return items;
}

document.getElementById('import-excel').addEventListener('change', async event => {
  const input = event.target;
  const file = input.files[0];
  if (!file) return;
  const target = doc;
  const status = document.getElementById('excel-status');
  input.disabled = true;
  try {
    const book = XLSX.read(await file.arrayBuffer(), {type:'array',sheets:0});
    const imported = importInvoiceRows(book);
    if (doc !== target) throw new Error('Belge değişti. Dosyayı tekrar seçin.');
    const old = doc.items;
    const empty = old.length === 1 && Object.keys(row()).every(k => old[0][k] === row()[k]);
    doc.items = empty ? imported : old.concat(imported);
    drawLines();
    preview();
    save();
    status.textContent = imported.length + ' kalem proformaya eklendi.';
  } catch (error) {
    status.textContent = 'Aktarım yapılamadı. ' + error.message;
  } finally {
    input.value = '';
    input.disabled = false;
  }
});
