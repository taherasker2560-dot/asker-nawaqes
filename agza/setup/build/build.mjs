// بيبني فولدر نسخة التسطيب: ملفات البرنامج من غير أي اسم غير «أجزا».
//   node --expose-internals agza/setup/build/build.mjs --out <folder> --version 1.0.0
// الناتج: <out>/web (البرنامج) + version. الـ exe ومحركات الدفتر بيتحطوا جنبه (build.ps1).
// أي نص متوقع ماتلقاش، أو اسم ممنوع فضل في أي ملف = البناء بيقف.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { place } from './own.mjs';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const out = path.resolve(arg('out', 'agza-build')), web = path.join(out, 'web'), version = arg('version', '0.0.0');
if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error('version: x.y.z');
const up = path.relative(out, repo);   // هارد تاني = مسار كامل، مش ..
if (up === '' || !(up.startsWith('..') || path.isAbsolute(up))) throw new Error('--out: فولدر لوحده');
fs.rmSync(web, { recursive: true, force: true });

const ls = (d, re) => fs.readdirSync(path.join(repo, d)).filter((f) => re.test(f)).map((f) => d + '/' + f);
const files = [
  'agza.html', 'ar/bars.css', 'ar/fuzzy.js', 'ar/voice.js', 'vendor/xlsx-0.20.3.full.min.js', 'vendor/SheetJS-LICENSE.txt',
  ...ls('agza/app', /\.(js|css)$/), ...ls('agza/fonts', /./), ...ls('agza/img', /\.webp$/), ...ls('agza/db', /\.sql$/), ...ls('agza/db/migrations', /\.sql$/), ...ls('agza/import', /\.(sql|ps1)$/),
  ...['books', 'watch-books', 'backup-books', 'restore-books', 'set-password', 'drawer', 'pf-import', 'compare-report'].map((x) => 'agza/install/' + x + '.ps1'),
  ...ls('agza/setup', /^(Caddyfile|setup\.(html|css|js)|(init|start|stop|update|newbook|import|mssql|device)\.ps1|server\.json|[a-z-]+\.sql)$/),
];

const OLD = /فارما ?فلا[يى]/g, SET = /اعدادات فلا[يى]/g;
// [النص بالظبط، البديل]. النص لازم يكون موجود مرة واحدة: لو الشاشة اتغيّرت البناء يقف بدل ما اسم يعدّي
const exact = {
  'agza.html': [
    ['<a id="systemLink" href="#" class="ag-system">شغلنا (السيستم) ↗</a>', '<a id="systemLink" href="#" class="hidden" hidden></a>'],
    ['<span id="agTrial" class="ag-tag">نسخة تجربة</span>', '<span id="agTrial" class="hidden" hidden></span>'],
    ['اختار من القوايم اللي فوق: نفس قوايم فارما فلاي ونفس اختصاراتها.', 'اختار من القوايم اللي فوق، والاختصار مكتوب قدام كل شاشة.'],
  ],
  'agza/app/agza.js': [
    ["'https://taherasker2560-dot.github.io/asker-nawaqes/asker-nawaqes-arabic.html?desk=1'", "''"],
    ['هتبقى نسخة من شاشة فارما فلاي «', 'شاشة «'], [': نفس الشكل والخانات والاختصارات، على دفتر أجزا.</p>', '</p>'],
    ['D:\\\\pharmayaqez\\\\Reports\\\\AgzaCompare_', 'AgzaCompare_'],
  ],
  'agza/app/device.js': [["ED.product ? 'أزرق ملكي' : 'أزرق عسكر'", "'أزرق ملكي'"], ["['asker', 'أزرق ملكي'", "['royalblue', 'أزرق ملكي'"]],
  'agza/app/media.js': [["const CLOUD = 'https://qwrzdjdgvanmhaicncuk.supabase.co';", "const CLOUD = '';"], [/const CLOUD_KEY = '[^']+';/, "const CLOUD_KEY = '';"]],
  'agza/app/files.js': [[' (مكان «اظهار اعلانات فلاى»)', ''], ['بيترفع لفوق زي فارما فلاي، والفرق', 'بيترفع لفوق، والفرق']],
  'agza/app/cash.js': [[' (زي تصحيح فارما فلاي).</p>', '.</p>']],
  'agza/app/count.js': [['«آخر جرد» من فارما فلاي، وكل جرد هنا بيكتبه.', '«آخر جرد» بيتكتب مع كل جرد.']],
  'agza/app/tools.js': [['مش في أجزا: ده سيرفر فارما فلاي', 'مش في أجزا']],
  'agza/db/01-core.sql': [['-- نظام صيدلية عسكر — ', '-- أجزا — ']],
  'agza/db/08-links.sql': [['الربط المباشر مع شغلنا', 'الربط المباشر']],
  'agza/install/compare-report.ps1': [["'D:\\pharmayaqez\\Reports'", "'D:\\Agza\\logs'"]],
  'agza/install/books.ps1': [["'D:\\pharmayaqez\\Reports'", "'D:\\Agza\\logs'"], ["'D:\\pharmayaqez\\Store\\generic\\generic.txt'", "''"]],
};
// التعديلات اللي اتعملت على دفاتر الناس مابتتغيّرش أبدًا: القاعدتين دول ثابتين (بصمة الملف بتتقارن وقت التحديث)
const FROZEN = { 'agza/db/migrations/202612107900_agza_restore_backup.sql': [/asker/g, 'agza'], 'agza/db/migrations/202612111900_agza_ingredient_lines.sql': [/asker/g, 'agza'] };
const BAD = /عسكر|طاهر|asker|taher|pharmayaqez|qwrzdjdg|شغلنا/i;
const text = /\.(js|css|html|sql|ps1|txt)$|Caddyfile$/;

// التعليقات (كلام الشغل جوه الكود) مابتطلعش مع النسخة. الجافاسكريبت بالمحلّل اللي جوه node نفسه: مكان كل تعليق بالظبط، مش تخمين
const acorn = createRequire(import.meta.url)('internal/deps/acorn/acorn/dist/acorn');
function bareJs(s, f) {
  const cut = [], opt = { ecmaVersion: 'latest', sourceType: 'script' };
  const shape = (x) => JSON.stringify(acorn.parse(x, opt), (k, v) => (k === 'start' || k === 'end' ? undefined : typeof v === 'bigint' ? String(v) : v));
  acorn.parse(s, { ...opt, onComment: (b, t, a, z) => cut.push([a, z]) });
  let o = '', at = 0; for (const [a, z] of cut) { o += s.slice(at, a) + (/\n/.test(s.slice(a, z)) ? '\n' : ' '); at = z; } o += s.slice(at);
  o = o.replace(/[ \t]+$/gm, '');
  if (shape(o) !== shape(s)) { o = ''; at = 0; for (const [a, z] of cut) { o += s.slice(at, a) + (/\n/.test(s.slice(a, z)) ? '\n' : ' '); at = z; } o += s.slice(at); if (shape(o) !== shape(s)) throw new Error(f + ': شيل التعليقات غيّر الكود'); }
  return o;
}
function bare(s, f) {
  if (/\.min\.js$/.test(f)) return s;
  if (/\.js$/.test(f)) return bareJs(s, f);
  if (/\.css$/.test(f)) return s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\n/gm, '');
  if (/\.html$/.test(f)) return s.replace(/<!--[\s\S]*?-->/g, '').replace(/^\s*\n/gm, '');
  return s;
}

for (const f of files) {
  const to = path.join(web, f); fs.mkdirSync(path.dirname(to), { recursive: true });
  if (!text.test(f)) { fs.copyFileSync(path.join(repo, f), to); continue; }
  let s = fs.readFileSync(path.join(repo, f), 'utf8');
  for (const [a, b] of exact[f] || []) {
    const n = a instanceof RegExp ? (s.match(new RegExp(a.source, 'g')) || []).length : s.split(a).length - 1;
    if (n !== 1) throw new Error(f + ': النص ده موجود ' + n + ' مرة: ' + a);
    s = s.replace(a, () => b);
  }
  if (FROZEN[f]) s = s.replace(...FROZEN[f]);
  if (f === 'agza/import/pharmafly-to-stage.sql') s = s.replace(OLD, 'البرنامج القديم');
  s = bare(s, f);
  if (/^(agza\.html|agza\/app\/|ar\/)/.test(f)) {
    s = s.replace(SET, 'اعدادات أجزا').replace(OLD, 'البرنامج القديم').replace(/\bAsker(?=[A-Z])/g, 'Agza').replace(/icons\/arabic-192\.png/g, 'agza/setup/agza-192.png');
    if (/فلا[يى](?![\u0621-\u064A])/.test(s.replace(/فلاي(ر|ت)/g, ''))) throw new Error(f + ': لسه فيه اسم برنامج تاني: ' + s.match(/.{0,60}فلا[يى](?![\u0621-\u064A]).{0,30}/)[0]);
  }
  if (/\.ps1$/.test(f)) s = s.replace(/صيدلية عسكر/g, 'البرنامج القديم').replace(/AskerTrial/g, 'Agza').replace(/PharmaYaqez_Agza/g, 'Agza').replace(/PharmaYaqez_Live/g, 'pharmafly').replace(/ASKER_ANALYSIS/g, 'SQLEXPRESS').replace(/\basker(?=\b|_)/g, 'agza');
  const m = s.match(new RegExp('.{0,50}(' + BAD.source + ').{0,50}', 'i')); if (m) throw new Error(f + ': اسم ممنوع: ' + m[0]);
  fs.writeFileSync(to, s);
}
// فحص الأسماء لوحده، من غير الصور (tests/agza-setup-names.cjs): ثواني بدل بناء كامل
if (process.argv.includes('--names')) { console.log('names ok: ' + files.length); process.exit(0); }
fs.copyFileSync(path.join(repo, 'agza/setup/agza-192.png'), path.join(web, 'agza/setup/agza-192.png'));
// طلبات كود التفعيل بتتبعت على الرقم ده (مؤقت، 2026-12-31)
const WA = '201003032931';
fs.writeFileSync(path.join(web, 'agza/edition.js'), '// نسخة التسطيب\nwindow.AGZA_EDITION = { product: true, drawer: \'/drawer/\', version: \'' + version + '\', wa: \'' + WA + '\' };\n');
fs.writeFileSync(path.join(web, 'version.txt'), version + '\n');
{ const f = path.join(web, 'agza/setup/setup.html'); fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace('../../icons/arabic-192.png', 'agza-192.png')); }

// الصور: القايمة = بصمة الاسم ← ملف (photos.mjs)، والملف باسم البصمة عشان مايبانش كود صنف حد
const photos = JSON.parse(fs.readFileSync(path.join(repo, 'agza/setup/build/photos.json'), 'utf8')), names = {};
fs.mkdirSync(path.join(web, 'store/img'), { recursive: true }); fs.mkdirSync(path.join(web, 'agza/img/items'), { recursive: true });
let miss = 0;
for (const [k, f] of Object.entries(photos)) {
  const src = path.join(repo, 'store/img', f); if (!fs.existsSync(src)) { miss++; continue; }
  names[k] = k + path.extname(f); fs.copyFileSync(src, path.join(web, 'store/img', names[k]));
}
if (miss > 50) throw new Error('صور ناقصة: ' + miss);
// صور المالك فوق الكتالوج (own.mjs). بصمتها بتتكتب: تشغيلة الليل بتعرف منها إن فيه صور جديدة
fs.writeFileSync(path.join(web, 'agza/img/items/own.txt'), await place(web, names, arg('cache', '')) + '\n');
for (const f of Object.values(names)) if (!fs.existsSync(path.join(web, f.includes('/') ? f : 'store/img/' + f))) throw new Error('صورة في القايمة ومش موجودة: ' + f);
fs.writeFileSync(path.join(web, 'agza/img/items/names.json'), JSON.stringify(names));

// آخر فحص على كل اللي اتكتب، بأسامي الملفات كمان
let count = 0;
(function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (BAD.test(e.name)) throw new Error('اسم ملف ممنوع: ' + p); if (e.isDirectory()) walk(p); else { count++; if (text.test(e.name) || /\.json$/.test(e.name)) { let s = fs.readFileSync(p, 'utf8'); if (e.name === 'server.json') s = s.replace(/https:\/\/[a-z]{20}\.supabase\.co\//, '').replace(/https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/releases\/download\/agza-setup\//, ''); if (BAD.test(s)) throw new Error('اسم ممنوع في ' + p); } } } })(web);
console.log(`agza ${version}: ${count} ملف، ${Object.keys(names).length} صورة`);
