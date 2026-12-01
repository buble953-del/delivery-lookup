/* eslint-disable @typescript-eslint/no-require-imports -- CommonJS loader for isolated TypeScript route tests. */
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const ts = require('typescript');
const Module = require('module');
const XLSX = require('xlsx');

function load(file, mocks = {}) {
  const filename = path.resolve(file);
  const m = new Module(filename, module);
  m.filename = filename; m.paths = Module._nodeModulePaths(path.dirname(filename));
  const real = m.require.bind(m);
  m.require = name => name in mocks ? mocks[name] : real(name);
  m._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText, filename);
  return m.exports;
}

const parser = load('lib/shipments/parse-excel.ts');
const header = ['발송일日期', '송장번호 单号', '수취인收件人', '地址주소', '电话전화', '상품명세'];
const serial = date => 25569 + Math.round(Date.parse(`${date}T00:00:00Z`) / 86400000);
const dateCell = date => ({ t: 'n', v: serial(date), z: 'yyyy. m. d' });
const day = offset => { const d = new Date(); d.setDate(d.getDate() - offset); const p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };

// Workbook shaped like 满月-2026: an older first tab and a newer second tab with blank gap rows.
function workbook() {
  const first = XLSX.utils.aoa_to_sheet([header,
    ['', '509796752140', '오춘우', '인천', '01057055725', '衣服'],
    ['', '509790000001', '옛날건', '서울', '01011112222', '衣服'],
    ['', '509796000999', '중복건', '부산', '01033334444', '衣服']]);
  first.A2 = dateCell(day(4)); first.A3 = dateCell(day(45)); first.A4 = dateCell(day(4));
  const second = XLSX.utils.aoa_to_sheet([header,
    ['', '509796378513', '김상기', '인천', '01066465225', '衣服'],
    ['', 509796018676, '김순식', '수원', 1047229324, '衣服'],
    [], [], [],
    ['', '509796620875', '박현혜', '인천', '01049220424', '衣服'],
    ['', '509796000999', '중복건', '부산', '01033334444', '衣服2']]);
  for (const c of ['A2', 'A3', 'A7', 'A8']) second[c] = dateCell(day(1));
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, first, '9月份');
  XLSX.utils.book_append_sheet(book, second, '12月份');
  return XLSX.write(book, { type: 'array', bookType: 'xlsx' });
}

const parsed = parser.parseShipmentsFromWorkbook(workbook());
assert.equal(parsed.sheetName, '9月份, 12月份');
const byTracking = new Map(parsed.shipments.map(s => [s.tracking_number, s]));
assert.ok(byTracking.has('509796378513'), 'second tab is read');
assert.equal(byTracking.get('509796018676').phone_normalized, '01047229324', 'numeric phone keeps leading 0');
assert.equal(byTracking.get('509796018676').shipped_date, day(1), 'date comes from the A column');
console.log('PASS: every tab is parsed, dates from the 발송일 column, numeric phone and tracking preserved');

(async () => {
  const stored = new Map();
  const db = { from: table => ({ insert() { return this; }, select() { return this; }, single: async () => ({ data: { id: 7 }, error: null }),
    upsert: async rows => { assert.equal(table, 'shipments'); const seen = new Set(); for (const r of rows) { assert.ok(!seen.has(r.tracking_number), 'no duplicate conflict target in one batch'); seen.add(r.tracking_number); stored.set(r.tracking_number, r); } return { error: null }; },
    delete() { return this; }, lt: async () => ({ error: null }) }) };
  const route = load('app/api/upload/route.ts', { '@/lib/supabase/admin': { createAdminClient: () => db }, '@/lib/admin-auth': { isAdminAuthed: () => true }, '@/lib/shipments/parse-excel': parser });
  const bytes = workbook();
  const request = { cookies: { get: () => ({ value: 'test' }) }, formData: async () => { const f = new FormData(); f.set('file', new File([bytes], '满月-2026.xlsx')); return f; } };
  const response = await route.POST(request);
  const body = await response.json();
  assert.equal(response.status, 200, JSON.stringify(body));
  assert.equal(body.summary.sheetName, '9月份, 12月份');
  assert.equal(body.summary.skippedOtherMonthRows, 1, 'row older than 30 days by A-column date is skipped');
  assert.ok(!stored.has('509790000001'));
  assert.deepEqual([...stored.keys()].sort(), ['509796000999', '509796018676', '509796378513', '509796620875', '509796752140']);
  assert.equal(stored.get('509796000999').item_name, '衣服2', 'same tracking in both tabs: later tab wins');
  console.log('PASS: upload stores both tabs, 30-day window by 발송일, cross-tab duplicates collapse to one row');
})().catch(error => { console.error(error); process.exitCode = 1; });
