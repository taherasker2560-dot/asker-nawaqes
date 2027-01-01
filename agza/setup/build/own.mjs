// صور المالك (اللي صوّرها أو غيّرها بإيده في السيستم ووافق عليها): بتنزل مع الأصناف في نسخة التسطيب، وأي صورة جديدة أو متغيّرة بتنزل مع التحديث.
// كلامه 2027-01-01: «الصور هتنزل مع اعدادات الصنف و اى تعديل او غير فيها ينزل مع التحديثات للعملا»
//   الأساس: own/<بصمة الاسم>.webp وقايمته own-base.json ({بصمة: [صورة السيرفر, كود الصنف]}). بيتعمل على لاب صاحب الصيدلية (own-base.mjs) وبينزل مع صور الكتالوج
//   الجديد بعد الأساس: من السيرفر وقت البناء (قراية بالمفتاح العام)، وبينزل مع البرنامج نفسه، فالتحديث بيفضل كام ميجا
//   node own.mjs --state        بصمة الصور اللي على السيرفر دلوقتي (agza-setup.yml: بالليل، اتغيّر حاجة ولا لأ)
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), repo = path.resolve(here, '../../..');
const media = fs.readFileSync(path.join(repo, 'agza/app/media.js'), 'utf8'), cloud = media.match(/CLOUD = '([^']+)'/)[1], key = media.match(/CLOUD_KEY = '([^']+)'/)[1];
export const hash = (name) => crypto.createHash('sha1').update(String(name).toUpperCase().replace(/\s+/g, ' ').trim(), 'utf8').digest('hex').slice(0, 16);
const sha8 = (x) => crypto.createHash('sha256').update(x).digest('hex').slice(0, 8);
export const base = () => JSON.parse(fs.readFileSync(path.join(here, 'own-base.json'), 'utf8'));
async function get(url, as) {
  for (let i = 1; ; i++) {
    try { const r = await fetch(url, { headers: { apikey: key }, signal: AbortSignal.timeout(30000) }); if (!r.ok) throw new Error(url.split('?')[0].split('/').pop() + ' ' + r.status); return as === 'json' ? await r.json() : Buffer.from(await r.arrayBuffer()); }
    catch (e) { if (i >= 4 || / 40[04]$/.test(e.message)) throw e;   // 400 و404 = الصورة مش موجودة، مش عطل
      await new Promise((ok) => setTimeout(ok, i * 3000)); }
  }
}
async function all(table, cols, where) {
  const out = [];
  for (let from = 0; ; from += 1000) { const rows = await get(`${cloud}/rest/v1/${table}?select=${cols}${where}&limit=1000&offset=${from}`, 'json'); out.push(...rows); if (rows.length < 1000) return out; }
}
// اللي على السيرفر دلوقتي: {بصمة الاسم: {img, id}}، img فاضي = المالك شال الصورة. اسم واحد على كارتين = الأحدث
export async function now() {
  const edits = await all('ar_store_edits', 'item_id,img,img_off,updated_at', '&or=(img.not.is.null,img_off.is.true)&order=item_id'), ids = edits.map((x) => x.item_id), names = new Map();
  for (let i = 0; i < ids.length; i += 200) for (const r of await get(`${cloud}/rest/v1/ar_store_items?select=id,name&id=in.(${ids.slice(i, i + 200).join(',')})`, 'json')) names.set(Number(r.id), r.name);
  const known = new Map(Object.entries(base()).map(([h, [, id]]) => [id, h])), out = {}, at = {}; let lost = 0;
  for (const x of edits) {
    // الاسم اللي في الأساس (اسم الكارت في البرنامج القديم) والاسم اللي على السيرفر: الاتنين، الاسم بيتغيّر والصنف هو هو
    const n = names.get(Number(x.item_id)), list = new Set([known.get(Number(x.item_id)), n && n.trim().length > 3 ? hash(n) : null].filter(Boolean)); if (!list.size) lost++;
    for (const h of list) { if (at[h] && at[h] > x.updated_at) continue; at[h] = x.updated_at; out[h] = { img: x.img_off ? '' : x.img, id: Number(x.item_id) }; }
  }
  if (Object.keys(out).length < Object.keys(base()).length * 0.8) throw new Error('صور المالك على السيرفر أقل بكتير من الأساس: ' + Object.keys(out).length);   // رد ناقص: البناء يقف بدل ما الصور تختفي عند الناس
  return { own: out, lost, state: sha8(JSON.stringify(Object.entries(out).map(([h, x]) => [h, x.img]).sort((a, b) => (a[0] < b[0] ? -1 : 1)))) };
}
// متصفح بيجهّز الصورة قبل ما تنزل (stickers.js toShip): أصغر، من غير مكان التصوير والجهاز، وملصق الصيدلية (اسمها وسعرها) متغيّم. playwright وChrome على الجهاز
export async function browser() {
  const { chromium } = createRequire(import.meta.url)('playwright'), br = await chromium.launch({ channel: 'chrome' }), page = await br.newPage();
  await page.setContent('<body>'); await page.addScriptTag({ path: path.join(here, 'stickers.js') });
  const ship = async (buf, extra) => { const [b, n] = await page.evaluate(([s, x]) => window.toShip(s, x), [buf.toString('base64'), extra]), w = Buffer.from(b, 'base64'); if (w.toString('latin1', 8, 12) !== 'WEBP') throw new Error('الصورة ماتجهزتش'); return [w, n]; };
  return { ship, close: () => br.close() };
}
/* بيحط صور المالك في web: names (بصمة ← ملف) بيتعدّل مكانه. ملف فيه «/» = مكانه من أول web. بيرجّع بصمة الصور.
   السيرفر مابيردش: النسخة بتطلع عادي بالصور اللي معاها، والبصمة فاضية = تشغيلة الليل بتعيدها. صورة خربانة أو مش موجودة على السيرفر: بتتساب ومابتعملش نسخة كل ليلة */
export async function place(web, names, cache) {
  const b = base(), by = new Map(Object.entries(b).map(([h, [img]]) => [img, h])), index = JSON.parse(fs.readFileSync(path.join(repo, 'store/img/index.json'), 'utf8')), to = path.join(web, 'agza/img/own');
  const put = (h, buf, e) => { const f = h + '-' + sha8(buf) + e; fs.mkdirSync(to, { recursive: true }); fs.writeFileSync(path.join(to, f), buf); names[h] = 'agza/img/own/' + f; };
  // كل الأساس بينزل مع ملف الصور حتى اللي اتغيّر بعده: الملف الكبير مابيتغيّرش إلا مع أساس جديد
  for (const h of Object.keys(b)) { fs.copyFileSync(path.join(here, 'own', h + '.webp'), path.join(web, 'store/img', h + '-own.webp')); names[h] = h + '-own.webp'; }
  let was; try { was = await now(); } catch (e) { console.log('::warning::صور المالك الجديدة مانزلتش في النسخة دي: ' + e.message); return ''; }
  const { own, lost, state } = was; let same = 0, fresh = 0, off = 0, back = 0, bad = 0, later = 0, br = null;
  const extra = JSON.parse(fs.readFileSync(path.join(here, 'own-extra.json'), 'utf8')), maker = sha8(fs.readFileSync(path.join(here, 'stickers.js')));
  for (const [h, [, id]] of Object.entries(b)) if (!own[h]) { const f = index[id] && path.join(repo, 'store/img', index[id]); delete names[h]; if (f && fs.existsSync(f)) { put(h, fs.readFileSync(f), path.extname(f)); back++; } }   // رجع لصورة الكتالوج
  for (const [h, x] of Object.entries(own)) {
    if (!x.img) { delete names[h]; off++; continue; }
    if (by.has(x.img)) { names[h] = by.get(x.img) + '-own.webp'; same++; continue; }
    const more = extra[x.img], c = cache && path.join(cache, sha8(x.img + maker + JSON.stringify(more || '')) + '.webp');   // more = ملصق متعلّم بالإيد على صورة جديدة: اسم ملفها بدل البصمة
    try {
      let buf = c && fs.existsSync(c) ? fs.readFileSync(c) : null;
      if (!buf && later > 2) throw new Error('السيرفر واقف');
      if (!buf) { br = br || (await browser()); [buf] = await br.ship(await get(`${cloud}/storage/v1/object/public/ar-store-img/${encodeURI(x.img)}`), more); if (c) { fs.mkdirSync(cache, { recursive: true }); fs.writeFileSync(c, buf); } }
      put(h, buf, '.webp'); fresh++;
    } catch (e) { bad++; if (!/ 40[04]$|decoded|ماتجهزتش/.test(String(e.message).split('\n')[0])) later++; console.log('::warning::صورة ماتجهزتش: ' + h + ' ' + String(e.message).split('\n')[0]); }
  }
  if (br) await br.close();
  console.log(`صور المالك: ${same} مع الأصناف، ${fresh} جديدة بعدها، ${back} رجعت للكتالوج، ${off} اتشالت، ${lost} من غير اسم، ${bad} ماتجهزتش`);
  return later ? '' : state;
}
if (process.argv[2] === '--state') console.log((await now()).state);
