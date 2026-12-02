// Owner 2026-12-03: a warehouse's returns statement is an Excel file in the documents group: migration 202612030100 lets
// ar_documents.kind be «sheet» and changes nothing else.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const sql = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'migrations', '202612030100_ar_documents_sheet.sql'), 'utf8');
const code = sql.replace(/--.*$/gm, '');
assert.match(code, /alter table public\.ar_documents drop constraint if exists ar_documents_kind_check;/);
assert.match(code, /add constraint ar_documents_kind_check check \(kind in \('image', 'pdf', 'sheet'\)\);/);
assert.doesNotMatch(code, /drop table|truncate|delete from|drop column|policy|grant/i);
console.log('PASS: documents sheet migration: one more kind, nothing else');
