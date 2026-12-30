// يفتح نسخة متسطبة بجد (BASE) زي موظف الصيانة: أول تشغيل بالكيبورد والتسليم، وبعدها المالك بيدخل ويغيّر كلمة سره المؤقتة، وكل شاشات القوايم بالتصميمين،
// ويقف لو ظهر أي اسم غير «أجزا»، أو غلطة في الصفحة، أو طلب خرج برّه الجهاز.   DATA=<ملف> = هات الداتا منه بدل الفاضي.  AGAIN=1 = نسخة شغالة من قبل (بعد تحديث): يدخل بـ PASS ويبيع.  CODE = كود صنف ليه رصيد
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const BASE = process.env.BASE || 'http://127.0.0.1:48090', OUT = process.env.OUT || '', DATA = process.env.DATA || '', USER = 'owner1', PASS = process.env.PASS || 'test-' + Math.random().toString(36).slice(2, 12), FIX = 'fix1', TEMP = 'temp-' + PASS;
const BAD = /عسكر|طاهر|asker|taher|pharmayaqez|شغلنا|فارما ?فلا[يى]|اعدادات فلا/i;
const bad = [], shot = async (p, n) => { if (OUT) await p.screenshot({ path: path.join(OUT, 'ui_' + n + '.png') }); };
(async () => {
  const b = await chromium.launch({ channel: 'chrome' }), cx = await b.newContext({ viewport: { width: 1366, height: 700 }, locale: 'en-GB', timezoneId: 'Africa/Cairo' }), p = await cx.newPage();
  p.on('pageerror', (e) => bad.push('غلطة في الصفحة: ' + e.message)); p.on('console', (m) => { if (m.type() === 'error') bad.push('console: ' + m.text() + ' ' + ((m.location() || {}).url || '')); });
  p.on('request', (r) => { const u = r.url(); if (!u.startsWith(BASE) && !/^(data|blob|about):/.test(u)) bad.push('طلب خرج برّه: ' + u); });
  p.on('response', (r) => { if (r.status() >= 400) bad.push(r.status() + ' ' + r.url()); });
  const k = p.keyboard;
  if (process.env.AGAIN) {
    await p.goto(BASE + '/agza.html'); await p.fill('#loginUser', USER); await p.fill('#loginPass', PASS); await p.keyboard.press('Enter');
    await p.waitForFunction(() => !document.getElementById('app').classList.contains('hidden'), null, { timeout: 30000 }); await p.waitForTimeout(800);
  } else {
  await p.goto(BASE + '/'); await p.waitForURL(/setup\.html/, { timeout: 5000 }).catch(() => p.goto(BASE + '/agza/setup/setup.html'));
  await p.waitForSelector('#fMName'); await k.type('صيانة التجربة'); await k.press('Tab'); await k.type(FIX); await k.press('Tab'); await k.type(PASS); await k.press('Tab'); await k.type(PASS); await shot(p, '0_maint'); await k.press('Enter');
  await p.waitForSelector('#fPh');
  await k.type('صيدلية التجربة'); await k.press('Tab'); await k.type('01000000000'); await k.press('Tab'); await k.type('شارع التجربة'); await k.press('Tab'); await k.type('مالك التجربة'); await k.press('Tab'); await k.type('01000000123'); await k.press('Tab'); await k.type(USER);
  await k.press('Tab'); await k.type(TEMP); await shot(p, '1_pharmacy'); await k.press('Enter');
  await p.waitForSelector('.drop'); await shot(p, '2_data');
  if (DATA) {
    await p.setInputFiles('input[type=file]', DATA.split(';'));
    await p.waitForFunction(() => /انقل الداتا|وقف قبل|مقفولة/.test(document.getElementById('card').innerText), null, { timeout: 240000 }); await shot(p, '3_found');
    await p.click('button.main'); await p.waitForFunction(() => /سلّم الجهاز|وقف قبل/.test(document.getElementById('card').innerText), null, { timeout: 600000 }); await shot(p, '4_review');
    console.log(await p.evaluate(() => [...document.querySelectorAll('tbody tr')].map((r) => [...r.children].map((c) => c.textContent).join(' | ')).join('\n')));
    if (!/مطابقة/.test(await p.textContent('h1'))) bad.push('المراجعة مش مطابقة: ' + await p.textContent('h1'));
    await p.click('button.main');
  } else await p.click('text=لأ، ابدأ ببرنامج فاضي');
  await p.waitForFunction(() => /جاهز للتسليم/.test(document.getElementById('card').innerText), null, { timeout: 60000 }); await shot(p, '4_handover'); await k.press('Enter');
  await p.waitForURL(/agza\.html/, { timeout: 60000 }); await p.waitForSelector('#loginUser'); await p.fill('#loginUser', USER); await p.fill('#loginPass', TEMP); await k.press('Enter');
  await p.waitForSelector('#lkNew'); await k.type(PASS); await k.press('Tab'); await k.type(PASS); await shot(p, '4_first'); await k.press('Enter'); await p.waitForFunction(() => document.getElementById('app') && !document.getElementById('app').classList.contains('hidden'), null, { timeout: 30000 });
  await p.waitForTimeout(1500); await shot(p, '5_home');
  }
  const look = async (where) => { const t = await p.evaluate(() => document.body.innerText + ' ' + [...document.querySelectorAll('[title],[placeholder],[aria-label],[alt]')].map((e) => ['title', 'placeholder', 'aria-label', 'alt'].map((a) => e.getAttribute(a) || '').join(' ')).join(' ')); const m = t.match(new RegExp('.{0,40}(' + BAD.source + ').{0,40}', 'i')); if (m) bad.push(where + ': ' + m[0]); };
  await look('الرئيسية');
  // كل بند في القوايم بيفتح من غير غلطة ومن غير اسم غريب، في التصميمين
  const paths = await p.evaluate(() => [...document.querySelectorAll('.ag-item[data-path]')].filter((x) => !/^(logout|switch)$/.test(x.dataset.kind)).map((x) => [x.dataset.path, x.querySelector('span').textContent]));
  const reload = async (d) => { await p.evaluate((x) => { const o = JSON.parse(localStorage.getItem('agza.device.look') || '{}'); localStorage.setItem('agza.device.look', JSON.stringify(Object.assign(o, { v: 2, design: x }))); }, d); await p.reload(); await p.waitForFunction(() => !document.getElementById('app').classList.contains('hidden')); await p.waitForTimeout(700); };
  for (const d of (process.env.DESIGNS === undefined ? 'royal,modern' : process.env.DESIGNS).split(',').filter(Boolean)) {
    await reload(d); let n = 0;
    for (const [at, name] of paths) {
      const ok = await p.evaluate((x) => { const e = document.querySelector('.ag-item[data-path="' + x + '"]'); if (!e) return false; e.click(); return true; }, at); if (!ok) { bad.push('البند اختفى: ' + name); continue; }
      await p.waitForTimeout(260); await look(d + ' ← ' + name); if (/الشاشة دي لسه/.test(await p.evaluate(() => document.body.innerText))) bad.push('شاشة لسه: ' + name);
      if (++n % 12 === 0) await reload(d);
    }
    await shot(p, '6_' + d); console.log(d + ': ' + n + ' شاشة');
  }
  // الفرجة على الشاشات مش شغل: النقل بعدها مايسألش على حاجة هتتشال
  const work = () => p.evaluate(async ([u, w]) => { const t = (await (await fetch('/rest/v1/rpc/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, password: w }) })).json()).token; const r = await fetch('/setup/api/work', { headers: { 'X-Agza': '1', Authorization: 'Bearer ' + t } }); const j = await r.json(); return r.ok ? j.what || '' : 'http ' + r.status + ' ' + j.error; }, [FIX, PASS]);
  if (!process.env.AGAIN) { const w = await work(); console.log('work: ' + (w || '—')); if (w) bad.push('الفرجة اتحسبت شغل: ' + w); }
  // بيعة نقدي بالكيبورد (لو فيه داتا): كود، Enter، الكمية، C
  if (process.env.CODE) {
    await reload('royal'); const rows = () => p.evaluate(async () => { const t = JSON.parse(localStorage.getItem('agza.session')).token; const r = await fetch('/rest/v1/sales?select=id&order=id.desc&limit=5', { headers: { Authorization: 'Bearer ' + t } }); return r.ok ? (await r.json()).length : 'http ' + r.status; });
    const before = await rows(); await k.press('Control+s'); await p.waitForTimeout(900); await k.type(process.env.CODE, { delay: 30 }); await k.press('Enter'); await p.waitForTimeout(700); await k.press('Enter'); await p.waitForTimeout(500); await shot(p, '7_sale'); await k.press('c'); await p.waitForTimeout(900); await shot(p, '8_pay'); await k.press('Enter'); await p.waitForTimeout(1800); await shot(p, '9_saved');
    const after = await rows(); console.log('sales ' + before + ' -> ' + after); if (after !== before + 1) bad.push('البيعة مااتسجلتش'); if (!/فواتير بيع/.test(await work())) bad.push('البيعة مااتحسبتش شغل: ' + await work());
  }
  if (bad.length) { console.log('FAIL\n' + [...new Set(bad)].join('\n')); process.exitCode = 1; } else console.log('PASS');
  await b.close();
})().catch((e) => { console.log('FAIL ' + e.message + '\n' + [...new Set(bad)].join('\n')); process.exit(1); });
