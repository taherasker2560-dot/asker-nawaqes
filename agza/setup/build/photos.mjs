// قايمة صور الأصناف للنسخة: بصمة اسم الصنف ← ملف الصورة في store/img. بتتعمل على لاب صاحب الصيدلية ومابتطلعش أسامي:
//   node photos.mjs <items.tsv: id<TAB>name>
// صورة اتشالت أو اتغيّرت بإيد المالك في السيستم = صورة الكتالوج كانت غلط: مابتدخلش. اسم على صنفين بصورتين = مابيدخلش
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), repo = path.resolve(here, '../../..');
const media = fs.readFileSync(path.join(repo, 'agza/app/media.js'), 'utf8'), cloud = media.match(/CLOUD = '([^']+)'/)[1], key = media.match(/CLOUD_KEY = '([^']+)'/)[1];
const index = JSON.parse(fs.readFileSync(path.join(repo, 'store/img/index.json'), 'utf8')), edited = new Set();
for (let from = 0; ; from += 1000) {
  const r = await fetch(cloud + '/rest/v1/ar_store_edits?select=item_id&or=(img.not.is.null,img_off.is.true)&order=item_id&limit=1000&offset=' + from, { headers: { apikey: key } });
  if (!r.ok) throw new Error('ar_store_edits ' + r.status);
  const rows = await r.json(); rows.forEach((x) => edited.add(String(x.item_id))); if (rows.length < 1000) break;
}
export const hash = (name) => crypto.createHash('sha1').update(String(name).toUpperCase().replace(/\s+/g, ' ').trim(), 'utf8').digest('hex').slice(0, 16);
const out = {}, dead = new Set(); let used = 0, skipped = 0;
for (const l of fs.readFileSync(process.argv[2], 'utf8').replace(/^\ufeff/, '').split(/\r?\n/)) {
  const i = l.indexOf('\t'); if (i < 1) continue; const id = l.slice(0, i), name = l.slice(i + 1).trim(), f = index[id];
  if (!f || name.length < 4) continue; if (edited.has(id)) { skipped++; continue; }
  const k = hash(name); if (dead.has(k)) continue; if (out[k] && out[k] !== f) { delete out[k]; dead.add(k); continue; } out[k] = f; used++;
}
fs.writeFileSync(path.join(here, 'photos.json'), JSON.stringify(Object.fromEntries(Object.entries(out).sort()), null, 0).replace(/,/g, ',\n') + '\n');
console.log(`${Object.keys(out).length} صورة، ${skipped} اتعدّلت بإيد المالك، ${dead.size} اسم متكرر`);
