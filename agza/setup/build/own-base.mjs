// أساس صور المالك (own.mjs): بيصغّر الصور لـ 640 بكسل webp (من غير مكان التصوير)، ويغيّم ملصق باركود الصيدلية اللي على العلبة (stickers.js)، ويكتب القايمة. على لاب صاحب الصيدلية بس، ولما الجديد بعد الأساس يكتر:
//   node own-base.mjs <فولدر نسخة ar-store-img> <items.tsv: id<TAB>name> <edits.json: صفوف ar_store_edits> [marks.json] [hash,hash… = دول بس من غير ما يلمس الباقي]      (المتصفح: playwright، NODE_PATH)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { browser, hash } from './own.mjs';
const here = path.dirname(fileURLToPath(import.meta.url)), [, , dir, tsv, editsFile] = process.argv;
const names = new Map(fs.readFileSync(tsv, 'utf8').replace(/^\ufeff/, '').split(/\r?\n/).map((l) => l.split('\t')).filter((x) => x.length > 1).map(([i, n]) => [Number(i), n.trim()]));
const edits = JSON.parse(fs.readFileSync(editsFile, 'utf8')).filter((x) => x.img && !x.img_off), pick = {};
for (const x of edits) { const n = names.get(Number(x.item_id)); if (!n || n.length < 4) { console.log('من غير اسم', x.item_id); continue; } const h = hash(n); if (!pick[h] || pick[h].updated_at < x.updated_at) pick[h] = x; }
const only = process.argv[6] ? new Set(process.argv[6].split(',')) : null, out = path.join(here, 'own'); if (!only) { fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out); }
const br = await browser(), list = {}, extraFile = path.join(here, 'own-extra.json'), extra = fs.existsSync(extraFile) ? JSON.parse(fs.readFileSync(extraFile, 'utf8')) : {}, marks = {}; let size = 0;
for (const [h, x] of Object.entries(pick).sort()) {
  if (only && !only.has(h)) continue;
  const [w, n] = await br.ship(fs.readFileSync(path.join(dir, x.img)), extra[h]); if (n) marks[h] = n;
  fs.writeFileSync(path.join(out, h + '.webp'), w); size += w.length; list[h] = [x.img, Number(x.item_id)];
}
await br.close();
if (!only) fs.writeFileSync(path.join(here, 'own-base.json'), JSON.stringify(list).replace(/\],/g, '],\n') + '\n');
console.log(`${Object.keys(list).length} صورة، ${(size / 1e6).toFixed(1)} ميجا، ${Object.keys(marks).length} عليها ملصق متغيّم`);
if (process.argv[5]) fs.writeFileSync(process.argv[5], JSON.stringify(marks));
