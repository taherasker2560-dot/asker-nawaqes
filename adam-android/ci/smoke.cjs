// CI only: Adam on a REAL Android (the emulator), with a made-up server on the CI machine (10.0.2.2 as the emulator sees it). It proves what the web tests cannot
// (owner 2027-01-02, in the chat: «قوله يحدث ادم قبل ما اوصله عالموبايل باللى طلبناه»): the system's own page works inside Adam's service with no window and with the screen off, Adam
// says what the page tells him and hears for it, an operation is done once and only after «أيوه» to a card that was read whole, «وقف» does nothing, and the old way answers while he is not
// signed in. No real server, no real name, no real amount: the repository is public.
const http = require('node:http'), fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { _android: android } = require('playwright');
const repo = path.resolve(__dirname, '..', '..');
const { seed } = require(path.join(repo, 'tests/e2e/ask-ops-kit.cjs'));
const PKG = 'com.askerpharmacy.adam', RATE = 24000, OUT = process.env.OUT_DIR || path.join(repo, 'adam-smoke');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const said = [], quick = [], oldWay = [], heard = [];
let hearNext = '', cutVoice = false;
// the emulator's microphone hums: only the fed sound (one second) carries his words, a longer sound is the hum and says nothing
const soundMs = (b) => { const a = Buffer.from(b.audio || '', 'base64'); if (/wav/.test(b.mime)) return (a.length - 44) / 32; let n = 0; for (let i = 0; i + 7 <= a.length;) { if (a[i] !== 0xff || (a[i + 1] & 0xf0) !== 0xf0) return -1; const len = ((a[i + 3] & 3) << 11) | (a[i + 4] << 3) | (a[i + 5] >> 5); if (len < 7) return -1; n++; i += len; } return n * 1024 / 16; };

const server = http.createServer((q, r) => {
  const u = new URL(q.url, 'http://x');
  if (q.method === 'POST') {
    let s = ''; q.on('data', (d) => s += d); q.on('end', async () => {
      const b = JSON.parse(s || '{}'), json = (o) => { r.writeHead(200, { 'content-type': 'application/json' }); r.end(JSON.stringify(o)); };
      if (u.pathname === '/functions/v1/asker-voice') {
        said.push(b.text);
        const ms = Math.max(900, b.text.length * 60) * (cutVoice ? 0.9 : 1), pcm = Buffer.alloc(Math.round(RATE * ms / 1000) * 2);
        for (let i = 0; i < pcm.length / 2; i++) pcm.writeInt16LE(Math.round(Math.sin(i / 17) * 2500), i * 2);
        r.writeHead(200, { 'content-type': 'application/octet-stream', 'x-voice-rate': String(RATE) });
        for (let i = 0; i < pcm.length; i += 24000) { r.write(pcm.subarray(i, i + 24000)); await sleep(60); }
        return cutVoice ? r.end(Buffer.alloc(1)) : r.end();        // one byte too many = broken off, as the server says it
      }
      if (u.pathname === '/functions/v1/asker-adam' && b.action === 'hear') { const ms = soundMs(b), w = ms > 700 && ms < 1400 ? hearNext : ''; heard.push({ mode: b.mode, said: b.said || '', ms, w }); return json({ ok: true, text: w, stop: /^وقف/.test(w) }); }
      if (u.pathname === '/functions/v1/asker-adam') { quick.push(b); return json(/بكام|سعر/.test(b.text) ? { ok: true, tool: 'item_info', speak: 'صنف تجربة بتسعين جنيه' + (quick.length > 1 ? ' العلبة' : '') + (quick.long ? '، وده كلام طويل شوية عشان يتقاطع وهو بيتقال لحد ما يخلص خالص' : ''), show: 'صنف تجربة: 90 جنيه', ms: 5 } : { ok: true, handoff: true, tool: 'laptop', speak: '', ms: 5 }); }
      if (u.pathname === '/rest/v1/rpc/ar_adam_ask') { oldWay.push(b.p_body); return json({ ok: true, id: 41, laptop_ok: true }); }
      if (u.pathname === '/rest/v1/rpc/ar_adam_get') return json({ ok: true, status: 'done', reply: { speak: 'رد الطريق القديم', show: 'رد الطريق القديم' } });
      r.writeHead(404); r.end();
    });
    return;
  }
  const f = path.join(repo, decodeURIComponent(u.pathname));
  if (!f.startsWith(repo) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { r.writeHead(404); return r.end(); }
  let body = fs.readFileSync(f);
  if (f.endsWith('asker-nawaqes-arabic.html')) body = body.toString().replace(/<script src="https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase[^"]*"><\/script>/, '<script src="tests/e2e/fake-supabase-ar.js"></script>');
  r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); r.end(body);
});

const adb = (...a) => execFileSync('adb', a, { encoding: 'utf8', maxBuffer: 1 << 26 });
const sh = (c) => adb('shell', c).replace(/\r/g, '');
const shot = (n) => { fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(path.join(OUT, n + '.png'), execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 1 << 27 })); };
const cast = (action, extra) => sh(`am broadcast -n ${PKG}/.ControlReceiver -a com.askerpharmacy.adam.${action} ${extra || ''}`);
const tell = (t) => { const o = cast('ASK', '--es b64 ' + Buffer.from(t).toString('base64')); assert.match(o, /asked/, o); };
const status = () => { try { return JSON.parse(sh(`run-as ${PKG} cat files/status.json`)); } catch (e) { return {}; } };
const log = () => { try { return sh(`run-as ${PKG} cat files/adam.log`); } catch (e) { return ''; } };
const until = async (what, f, ms) => { const end = Date.now() + (ms || 30000); for (;;) { let v = null; try { v = await f(); } catch (e) { v = null; } if (v) return v; if (Date.now() > end) throw new Error('not in time: ' + what + '\nsaid: ' + said.slice(-4).join(' | ') + '\nheard: ' + JSON.stringify(heard.slice(-4)) + '\nstate: ' + JSON.stringify(status()).slice(0, 400)); await sleep(300); } };
const voice = (from, re) => until('said ' + re, () => re.test(said.slice(from).join(' ')), 45000);
const state = (s, ms) => until('state ' + s, () => status().state === s, ms);
const step = (t) => console.log(new Date().toISOString().slice(11, 19) + '  ' + t);

(async () => {
  await new Promise((ok) => server.listen(8123, '0.0.0.0', ok));
  const B = 'http://10.0.2.2:8123';
  adb('install', '-r', process.argv[2]);
  for (const p of ['RECORD_AUDIO', 'POST_NOTIFICATIONS']) sh(`pm grant ${PKG} android.permission.${p}`);
  sh('settings put system screen_off_timeout 1800000');
  assert.match(cast('SET_CONFIG', `--es url ${B} --es api test --es key ${'a'.repeat(64)} --es bot ${B}/asker-nawaqes-arabic.html`), /config ok/);
  sh(`am start -n ${PKG}/.MainActivity`);
  await state('idle', 180000); step('Adam is awake'); shot('1-main');

  // a price: at once, without the conversation
  tell('صنف تجربة بكام'); await voice(0, /بتسعين جنيه/); assert.equal(quick.length, 1); assert.equal(quick[0].talk, true); await state('idle'); step('a price is quick');
  const spoken = () => log().split('\n').filter((x) => /not said to its end/.test(x)).length; assert.equal(spoken(), 0, 'a sentence that was said is known to be said');

  // the page opens out of sight when he calls (the side key); nobody has ever seen it
  sh(`am start -n ${PKG}/.ListenActivity`);
  const [device] = await android.devices(); assert.ok(device, 'no device');
  const wv = await device.webView({ pkg: PKG }, { timeout: 90000 }), page = await wv.page();
  await page.waitForFunction(() => window.AskerApp && window.AskerAskTalk && !document.getElementById('askPanel').classList.contains('hidden'), null, { timeout: 60000 });
  await until('the page is ready', () => status().page === 'ask', 60000);
  await seed(page);
  await page.evaluate(() => { window.__next = {}; window.__fakeInvokes['asker-adam'] = async (b) => { window.__ask.push(JSON.parse(JSON.stringify(b))); return b.action === 'poll' ? { data: { ok: true, status: 'done', ...window.__next }, error: null } : { data: { ok: true, text: '', handoff: true, id: 5, laptop_ok: true }, error: null }; }; });
  const slow = () => page.evaluate(async () => { const t = Date.now(); for (let n = 0; n < 20; n++) await new Promise((r) => setTimeout(r, 50)); return { hidden: document.hidden, ms: Date.now() - t }; });
  let t = await slow(); console.log('out of sight, 20 steps of 50 ms:', JSON.stringify(t)); assert.equal(t.hidden, false); assert.ok(t.ms < 4000, 'the page is not slowed down');
  const answer = (n) => page.evaluate((x) => { window.__next = x; }, n);
  const pay = (a) => answer({ text: 'راجع الكارت.', op: { kind: 'payment', customers: [101], amount: a } });
  const paid = () => page.evaluate(() => window.__tables.ar_temp_sales.map((x) => x.paid));
  const questions = () => page.evaluate(() => window.__ask.filter((b) => b.text).map((b) => b.text));
  // he says nothing: it ends by itself
  await state('idle', 90000); step('the page is open, and the silence ended the call');

  // a question: the answer's own sentence, and he is listened to
  let n = said.length;
  await answer({ text: 'عميل تجربة عليه 800 ج.', say: 'عميل تجربة عليه 800 جنيه.' });
  tell('حساب عميل تجربة كام'); await voice(n, /عميل تجربة عليه/); await state('listening'); assert.equal(status().paged, true); step('a question is answered from the page');
  // a price in the middle of it is quick, and the conversation knows it
  n = said.length; tell('وصنف تجربة بكام'); await voice(n, /بتسعين/); await state('listening'); assert.equal((await questions()).length, 1);
  // he cuts a price (the side key) in the middle of the conversation: he is listened to at once
  n = said.length; quick.long = true; tell('وصنف تاني بكام'); await voice(n, /كلام طويل/); await state('speaking', 10000); sh(`am start -n ${PKG}/.ListenActivity`); await state('listening', 5000); quick.long = false;
  // an operation: the card is read whole, he says yes, it is done once
  n = said.length; await pay(300); tell('سجل دفعة 300 من عميل تجربة'); await voice(n, /أنفّذ/); await state('confirm', 60000);
  assert.match(said.slice(n).join(' '), /عميل تجربة أ/); assert.deepEqual(await paid(), []); assert.match(await page.evaluate(() => window.__ask.filter((b) => b.text)[1].before), /^وصنف تجربة بكام ← صنف تجربة بتسعين جنيه العلبة \/ وصنف تاني بكام ← /);
  n = said.length; tell('أيوه'); await until('the payment', async () => (await paid()).length === 1); assert.deepEqual(await paid(), [300]); await voice(n, /وصل للروبوت/); await state('listening', 60000); step('an operation is done after «أيوه», once');
  // the voice breaks off in the middle of the card: «أيوه» is not enough, it is read again
  n = said.length; cutVoice = true; await pay(400); tell('ودفعة 400'); await state('confirm', 60000); cutVoice = false; assert.ok(spoken() > 0, 'a sentence that broke off is known'); const m = said.length; tell('أيوه'); await voice(m, /أنفّذ/); assert.deepEqual(await paid(), [300], 'a card he did not hear whole is not done'); await state('confirm', 60000);
  // «وقف», heard by the microphone's way (a sound file and the server's words)
  const wav = Buffer.alloc(44 + 32000); wav.write('RIFF', 0); wav.writeUInt32LE(36 + 32000, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(16000, 24); wav.writeUInt32LE(32000, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(32000, 40);
  for (let i = 0; i < 16000; i++) wav.writeInt16LE(Math.round(Math.sin(i / 9) * 6000 * Math.abs(Math.sin(i / 1500))), 44 + i * 2);
  fs.writeFileSync('/tmp/one.wav', wav); adb('push', '/tmp/one.wav', '/data/local/tmp/one.wav'); sh(`run-as ${PKG} cp /data/local/tmp/one.wav files/one.wav`);
  const feed = (w) => { hearNext = w; cast('FEED', '--es file one.wav'); };
  feed('وقف'); await state('idle', 20000); await sleep(1500); assert.deepEqual(await paid(), [300]); assert.ok(heard.length >= 1); assert.equal(status().paged, false); step('a card that broke off is read again; «وقف» does nothing');

  // the screen off: the same
  sh('input keyevent KEYCODE_SLEEP'); await sleep(4000); assert.match(sh('dumpsys power | grep mWakefulness='), /Asleep|Dozing/);
  t = await slow(); console.log('screen off:', JSON.stringify(t)); assert.ok(t.ms < 4000);
  sh(`run-as ${PKG} rm -rf cache/voice`);        // (a sentence kept on the phone is said without asking the server, and is not counted here)
  n = said.length; tell('أيوه'); await voice(n, /أنفّذ/); await state('confirm', 60000); assert.deepEqual(await paid(), [300], 'a yes to nothing only reads the card again');
  tell('أيوه'); await until('the second payment', async () => (await paid()).length === 2); assert.deepEqual(await paid(), [300, 400]); await state('listening', 60000); feed('خلاص'); await state('idle', 30000); step('the same with the screen off');

  // on the screen: his own conversation with its cards, in the place between the phone's bars
  sh('input keyevent KEYCODE_WAKEUP'); sh('wm dismiss-keyguard'); await sleep(1500);
  sh(`am start -n ${PKG}/.PageActivity`); await sleep(4000); shot('2-page');
  const see = await page.evaluate(() => ({ w: innerWidth, h: innerHeight, over: document.documentElement.scrollWidth - document.documentElement.clientWidth, cards: document.querySelectorAll('#akChat .ak-op').length, form: document.getElementById('akForm').getBoundingClientRect().bottom }));
  console.log('on the screen:', JSON.stringify(see)); assert.ok(see.cards >= 2); assert.ok(see.over <= 0);
  // he begins it from the page itself, and answers by voice; then he leaves the screen and it goes on
  n = said.length; await pay(500); await page.evaluate(() => document.getElementById('akTalk').click()); await state('listening', 30000); tell('دفعة 500'); await state('confirm', 60000); shot('3-card');
  sh('input keyevent KEYCODE_HOME'); await sleep(2500); t = await slow(); console.log('behind another app:', JSON.stringify(t)); assert.equal(t.hidden, false); assert.ok(t.ms < 4000);
  tell('أيوه'); await until('the third payment', async () => (await paid()).length === 3); await state('listening', 60000); feed('خلاص'); await state('idle', 30000); step('on the screen and behind it');

  // «أيوه» heard OVER the sentence before a card: the card is read, nothing is done
  sh(`am start -n ${PKG}/.ListenActivity`); await state('listening', 30000);
  n = said.length; await answer({ text: 'راجع الكارت.', say: 'دفعة لعميل تجربة، وده كلام طويل شوية عشان يتقاطع وهو بيتقال لحد ما يخلص خالص.', op: { kind: 'payment', customers: [101], amount: 600 } });
  tell('دفعة 600'); await voice(n, /عشان يتقاطع/); await sleep(900); feed('أيوه يا آدم نفذ');
  await voice(n, /ستمية.*أنفّذ/); await state('confirm', 60000); assert.equal((await paid()).length, 3, 'an «أيوه» over the voice is not for the card');
  feed('وقف'); await state('idle', 20000); step('«أيوه» over the voice does nothing');

  // signed out: the old way answers, and he is asked once to sign in
  await page.evaluate(async () => { await window.AskerApp.client.auth.signOut(); window.__fakeAuth('SIGNED_OUT'); }); await until('signed out', () => status().page === 'login', 30000);
  n = said.length; const o = oldWay.length; tell('مبيعات امبارح كام'); await voice(n, /رد الطريق القديم/); assert.ok(oldWay.length > o); await state('idle', 30000);
  assert.match(sh('dumpsys notification --noredact'), /سجّل دخولك هنا مرة واحدة/); step('signed out: the old way');

  const l = log(); console.log(l.split('\n').slice(-90).join('\n'));
  const crash = adb('logcat', '-d', '-t', '4000').split('\n').filter((x) => /FATAL EXCEPTION|Process: com\.askerpharmacy\.adam/.test(x)); assert.deepEqual(crash, [], 'no crash');
  console.log('SMOKE OK'); await device.close(); server.close(); process.exit(0);
})().catch((e) => { console.error('SMOKE FAILED', e); try { shot('failed'); console.log(log().split('\n').slice(-120).join('\n')); console.log(adb('logcat', '-d', '-t', '3000').split('\n').filter((x) => /AndroidRuntime|askerpharmacy|chromium/i.test(x)).slice(-60).join('\n')); } catch (x) { /* no phone */ } process.exit(1); });
