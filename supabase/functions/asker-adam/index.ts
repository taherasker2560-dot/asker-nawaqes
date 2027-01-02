// Function asker-adam: Adam's FAST brain on the server (owner 2026-11-17: «يلا بينا نظبط آدم عشان نستغله»; earlier «مش صنم … ياخد ويدي
// معايا» and «كلود بيقعد يفكر … مش مسعف في الشغل»). Design: Hub\adam\ADAM_V2_DESIGN.md.
//   POST {text, history?: [{who: 'me'|'adam', text}], ctx?}   header x-adam-key: Adam's 64-hex device key (phone or laptop)
//   -> {speak, show, do_now?, open?, walk?, ctx?, end?, handoff?, ms, tool?}
//   POST {action: 'models'}   -> the text models this Gemini key can use
//   POST {action: 'hear', audio: base64, mime, mode: 'idle'|'convo', vp?}   («آدم 3», 2026-11-17) -> {text, to, rest, verb}: what he said
//        (Gemini listens to the sound); in 'idle' also whether it is meant for Adam: his name first (to 'name') or a «… لي» command
//        (to 'command', «بيع لي / افتح لي / ادفع لي»); anything else (him talking to customers and staff) is to null = ignored.
//   {text, idle: true}: a «لي» command heard without the name: only a real answer is given; small talk, «not found» and handovers
//        that do not record anything come back {ignore: true} (he was not talking to Adam).
//   The ONE thing written: the «لي» words he adds by voice («زوّد أمر اطبع لي»), in storage asker-private/adam/commands.json.
// One HTTP call, no queue: a fast Gemini text model picks ONE tool, this code reads the bot's own tables (synced from PharmaFly every
// ~10 minutes) and writes the Egyptian answer itself. Questions it cannot answer with its tools, and EVERYTHING that records or sends
// (payments, sales, transfers, messages, calls, purchase orders) come back as {handoff: true}: the phone then asks the laptop through
// the old queue, where the spoken-«أيوه» gate lives. This function only READS the pharmacy's tables; it never writes to them.
// ONE brain by voice too (owner 2026-12-31): with the laptop awake a question goes to the brain of «اسأل السيستم». Answered here at once: the price or
// stock of a product, how much an account's balance is (a customer may be waiting), opening a page, a list read item by item, a greeting. Laptop off or
// busy: the tools here answer, as before. What was said before a handed-over question is kept in storage asker-private/adam/talk.json (the queue
// only knows the laptop's own answers), and the laptop reads it with {action: 'before', text}.
//   POST {action: 'note', id, notes: [..]}   (the laptop's key only, owner 2026-12-31: «يتفاعل معايا زيك انت»): what the brain is doing now for a TYPED question that is
//        waiting; `poll` shows the lines on the page until the answer comes. Only a row still being worked on is touched.
// Secrets: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, GEMINI_API_KEY (same as asker-voice), GEMINI_TEXT_MODEL (optional).
// Deploy with --no-verify-jwt (the phone has no sign-in); the device key is checked with ar_adam_role.
type Env = Record<string, string | undefined>;
type Json = Record<string, unknown>;
type Turn = { who?: unknown; text?: unknown };

// the fast «lite» text model this key has (2026-11-17: there is no 3.8 lite text model; the env GEMINI_TEXT_MODEL can change it)
export const TEXT_MODEL = 'gemini-3.5-flash-lite';
// the typed question box: measured on the live page 12-21 over 40 sentences each, the lite model chose the right tool every time with the understanding step at about 0.6 s (max 1.5 s); the bigger «gemini-flash-latest» also chose right but took about 2 s (max 12 s, and a 12 s one timed out and went to the laptop). The request may name another Gemini model to compare; env GEMINI_WEB_MODEL changes the default without code.
export const WEB_MODEL = 'gemini-3.5-flash-lite';
// the warehouses' codes in ar_item_buys, said by their names (only the sure ones; any other code is said as it is)
export const SUPPLIERS: Record<string, string> = {
  ELFATH: 'الفتح', FATH: 'الفتح', IBNSINA: 'ابن سينا', SINA: 'سينا', NEWCITY: 'نيو سيتي', AMG: 'إيه إم جي', REDA: 'رضا',
  PHARMA: 'فارما', PMM: 'فارما مول', DOC: 'الدكتور',
};
// warehouses whose PharmaFly name is English: the spoken (normalized) Arabic name → a piece of the English one
export const VENDOR_ALIASES: Record<string, string> = {
  'ابن سينا': 'IBN SINA', 'ابن سيناء': 'IBN SINA', 'فارما': 'pharmaoverseas', 'فارما اوفرسيز': 'pharmaoverseas',
  'ايه ام جي': 'A M group', 'اي ام جي': 'A M group', 'ايه ام جروب': 'A M group', 'نيو سيتي': 'new city',
};
// «افتح X»: the bot's pages by the words he uses (the same lists as the laptop's AdamFast.ps1), so it opens at once without Gemini
const PAGE_WORDS: [string, string][] = ([
  ['drafts', ['الطلبيات', 'طلبيات', 'الطلبيه', 'مسودات الطلبيات', 'طلبيات المخازن', 'الطلبات']],
  ['storeorders', ['طلبات الموقع', 'طلبات المتجر', 'طلبات الاونلاين']],
  ['short', ['النواقص', 'نواقص', 'النواقص العامه', 'قايمه النواقص', 'قائمه النواقص']],
  ['bags', ['الحقائب', 'حقائب', 'الشنط', 'الحقايب']],
  ['read', ['الوارد', 'وارد', 'رسايل المخازن']],
  ['docs', ['الفواتير', 'فواتير', 'فواتير المشتريات']],
  ['suppliers', ['قوايم المخازن', 'قوائم المخازن', 'لستات المخازن']],
  ['stock', ['المخزون', 'مخزون', 'الاستوك', 'الستوك']],
  ['count', ['الجرد', 'جرد']],
  ['expiry', ['الصلاحيات', 'صلاحيات', 'الاكسباير']],
  ['customers', ['العملاء', 'عملاء', 'الزباين', 'حسابات العملاء']],
  ['vendors', ['الموردين', 'موردين', 'حسابات الموردين', 'حسابات المخازن']],
  ['ops', ['العمليات', 'عمليات']],
  ['sales', ['المبيعات', 'مبيعات', 'حركه البيع']],
  ['tempsale', ['البيع المؤقت', 'بيع مؤقت']],
  ['care', ['رسايل العملاء', 'خدمه العملاء', 'الرسايل']],
  ['reports', ['التقارير', 'تقارير']],
  ['profit', ['الربح', 'الارباح', 'الربح والهامش', 'الهامش']],
  ['dayclose', ['تقفيل اليوم', 'التقفيل']],
  ['cash', ['الخزن', 'الخزنه', 'الخزنات']],
  ['pay', ['المدفوعات', 'مدفوعات']],
  ['stockval', ['قيمه المخزون']],
  ['overstock', ['الاوفر ستوك', 'الاوفرستوك', 'اوفر ستوك']],
  ['retlist', ['كشف المرتجعات']],
  ['season', ['قبل الموسم']],
  ['home', ['الرئيسيه', 'الصفحه الرئيسيه', 'البوت', 'السيستم']],
] as [string, string[]][]).flatMap(([tab, ws]) => ws.map((w) => [w, tab] as [string, string]));
/** «افتح الطلبيات» → «drafts»; null when the sentence is more than «افتح + a page». */
export function pageOf(text: string): string | null {
  const n = norm(text).replace(/^(افتحلي|افتح لي|افتح|افتحي|وريني|روح علي|روح ل|روح|ادخل علي|ادخل|اعرض)\s+/, '')
    .replace(/^(صفحه|قسم|تاب)\s+/, '').trim();
  if (n === norm(text)) return null;
  for (const [w, tab] of PAGE_WORDS) if (n === w) return tab;
  return null;
}
export const MAX_TEXT = 400;
// the sound of one sentence (base64): 20 s of AAC is ~110 000 characters, of 16 kHz WAV ~860 000
export const MAX_AUDIO = 1_400_000;
const AUDIO_TYPES = new Set(['audio/aac', 'audio/wav', 'audio/ogg', 'audio/flac', 'audio/mp3', 'audio/mpeg']);
const KEY_RE = /^[0-9a-f]{64}$/;
const MODEL_RE = /^gemini-[a-z0-9.\-]{1,60}$/;
// «آدم 3»: every sentence HE says goes through «hear» (others' voices are stopped on the phone by his voiceprint), so more calls a minute
const TIMEOUT_MS = 10000, GEMINI_TIMEOUT_MS = 12000, PER_MINUTE = 120, BAGS_TTL_MS = 5 * 60 * 1000;

// ---------- «آدم 3»: is this sentence meant for Adam? ----------
// Owner 2026-11-17: «كلمة بيع لي، كلمة افتح لي، كلمة ادفع لي … ممكن اقول بيع للشباب اللي عندي … فإما يبقى مربوط بـ«لي»، أو اقول له
// آدم يرد عليا ينتبه لكلامي». A «… لي» command (an order to HIM: «بيع لي»، «افتحلي»، «بيعهولي») is for Adam; «بيع للشباب» is not.
export const COMMAND_VERBS = ['بيع', 'افتح', 'ادفع', 'اقرا', 'قول', 'شوف', 'دور', 'سجل', 'اكتب', 'ابعت', 'اطلب', 'حول', 'احسب', 'طلع',
  'اعرض', 'هات', 'جيب', 'اعمل', 'نزل', 'ضيف', 'زود', 'شيل', 'كلم', 'رن', 'اتصل', 'حضر', 'جهز', 'راجع', 'عد', 'اجرد', 'دخل', 'حط', 'ذكر', 'اطبع'];
// the ones that record or send: such a command goes to the laptop (where the spoken «أيوه» gate is) even when no fast tool fits
export const WRITE_VERBS = new Set(['بيع', 'ادفع', 'سجل', 'اكتب', 'ابعت', 'اطلب', 'حول', 'نزل', 'ضيف', 'زود', 'شيل', 'كلم', 'رن', 'اتصل', 'عد', 'اجرد', 'دخل', 'حط', 'ذكر', 'اعمل', 'اطبع']);
const SPECIAL_COMMANDS = new Map([['وريني', 'وري'], ['اديني', 'ادي'], ['قوليلي', 'قول'], ['ذكرني', 'ذكر'], ['فكرني', 'ذكر']]);
/** The command verb of a «… لي» order in the sentence («بيع لي»، «بيعلي»، «بيعهولي»، «قولي»), or null. [extra] = the words he added. */
export function commandVerb(text: string, extra: string[] = []): string | null {
  const toks = norm(text).split(' ').filter(Boolean);
  const verbs = [...COMMAND_VERBS, ...extra.map((v) => norm(v))].filter((v) => v.length >= 2);
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    if (SPECIAL_COMMANDS.has(t)) return SPECIAL_COMMANDS.get(t) as string;
    for (const v of verbs) {
      if (t === v && (toks[i + 1] === 'لي' || toks[i + 1] === 'ليا')) return v;
      if (t.length <= v.length || !t.startsWith(v)) continue;
      const rest = t.slice(v.length);
      if (/^(ه|ها|هو|هم)?(لي|ليا)$/.test(rest)) return v;
      if (v.endsWith('ل') && /^(ي|يا)$/.test(rest)) return v;   // «قولي» = قول + لي، «سجلي»
      // «بيعي علبة» (11-17: Gemini wrote «بيع لي» so): an order to Adam, unless it is to someone («بيعي للشباب»، «افتحي لمحمد»)
      if (rest === 'ي' && toks[i + 1] && !/^ل/.test(toks[i + 1])) return v;
    }
  }
  return null;
}
const isName = (w?: string) => !!w && /^(ادم|adam|ادام|يادم)$/.test(w);
/** He called Adam: what he asked after the name («آدم، بانادول بكام» → «بانادول بكام»; «آدم» / «بقولك يا آدم» → ''), or null. */
export function nameCall(text: string): string | null {
  const ws = String(text || '').trim().split(/\s+/).filter(Boolean);
  const n = ws.map((w) => norm(w));
  // «عدم» first = «آدم» misheard (11-17: «عدم الفازل بكام؟»); only as the first word
  const k = n[0] === 'يا' && isName(n[1]) ? 2 : (isName(n[0]) || (n[0] === 'عدم' && ws.length > 1)) ? 1 : 0;
  if (k) return ws.slice(k).join(' ').replace(/^[،,.\s]+/, '').trim();
  if (ws.length <= 3 && isName(n[n.length - 1])) return '';
  return null;
}
/** Who the sentence is for: Adam by name, Adam by a «لي» command, or nobody (null: he was talking to someone else). */
export function addressed(text: string, extra: string[] = []): { to: 'name' | 'command' | null; text: string; verb?: string } {
  const nc = nameCall(text);
  if (nc !== null) return { to: 'name', text: nc };
  const v = commandVerb(text, extra);
  return v ? { to: 'command', text, verb: v } : { to: null, text };
}

// the «لي» words he adds by voice: one small file in storage (read every 5 minutes)
const CMD_PATH = '/storage/v1/object/asker-private/adam/commands.json';
let cmdCache: { at: number; verbs: string[] } | null = null;
export function _resetCommands() { cmdCache = null; }
async function extraVerbs(c: Ctx, now: number): Promise<string[]> {
  if (cmdCache && now - cmdCache.at < 5 * 60 * 1000) return cmdCache.verbs;
  const r = await c.fetch(c.base + CMD_PATH, { headers: serviceHeaders(c.key), signal: AbortSignal.timeout(TIMEOUT_MS) }).catch(() => null);
  const j = r && r.ok ? await r.json().catch(() => null) as { verbs?: unknown } | null : null;
  const verbs = j && Array.isArray(j.verbs) ? j.verbs.map((v) => norm(String(v))).filter((v) => v.length >= 2).slice(0, 100) : [];
  cmdCache = { at: now, verbs };
  return verbs;
}
async function addVerb(c: Ctx, verb: string, now: number): Promise<boolean> {
  const list = [...await extraVerbs(c, now)];
  if (list.includes(verb) || COMMAND_VERBS.includes(verb)) return true;
  list.push(verb);
  const r = await c.fetch(c.base + CMD_PATH, {
    method: 'POST', headers: { ...serviceHeaders(c.key), 'Content-Type': 'application/json', 'x-upsert': 'true' },
    body: JSON.stringify({ verbs: list, updated_at: new Date(now).toISOString() }), signal: AbortSignal.timeout(TIMEOUT_MS),
  }).catch(() => null);
  if (!r || !r.ok) return false;
  cmdCache = { at: now, verbs: list };
  return true;
}
// what was said before the last handed-over sentence: the queue's row holds only the sentence, and the laptop would not know which product «اشترينا منين» means
const TALK_PATH = '/storage/v1/object/asker-private/adam/talk.json', TALK_TTL_MS = 10 * 60 * 1000;
type Said = { who: string; text: string };
async function saveTalk(c: Ctx, text: string, history: Said[], now: number): Promise<void> {
  if (!history.length) return;   // nothing before it: an older file never matches this sentence's time and words
  await c.fetch(c.base + TALK_PATH, {
    method: 'POST', headers: { ...serviceHeaders(c.key), 'Content-Type': 'application/json', 'x-upsert': 'true' },
    body: JSON.stringify({ at: new Date(now).toISOString(), text, history }), signal: AbortSignal.timeout(TIMEOUT_MS),
  }).catch(() => null);
}
async function talkBefore(c: Ctx, text: string, now: number): Promise<{ history: unknown[] }> {
  const r = await c.fetch(c.base + TALK_PATH, { headers: { ...serviceHeaders(c.key), 'Cache-Control': 'no-cache' }, signal: AbortSignal.timeout(TIMEOUT_MS) }).catch(() => null);
  const j = r && r.ok ? await r.json().catch(() => null) as { at?: string; text?: string; history?: unknown } | null : null;
  const age = now - Date.parse(String(j?.at || ''));
  if (!j || !(age < TALK_TTL_MS) || norm(String(j.text || '')) !== norm(text)) return { history: [] };
  return { history: Array.isArray(j.history) ? j.history : [] };
}
// «زوّد أمر اطبع لي» / «ضيف كلمة اطبعلي»
const ADD_COMMAND = /^(?:يا ادم )?(?:زود|ضيف|زودلي|ضيفلي)\s+(?:امر|الامر|كلمه|الكلمه)\s+(\S+)/;

const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
const serviceHeaders = (k: string): Record<string, string> => k.startsWith('sb_') ? { apikey: k } : { Authorization: 'Bearer ' + k, apikey: k };

// ---------- Arabic text helpers ----------
/** Letters that are written several ways become one («أحمد» = «احمد», «يوميه» = «يومية», «مستشفى» = «مستشفي»). */
export function norm(s: string): string {
  return String(s || '').toLowerCase()
    .replace(/[ً-ْـ]/g, '')          // harakat and tatweel
    .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[^\p{L}\p{Nd}% .]/gu, ' ').replace(/\s+/g, ' ').trim();
}
const STOP = new Set(['سعر', 'بكام', 'كام', 'عندنا', 'موجود', 'الموجود', 'صنف', 'الصنف', 'رصيد', 'حساب', 'دوا', 'دواء', 'عن', 'في', 'من', 'يا', 'ال']);
/** The words of a spoken name, each as a PostgREST ilike pattern where every letter written several ways matches any of them. */
const nameWords = (q: string) => norm(q).split(' ').filter((w) => w.length >= 2 && !STOP.has(w) && !/^[\d.%]+$/.test(w)).slice(0, 4);
export function words(q: string): string[] {
  // numbers are left out of the search (the names keep Arabic-Indic digits, «٤٠»); they only rank the matches (rankByNumber).
  // A vowel letter at the start or the end may be missing or extra («وبيديا» = «بيديا»: the «و» of «and»), inside it is any one letter.
  return nameWords(q).map((w) => w.replace(/^[اوي]+/, '*').replace(/[اويه]+$/, '*').replace(/[اوي]/g, '_').replace(/^\*|\*$/g, '*'))
    .map((w) => w.replace(/\*+/g, '*')).filter((w) => w.replace(/[*_]/g, '').length >= 2);
}
/** Looser: only the word's consonants, in order, anything between them («بنادول» finds «بانادول»). Used when [words] finds nothing. */
export function skeleton(q: string): string[] {
  return nameWords(q).map((w) => w.replace(/[اويهء]/g, '')).filter((w) => w.length >= 2).map((w) => w.split('').join('*'));
}
const toIndic = (s: string) => s.replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);
/** The numbers he said («زوركال 40»), in both digit forms, to put the right strength first. */
function rankByNumber(q: string, name: string): number {
  const nums = norm(q).split(' ').filter((w) => /^\d+(\.\d+)?$/.test(w));
  return nums.filter((n) => name.includes(n) || name.includes(toIndic(n))).length;
}
const ilikeAll = (col: string, ws: string[]) => 'and=(' + ws.map((w) => col + '.ilike.*' + w + '*').join(',') + ')';
/** «9.5» → «9.5», «3» → «3»: the phone turns the digits into Egyptian words. */
const num = (x: number) => (Math.round(x * 10) / 10).toString();
const money = (x: number) => Math.round(x).toLocaleString('en-US').replace(/,/g, ' ');

// ---------- the bot's data (service role, read only) ----------
type Ctx = { base: string; key: string; fetch: typeof fetch };
async function rest(c: Ctx, path: string, count = false): Promise<{ rows: Json[]; total: number; err?: boolean }> {
  const r = await c.fetch(c.base + '/rest/v1/' + path, {
    headers: { ...serviceHeaders(c.key), ...(count ? { Prefer: 'count=exact' } : {}) }, signal: AbortSignal.timeout(TIMEOUT_MS),
  }).catch(() => null);
  if (!r || !r.ok) return { rows: [], total: 0, err: true };   // a failed read (timeout...) is not an empty table: callers that count say so
  const rows = await r.json().catch(() => []) as Json[];
  const cr = r.headers.get('content-range') || '';
  const total = count ? Number(/\/(\d+)$/.exec(cr)?.[1] || rows.length) : rows.length;
  return { rows: Array.isArray(rows) ? rows : [], total };
}

let bagsCache: { at: number; data: Json | null } = { at: 0, data: null };
/** The bags file the laptop uploads (asker-private/alerts/alerts.json), kept 5 minutes in this copy of the function. */
async function bags(c: Ctx, now: number): Promise<Json | null> {
  if (bagsCache.data && now - bagsCache.at < BAGS_TTL_MS) return bagsCache.data;
  const r = await c.fetch(c.base + '/storage/v1/object/asker-private/alerts/alerts.json', {
    headers: serviceHeaders(c.key), signal: AbortSignal.timeout(TIMEOUT_MS),
  }).catch(() => null);
  const j = r && r.ok ? await r.json().catch(() => null) as Json | null : null;
  if (j) bagsCache = { at: now, data: j };
  return j || bagsCache.data;
}
export function _resetCache() { bagsCache = { at: 0, data: null }; }

type BagItem = { id: number; name: string; have: number; sold30: number; need: number };
type Bag = { id: string; name: string; items: BagItem[] };
function bagList(j: Json | null): Bag[] {
  const list = ((j?.bags as Json | undefined)?.list || []) as Json[];
  return list.map((b) => ({
    id: String(b.id), name: String(b.name || ''),
    items: ((b.items || []) as Json[]).map((x) => ({ id: Number(x.id), name: String(x.name || ''), have: Number(x.have || 0), sold30: Number(x.sold30 || 0), need: Number(x.need || 0) })),
  }));
}
/** Which bag a spoken name means: the daily one by its usual words, else the one whose name holds all the words. */
export function findBag(all: Bag[], said: string): Bag | null {
  const n = norm(said);
  if (/يومي|يوميه|سبيد|speed/.test(n) || !n) return all.find((b) => b.id === '2428') || null;
  if (/كل الشركات|الشركات/.test(n)) return all.find((b) => b.id === 'pv') || null;
  const ws = n.split(' ').filter((w) => w.length >= 2 && !['حقيبه', 'شنطه', 'نواقص', 'بتاعه', 'بتاع'].includes(w));
  if (!ws.length) return null;
  const hits = all.filter((b) => ws.every((w) => norm(b.name).includes(w)));
  return hits.length === 1 ? hits[0] : null;
}
/** Arabic names for item ids (ar_stock / ar_store_items), for the voice. */
async function arabicNames(c: Ctx, ids: number[]): Promise<Map<number, string>> {
  const m = new Map<number, string>();
  if (!ids.length) return m;
  const q = 'in.(' + ids.slice(0, 60).join(',') + ')';
  for (const r of (await rest(c, 'ar_stock?select=item_id,arabic_name&item_id=' + q)).rows) if (r.arabic_name) m.set(Number(r.item_id), String(r.arabic_name));
  const left = ids.filter((i) => !m.has(i));
  if (left.length) for (const r of (await rest(c, 'ar_store_items?select=id,arabic_name&id=in.(' + left.slice(0, 60).join(',') + ')')).rows) if (r.arabic_name) m.set(Number(r.id), String(r.arabic_name));
  return m;
}
/** A spoken name: the Arabic one without the pack size («زوركال ٤٠ مجم ١٤ قرص» → «زوركال ٤٠ مجم»), else the English one. */
function spoken(ar: string | undefined, en: string): string {
  const a = String(ar || '').replace(/\s*[٠-٩\d]+\s*(قرص|اقراص|أقراص|كبسول|كبسوله|امبول|أمبول|فيال|لبوس|كيس|اكياس|أكياس)\s*$/u, '').trim();
  return a || String(en || '').trim();
}

// ---------- the tools ----------
/** speak is said OUT LOUD where customers stand: never an amount of money in it (owner 2026-12-02 «مينفعش العملا يسمعوها»); the amounts go in `show`, and `quiet` tells the page that `show` is the real answer. */
type Answer = { speak: string; show?: string; quiet?: boolean; do_now?: Json[]; open?: Json; walk?: Json; ctx?: Json; end?: boolean; handoff?: boolean };
const PAGES: Record<string, string> = {
  home: 'الرئيسية', short: 'النواقص', read: 'الوارد', drafts: 'الطلبيات', docs: 'الفواتير', suppliers: 'قوايم المخازن', stock: 'المخزون',
  count: 'الجرد', expiry: 'الصلاحيات', customers: 'العملاء', vendors: 'الموردين', ops: 'العمليات', storeorders: 'طلبات الموقع',
  sales: 'المبيعات', tempsale: 'البيع المؤقت', care: 'رسايل العملاء', bags: 'الحقائب',
  reports: 'التقارير', day: 'اليوم', profit: 'الربح والهامش', dayclose: 'تقفيل اليوم', cash: 'الخزن', pay: 'المدفوعات', stockval: 'قيمة المخزون', overstock: 'الأوفر ستوك',
  itemmove: 'حركة صنف', retlist: 'كشف المرتجعات', season: 'قبل الموسم',
};

// ---------- finding a product by a SPOKEN name (owner 2026-11-17: «جيست رنين» was heard for «جاست ريج» and a wrong product was said
// with confidence) ----------
// All the product names (in stock + the store list) are kept in this copy of the function for 20 minutes and scored against what was
// heard, letter by letter and by consonants only. Sure → the answer; close → «تقصد X؟» (his «أيوه» answers it); else «مش لاقي».
type Cat = { id: number; name: string; ar: string; toks: string[]; pop: number; inStock: boolean };
let catCache: { at: number; items: Cat[] } = { at: 0, items: [] };
const CAT_TTL_MS = 20 * 60 * 1000;
const tok = (s: string) => norm(s).replace(/[\d.%]+/g, ' ').split(' ').filter((w) => w.length >= 2).map((w) => w.replace(/^(وال|ال|و)(?=\S{3})/, ''));
const skel = (w: string) => w.replace(/[اويهءة]/g, '');
function lev(a: string, b: string): number {
  if (a === b) return 0;
  const m = a.length, n = b.length;
  if (!m || !n) return Math.max(m, n);
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
}
/** How alike two spoken/written words are, 0..1: the letters, or the consonants only (vowels are often dropped or misheard). */
export function wordSim(q: string, n: string): number {
  if (!q || !n) return 0;
  if (q === n) return 1;
  if (q.length >= 3 && (n.startsWith(q) || q.startsWith(n) && n.length >= 3)) return 0.92;
  const s1 = 1 - lev(q, n) / Math.max(q.length, n.length);
  const a = skel(q), b = skel(n);
  const s2 = a && b ? (1 - lev(a, b) / Math.max(a.length, b.length)) * 0.95 : 0;
  return Math.max(s1, s2);
}
/** A name's score for what was heard: each heard word matched to its best word in the name, averaged. */
export function nameScore(heard: string[], toks: string[]): number {
  if (!heard.length || !toks.length) return 0;
  let s = 0;
  for (const h of heard) { let best = 0; for (const t of toks) { const v = wordSim(h, t); if (v > best) best = v; } s += best; }
  return s / heard.length;
}
async function pages(c: Ctx, path: string, n: number): Promise<Json[]> {
  const all = await Promise.all(Array.from({ length: n }, (_, i) => rest(c, path + '&offset=' + i * 1000 + '&limit=1000')));
  return all.flatMap((r) => r.rows);
}
/** The pages from page [from] on (page 0 came with the count). null when ANY page failed: a missing page would silently make every total smaller (live 12-21: the same question gave a smaller number the first time). */
async function pagesFrom(c: Ctx, path: string, from: number, n: number): Promise<Json[] | null> {
  const all = await Promise.all(Array.from({ length: Math.max(0, n - from) }, (_, i) => rest(c, path + '&offset=' + (from + i) * 1000 + '&limit=1000')));
  return all.some((r) => r.err) ? null : all.flatMap((r) => r.rows);
}
async function catalog(c: Ctx, now: number): Promise<Cat[]> {
  if (catCache.items.length && now - catCache.at < CAT_TTL_MS) return catCache.items;
  const [stock, store] = await Promise.all([
    pages(c, 'ar_stock?select=item_id,name,arabic_name&order=item_id', 7),
    pages(c, 'ar_store_items?select=id,name,arabic_name,popular_rank&arabic_name=not.is.null&order=id', 10),
  ]);
  const pop = new Map<number, number>(), byId = new Map<number, Cat>();
  for (const r of store) if (r.popular_rank != null) pop.set(Number(r.id), Number(r.popular_rank));
  for (const r of stock) { const id = Number(r.item_id), ar = String(r.arabic_name || ''); byId.set(id, { id, name: String(r.name || ''), ar, toks: tok(ar || String(r.name || '')), pop: pop.get(id) ?? 1e9, inStock: true }); }
  for (const r of store) { const id = Number(r.id); if (!byId.has(id)) byId.set(id, { id, name: String(r.name || ''), ar: String(r.arabic_name || ''), toks: tok(String(r.arabic_name || '')), pop: pop.get(id) ?? 1e9, inStock: false }); }
  const items = [...byId.values()].filter((x) => x.toks.length);
  if (items.length) catCache = { at: now, items };
  return items;
}
export function _setCatalog(items: Cat[], at: number) { catCache = { at, items }; }
export function _cat(id: number, name: string, ar: string, pop: number, inStock: boolean): Cat { return { id, name, ar, toks: tok(ar || name), pop, inStock }; }
// «كونكور خمسة» (2026-12-31: it was matched as a word and another product was offered): the strength said in words is a number, like «كونكور 5».
// Never the first word, and not «مية» (a name can be «مية …»).
const SAID_NUM: Record<string, number> = { 'واحد': 1, 'اتنين': 2, 'اثنين': 2, 'تلاته': 3, 'ثلاثه': 3, 'اربعه': 4, 'خمسه': 5, 'سته': 6, 'سبعه': 7, 'تمانيه': 8, 'تمنيه': 8, 'ثمانيه': 8, 'تسعه': 9, 'عشره': 10,
  'اتناشر': 12, 'خمستاشر': 15, 'عشرين': 20, 'تلاتين': 30, 'ثلاثين': 30, 'اربعين': 40, 'خمسين': 50, 'ستين': 60, 'سبعين': 70, 'تمانين': 80, 'تسعين': 90, 'ميتين': 200, 'متين': 200, 'تلتميه': 300, 'ربعميه': 400,
  'خمسميه': 500, 'ستميه': 600, 'سبعميه': 700, 'تمنميه': 800, 'الف': 1000 };
export function saidNumbers(heard: string): string {
  const w = norm(heard).split(' '), out: string[] = [];
  for (let i = 0; i < w.length; i++) {
    const v = i && Object.hasOwn(SAID_NUM, w[i]) ? SAID_NUM[w[i]] : null;
    if (v === null) { out.push(w[i]); continue; }
    // «خمسة وعشرين» = 25
    const t = v < 10 && w[i + 1]?.startsWith('و') && Object.hasOwn(SAID_NUM, w[i + 1].slice(1)) ? SAID_NUM[w[i + 1].slice(1)] : 0;
    if (t >= 20 && t <= 90) { out.push(String(t + v)); i++; } else out.push(String(v));
  }
  return out.join(' ');
}
export const SURE = 0.82, CLOSE = 0.6;
/** The best products for a spoken name: [{item, score}], the strength he said and the best sellers first among equal scores. */
export function findItems(cat: Cat[], said: string): { it: Cat; score: number }[] {
  const heard = saidNumbers(said);
  const hw = tok(heard).filter((w) => !STOP.has(w));
  if (!hw.length) return [];
  const scored: { it: Cat; score: number }[] = [];
  for (const it of cat) { const s = nameScore(hw, it.toks); if (s >= CLOSE) scored.push({ it, score: s }); }
  const bucket = (s: number) => Math.floor(s / 0.04);   // scores this close count as equal
  scored.sort((a, b) => (bucket(b.score) - bucket(a.score))
    || (rankByNumber(heard, b.it.ar || b.it.name) - rankByNumber(heard, a.it.ar || a.it.name))
    || (a.it.pop - b.it.pop) || (b.score - a.score) || ((a.it.ar || a.it.name).length - (b.it.ar || b.it.name).length));
  return scored.slice(0, 6);
}

// What may be SAID about a product (owner 2026-11-17: «لما اساله على الصنف قدام الزباين … يقول لي الصنف والسعر الجمهور بس … ما ينفعش يقول لي
// بتشتري منين ولا الخصم … قدام الناس ما ينفعش»): by default ONLY the name and the public price. The stock, the expiry and the last
// purchase (supplier, date, discount) only when he asks for that very thing.
type Want = 'price' | 'stock' | 'last_buy' | 'expiry' | 'all';
const WANTS = ['price', 'stock', 'last_buy', 'expiry', 'all'];
/** What is said about one product: the name and the public price, and only what he asked for on top. */
async function itemAnswer(c: Ctx, id: number, want: Want, now: number, others: Cat[] = []): Promise<Answer> {
  const st = (await rest(c, 'ar_stock?select=item_id,name,arabic_name,price,packs,units,parts,exp_near&item_id=eq.' + id)).rows[0];
  const si = st ? null : (await rest(c, 'ar_store_items?select=id,name,arabic_name,price&id=eq.' + id)).rows[0];
  const it = st || si;
  if (!it) return { speak: 'مش لاقي الصنف ده' };
  const nm = spoken(it.arabic_name as string, it.name as string);
  const parts = Number(it.parts || 1) >= 1 ? Number(it.parts || 1) : 1;
  const have = st ? Number(st.packs || 0) + Number(st.units || 0) / parts : 0;
  const bits: string[] = [];
  bits.push(nm + (Number(it.price) > 0 ? ': ' + num(Number(it.price)) + ' جنيه' : '، سعره مش متسجل'));
  if (want === 'stock' || want === 'all') bits.push(have >= 0.05 ? 'عندنا ' + num(have) : 'مش موجود عندنا دلوقتي');
  if (want === 'expiry' || want === 'all') {
    // exp_near = the nearest expiry DATE of what is in stock
    const exp = Date.parse(String(st?.exp_near || ''));
    if (!isNaN(exp)) { const d = new Date(exp); bits.push((exp <= now ? 'وفيه منه صلاحيته خلصت، ' : 'أقرب صلاحية ') + 'شهر ' + (d.getUTCMonth() + 1) + ' سنة ' + d.getUTCFullYear()); }
    else bits.push('صلاحيته مش متسجلة');
  }
  if (want === 'all') {
    const j = await bags(c, now);
    for (const b of bagList(j)) { const x = b.items.find((y) => y.id === id); if (x) { bits.push('وهو ناقص في ' + (b.id === 'pv' ? 'نواقص كل الشركات' : 'حقيبة ' + b.name) + '، بيتباع ' + num(x.sold30) + ' في الشهر'); break; } }
    const gs = ((j?.bags as Json | undefined)?.gs || []) as unknown[];
    if (gs.map(Number).includes(id)) bits.push('وهو في النواقص العامة');
  }
  if (want === 'last_buy' || want === 'all') {
    const buys = (await rest(c, 'ar_item_buys?select=supplier,last_date,discount_pct&item_id=eq.' + id + '&order=last_date.desc&limit=1')).rows;
    if (buys.length) {
      const b = buys[0], d = String(b.last_date || '').slice(0, 10).split('-');
      bits.push('آخر شرا من ' + (SUPPLIERS[String(b.supplier).toUpperCase()] || String(b.supplier)) + (d.length === 3 ? ' يوم ' + Number(d[2]) + '/' + Number(d[1]) : '') + (Number(b.discount_pct) > 0 ? ' بخصم ' + num(Number(b.discount_pct)) + '٪' : ''));
    } else bits.push('ومفيش شرا متسجل له');
  }
  return {
    speak: bits.join('، ') + '.',
    show: [String(it.arabic_name || it.name) + (Number(it.price) > 0 ? ' — ' + num(Number(it.price)) + ' ج' : ''), ...others.map((o) => o.ar || o.name)].join('\n'),
    open: { q: String(it.name || nm) }, ctx: { item: { id, name: nm } },
  };
}

async function itemInfo(c: Ctx, name: string, want: Want, now: number, ctxItem: Json | null): Promise<Answer> {
  // «وآخر شرا كان منين» / «صلاحيته» about the product we were talking about: Gemini may pass its name again, or nothing
  if (ctxItem && (!name.trim() || norm(name) === norm(String(ctxItem.name || '')))) return itemAnswer(c, Number(ctxItem.id), want, now);
  const cat = await catalog(c, now);
  const hits = findItems(cat, name);
  if (!hits.length) return { speak: 'مش لاقي صنف بالاسم ده. قوله تاني', open: { q: name } };
  const top = hits[0];
  if (top.score < SURE) {
    // not sure: ask, never say a wrong product with confidence
    const n1 = spoken(top.it.ar, top.it.name), n2 = hits[1] && hits[1].score >= CLOSE ? spoken(hits[1].it.ar, hits[1].it.name) : '';
    return { speak: 'تقصد ' + n1 + (n2 && n2 !== n1 ? ' ولا ' + n2 : '') + '؟', ctx: { suggest: { id: top.it.id, name: n1, want }, ...(n2 && n2 !== n1 ? { suggest2: { id: hits[1].it.id, name: n2, want } } : {}) } };
  }
  return itemAnswer(c, top.it.id, want, now, hits.slice(1, 5).filter((h) => h.score >= SURE).map((h) => h.it));
}

async function shortages(c: Ctx, which: string, bagName: string, readAloud: boolean, now: number, ctxBag = ''): Promise<Answer> {
  if (which !== 'bag') {
    const { rows, total } = await rest(c, 'ar_shortages?select=product_name,name_key,suggested_qty&is_active=eq.true&order=suggested_qty.desc.nullslast,product_name&limit=' + (readAloud ? 30 : 5), true);
    const keys = rows.map((r) => String(r.name_key)).filter(Boolean);
    const ar = new Map<string, string>();
    if (keys.length) for (const n of (await rest(c, 'ar_names?select=name_key,arabic_name,spoken_name&name_key=in.(' + encodeURIComponent(keys.map((k) => '"' + k.replace(/"/g, '') + '"').join(',')) + ')')).rows) ar.set(String(n.name_key), String(n.spoken_name || n.arabic_name || ''));
    const nameOf = (r: Json) => spoken(ar.get(String(r.name_key)), String(r.product_name));
    const intro = 'النواقص العامة فيها ' + total + ' صنف';
    if (readAloud && rows.length) return { speak: intro, walk: { mode: 'read', intro: intro + '. هقرا أكتر المطلوب. بعد كل 3 قول أيوه أكمّل أو لا أقف', items: rows.map((r, i) => ({ id: i + 1, say: nameOf(r) + '، مطلوب ' + num(Number(r.suggested_qty || 1)) })), end_say: 'خلصت. الباقي على السيستم' }, do_now: [{ type: 'open_tab', tab: 'short' }] };
    return { speak: intro + (rows.length ? '. أكتر المطلوب: ' + rows.slice(0, 3).map(nameOf).join('، ') + '. أقرالك الباقي؟' : '.'), show: rows.map((r) => nameOf(r) + ' — ' + num(Number(r.suggested_qty || 1))).join('\n'), do_now: [{ type: 'open_tab', tab: 'short' }], ctx: { list: 'general' } };
  }
  const all = bagList(await bags(c, now));
  // «اقرالي أهمهم» right after a bag: the bag we were talking about
  const fromCtx = ctxBag ? all.find((x) => x.id === ctxBag) || null : null;
  const b = (bagName.trim() ? findBag(all, bagName) : null) || fromCtx || findBag(all, bagName);
  if (!b) return { speak: 'مش عارف أنهي حقيبة. عندنا: ' + all.map((x) => x.id === 'pv' ? 'نواقص كل الشركات' : x.name).join('، ') };
  const items = [...b.items].sort((x, y) => y.sold30 - x.sold30);
  const names = await arabicNames(c, items.slice(0, readAloud ? 30 : 3).map((x) => x.id));
  const nameOf = (x: BagItem) => spoken(names.get(x.id), x.name);
  const title = b.id === 'pv' ? 'نواقص كل الشركات' : 'حقيبة ' + b.name;
  const intro = title + ' فيها ' + items.length + ' صنف';
  if (readAloud && items.length) return { speak: intro, walk: { mode: 'read', intro: intro + '. هقرا الأهم بالمتوسط. بعد كل 3 قول أيوه أكمّل أو لا أقف', items: items.slice(0, 30).map((x) => ({ id: x.id, say: nameOf(x) + '، عندنا ' + num(x.have) + '، والمتوسط ' + num(x.sold30) })), end_say: 'خلصت الحقيبة' }, do_now: [{ type: 'open_tab', tab: 'bags' }] };
  return { speak: intro + (items.length ? '. أهمهم: ' + items.slice(0, 3).map(nameOf).join('، ') + '. أقرالك الباقي؟' : '.'), show: items.slice(0, 20).map((x) => x.name + ' — عندنا ' + num(x.have) + ' — متوسط ' + num(x.sold30)).join('\n'), do_now: [{ type: 'open_tab', tab: 'bags' }], ctx: { list: 'bag', bag: b.id } };
}

async function balance(c: Ctx, party: string, name: string): Promise<Answer> {
  const ws = words(name);
  if (!ws.length) return { speak: 'قول الاسم تاني' };
  if (party === 'vendor') {
    const SEL = 'ar_vendors?select=id,name,short,balance,invoices,last_invoice_at,last_payment_at,last_payment&order=invoices.desc.nullslast&';
    let rows = (await rest(c, SEL + ilikeAll('name', ws) + '&limit=6')).rows;
    // warehouses written in English in PharmaFly («IBN SINA 1»): their spoken Arabic name
    const alias = VENDOR_ALIASES[norm(name).replace(/^(مخزن|شركه|شركة)\s+/, '').replace(/^و(?=\S{3})/, '')];
    if (!rows.length && alias) rows = (await rest(c, SEL + 'name=ilike.*' + alias + '*&limit=6')).rows;
    if (!rows.length) rows = (await rest(c, SEL + ilikeAll('short', ws) + '&limit=6')).rows;
    if (!rows.length) return { speak: 'مش لاقي مورد بالاسم ده', do_now: [{ type: 'open_tab', tab: 'vendors' }] };
    const say1 = (v: Json) => {
      const bal = Number(v.balance || 0);
      return String(v.name) + ': ' + (Math.abs(bal) < 0.5 ? 'حسابه خالص' : bal > 0 ? 'علينا له ' + money(bal) + ' جنيه' : 'لينا عنده ' + money(-bal) + ' جنيه');
    };
    // the one he deals with most wins when it is clearly the main one («الفتح» = the medicines warehouse, not the accessories one)
    if (rows.length > 1 && Number(rows[0].invoices || 0) >= 3 * Math.max(1, Number(rows[1].invoices || 0))) rows = [rows[0]];
    // the same warehouse with two accounts («ابن سينا 1 / 2»): both balances
    if (rows.length > 1 && alias && rows.length <= 3) return { speak: 'حسابات ' + rows.map((r) => String(r.name)).join(' و') + ' على الشاشة.', show: rows.map(say1).join('. ') + '.', quiet: true, do_now: [{ type: 'open_tab', tab: 'vendors' }] };
    if (rows.length > 1) return { speak: 'فيه ' + rows.length + ' موردين بالاسم ده: ' + rows.slice(0, 4).map((r) => String(r.name)).join('، ') + '. تقصد مين؟', ctx: { choose: 'vendor' } };
    const v = rows[0];
    const d = String(v.last_payment_at || '').slice(0, 10).split('-');
    const pay = Number(v.last_payment) > 0 && d.length === 3 ? '، وآخر دفعة ' + money(Number(v.last_payment)) + ' يوم ' + Number(d[2]) + '/' + Number(d[1]) : '';
    return { speak: String(v.name) + ': ' + (Math.abs(Number(v.balance || 0)) < 0.5 ? 'حسابه خالص' : 'المبلغ على الشاشة') + '. أفتحلك حسابه؟', show: say1(v) + pay + '.', quiet: true, open: { vendor: Number(v.id) }, ctx: { vendor: { id: Number(v.id), name: String(v.name) } } };
  }
  const rows = (await rest(c, 'ar_customers?select=id,name,balance,credit_limit,last_at&' + ilikeAll('name', ws) + '&order=last_at.desc.nullslast&limit=6')).rows;
  if (!rows.length) return { speak: 'مش لاقي عميل بالاسم ده', do_now: [{ type: 'open_tab', tab: 'customers' }] };
  if (rows.length > 1) return { speak: 'فيه ' + rows.length + ' عملاء بالاسم ده: ' + rows.slice(0, 4).map((r) => String(r.name)).join('، ') + '. تقصد مين؟', ctx: { choose: 'customer' } };
  const u = rows[0], bal = Number(u.balance || 0);
  const s = Math.abs(bal) < 0.5 ? 'حسابه خالص' : bal > 0 ? 'عليه ' + money(bal) + ' جنيه' : 'ليه عندنا ' + money(-bal) + ' جنيه';
  const lim = Number(u.credit_limit || 0) > 0 && bal > Number(u.credit_limit) ? '، وعدّى الحد بتاعه' : '';
  return { speak: String(u.name) + ': ' + (Math.abs(bal) < 0.5 ? 'حسابه خالص' : 'المبلغ على الشاشة') + '. أفتحلك حسابه؟', show: String(u.name) + ': ' + s + lim + '.', quiet: true, open: { customer: Number(u.id) }, ctx: { customer: { id: Number(u.id), name: String(u.name) } } };
}

async function sales(c: Ctx, period: string, now: number): Promise<Answer> {
  const back = period === 'yesterday' ? 1 : period === 'week' ? 6 : period === 'month' ? 29 : 0;
  // ar_sales.at is Cairo wall time (no zone): the bounds are Cairo days, and the server gives 1000 rows a page
  const today = cairoDay(now), q = 'ar_sales?select=kind,total&at=gte.' + addDays(today, -back) + 'T00:00:00&at=lt.' + addDays(today, period === 'yesterday' ? 0 : 1) + 'T00:00:00&order=at,id';
  const CANT: Answer = { speak: 'مقدرتش أقرا المبيعات دلوقتي. جرّب تاني بعد شوية' };
  const head = await rest(c, q + '&offset=0&limit=1000', true);
  if (head.err) return CANT;
  const more = await pagesFrom(c, q, 1, Math.ceil(head.total / 1000));
  if (!more) return CANT;
  const sum: Record<string, number> = {}; let n = 0;
  for (const r of head.rows.concat(more)) { const k = String(r.kind || 'other'); sum[k] = (sum[k] || 0) + Number(r.total || 0); if (!/return/.test(k)) n++; }
  const label = period === 'yesterday' ? 'امبارح' : period === 'week' ? 'آخر 7 أيام' : period === 'month' ? 'آخر 30 يوم' : 'النهارده';
  if (!Object.keys(sum).length) return { speak: 'مفيش مبيعات ' + label + ' لسه', do_now: [{ type: 'open_tab', tab: 'sales' }] };
  // ar_sales.kind: «sale» / «return» (2026-11-17)
  const ret = Object.entries(sum).filter(([k]) => /return/.test(k)).reduce((a, [, v]) => a + Math.abs(v), 0);
  const gross = Object.entries(sum).filter(([k]) => !/return/.test(k)).reduce((a, [, v]) => a + v, 0);
  return { speak: 'مبيعات ' + label + ' على الشاشة: ' + n + ' فاتورة.', quiet: true, show: 'مبيعات ' + label + ': ' + money(gross - ret) + ' جنيه في ' + n + ' فاتورة' + (ret >= 1 ? '، والمرتجع ' + money(ret) : '') + '.', do_now: [{ type: 'open_tab', tab: 'sales' }] };
}

// ---------- Gemini: understand the sentence, pick one tool ----------
const SYSTEM = [
  'You are Adam («آدم»), the voice assistant of an Egyptian pharmacy. The owner talks to you while working, by voice.',
  'Answer in short spoken EGYPTIAN Arabic (one or two sentences). Never use his name or titles; «يا فندم» and «حضرتك» are fine.',
  'When the question needs the pharmacy\'s data or a page, call exactly ONE tool. Use the conversation context: «هو / ده / اعمله / اللي قلتلك عليه» mean the item or person talked about last.',
  'Call `laptop` for anything you cannot answer with the tools, and ALWAYS for anything that records, changes or sends: a sale, a payment, a transfer between bags, a purchase order, a stock count, a WhatsApp message, a call, cancelling something, or questions about profit, reasons or analysis.',
  'Call `end` when he ends the conversation («خلاص»، «شكرا»، «كده تمام»، «مع السلامة»).',
  'For small talk answer yourself in a few words, no tool.',
  'Never open a page instead of answering a question: open_page only when he asks to open or see a page. If he asks for data no tool has (for example how many people visited the store site), call `laptop`.',
  'Never say purchase prices, discounts or suppliers unless he asks for them: customers may be listening.',
].join('\n');
// added while the laptop is awake: its brain is the good one, these tools are only the quick ones
const SYSTEM_AWAKE = SYSTEM + '\n' + [
  'The laptop assistant is awake and knows all the pharmacy\'s data. Call `laptop` for EVERY question except these four, which you answer with your tools: the price of a product, how many we have of it, how much ONE account\'s balance is, and opening a page.',
  'A question that asks for one of these AND something else (when he paid last, what he bought, which warehouse, the expiry, a comparison) = `laptop`.',
].join('\n');
const TOOLS = [{
  functionDeclarations: [
    { name: 'item_info', description: 'ONE medicine or product: by default only its name and public price (he often asks in front of customers). More only when he asks for it.', parameters: { type: 'OBJECT', properties: {
      name: { type: 'STRING', description: 'The product name as he said it (Arabic or English), without words like سعر/عندنا/كام/رصيد. Empty when he means the product talked about last.' },
      want: { type: 'STRING', enum: WANTS, description: 'price = just the name and the public price (the default: «سعر X»، «X بكام»، or only the name); stock = how many we have («عندنا كام»، «موجود؟»، «رصيد X»); last_buy = from which warehouse / when / discount («اشترينا منين»، «آخر شرا»، «خصمه»); expiry = its expiry («صلاحيته»); all = everything («كل حاجة عن»).' },
    }, required: ['name'] } },
    { name: 'shortages', description: 'The shortage lists: «النواقص العامة» (general) or a bag («حقيبة النواقص اليومية»، «حقيبة سرحان»، «نواقص كل الشركات»).', parameters: { type: 'OBJECT', properties: { which: { type: 'STRING', enum: ['general', 'bag'] }, bag: { type: 'STRING', description: 'The bag as he named it, when which=bag.' }, read_aloud: { type: 'BOOLEAN', description: 'true when he wants the items read one by one («اقرالي»، «قولي اللي فيها»).' } }, required: ['which'] } },
    { name: 'balance', description: 'The account balance of a customer («عميل») or a supplier / warehouse («مورد»، «مخزن»، e.g. الفتح، ابن سينا، فارما).', parameters: { type: 'OBJECT', properties: { party: { type: 'STRING', enum: ['customer', 'vendor'] }, name: { type: 'STRING' } }, required: ['party', 'name'] } },
    { name: 'sales', description: 'Sales totals for a period.', parameters: { type: 'OBJECT', properties: { period: { type: 'STRING', enum: ['today', 'yesterday', 'week', 'month'] } }, required: ['period'] } },
    { name: 'open_page', description: 'Open a page of the bot app. Pages: ' + Object.entries(PAGES).map(([k, v]) => k + '=«' + v + '»').join('، ') + '. «الطلبيات» is drafts (orders to the warehouses); «طلبات الموقع» is storeorders.', parameters: { type: 'OBJECT', properties: { page: { type: 'STRING', enum: Object.keys(PAGES) } }, required: ['page'] } },
    { name: 'laptop', description: 'Hand the request to the laptop assistant (anything that records/changes/sends, or that the other tools cannot answer).' },
    { name: 'end', description: 'He ended the conversation.' },
  ],
}];

type Pick = { tool: string; args: Json } | { text: string } | null;
async function understand(env: Env, f: typeof fetch, model: string, text: string, history: { who: string; text: string }[], ctx: Json | null, system: string = SYSTEM, tools: unknown = TOOLS): Promise<{ pick: Pick; why: string; more?: { tool: string; args: Json }[] }> {
  const contents = history.map((h) => ({ role: h.who === 'adam' ? 'model' : 'user', parts: [{ text: h.text }] }));
  const note = ctx && Object.keys(ctx).length ? '\n[context: ' + JSON.stringify(ctx) + ']' : '';
  contents.push({ role: 'user', parts: [{ text: text + note }] });
  const body = (thinking: boolean) => JSON.stringify({
    systemInstruction: { parts: [{ text: system }] }, contents, tools,
    toolConfig: { functionCallingConfig: { mode: 'AUTO' } },
    generationConfig: { temperature: 0.1, maxOutputTokens: 200, ...(thinking ? { thinkingConfig: { thinkingBudget: 0 } } : {}) },
  });
  const url = 'https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent';
  const headers = { 'Content-Type': 'application/json', 'x-goog-api-key': String(env.GEMINI_API_KEY) };
  let g = await f(url, { method: 'POST', headers, body: body(true), signal: AbortSignal.timeout(GEMINI_TIMEOUT_MS) }).catch(() => null);
  if (g && g.status === 400) g = await f(url, { method: 'POST', headers, body: body(false), signal: AbortSignal.timeout(GEMINI_TIMEOUT_MS) }).catch(() => null);   // a model without the «no thinking» switch
  if (!g || !g.ok) return { pick: null, why: 'gemini ' + (g ? g.status : 'down') };
  const j = await g.json().catch(() => null) as { candidates?: { content?: { parts?: { text?: string; functionCall?: { name?: string; args?: Json } }[] } }[] } | null;
  const parts = j?.candidates?.[0]?.content?.parts || [];
  // one sentence may ask for several things («بعنا كام واشترينا كام»): up to three calls in the same turn, the first one is the pick
  const calls = parts.filter((p) => p.functionCall?.name).slice(0, 3).map((p) => ({ tool: String(p.functionCall!.name), args: (p.functionCall!.args || {}) as Json }));
  if (calls.length) return { pick: calls[0], why: '', more: calls.slice(1) };
  const t = parts.map((p) => p.text || '').join(' ').trim();
  return t ? { pick: { text: t }, why: '' } : { pick: null, why: 'empty' };
}

// ---------- «آدم 3»: Gemini listens to the sentence (the phone sends only HIS sentences: his voiceprint is checked there) ----------
const HEAR = [
  'Write down, word for word, what is said in this recording.',
  'A pharmacist in Egypt is talking: Egyptian Arabic, often with medicine names in English. Write the Arabic in Arabic letters exactly as said (Egyptian, not formal Arabic); write medicine and product names as they sound, in Arabic or Latin letters.',
  'He may be talking to his voice assistant, called «آدم» (Adam): a sentence often starts with «آدم» or «يا آدم»; write the name as «آدم».',
  // (11-17: a line asking to «keep the لي» made Gemini ADD it: «بيع للشباب» was written «بيع لي الشباب»; «بيعي علبة» is read in commandVerb)
  'Output ONLY the words said: no quotes, no translation, no notes, nothing of these instructions. If there is no clear speech, output nothing.',
].join('\n');
// While Adam speaks, both voices are in the recording. Measured on 72 sounds (2026-12-31): with the medicines mentioned, «اقفل» over his voice
// came back «Panadol»; with the stop words given as examples, they were written over his voice alone (7 of 18: he silenced himself); with his
// own words given, they were copied and the other voice was lost. So: nothing is suggested here, and the code compares (overAdam).
const HEAR_OVER = [
  'Write down, word for word, what is said in this recording. It is Egyptian Arabic: write it in Arabic letters, as it sounds.',
  'Two voices may speak at the same time: write the words of both, one after the other.',
  'The recording may begin or end in the middle of a word, and it may be a single short word. Write only what is really heard; if there is no clear speech, output nothing.',
  'Output ONLY the words: no quotes, no translation, no notes.',
].join('\n');
export async function transcribe(env: Env, f: typeof fetch, model: string, data: string, mime: string, system = HEAR): Promise<{ text: string | null; why: string }> {
  const body = (thinking: boolean) => JSON.stringify({
    systemInstruction: { parts: [{ text: system }] },
    // the sound only: a text part here was written down with the words (11-17: «افتح لي الطلبات اكتب الكلام ده»)
    contents: [{ role: 'user', parts: [{ inlineData: { mimeType: mime, data } }] }],
    generationConfig: { temperature: 0, maxOutputTokens: 300, ...(thinking ? { thinkingConfig: { thinkingBudget: 0 } } : {}) },
  });
  const url = 'https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent';
  const headers = { 'Content-Type': 'application/json', 'x-goog-api-key': String(env.GEMINI_API_KEY) };
  let g = await f(url, { method: 'POST', headers, body: body(true), signal: AbortSignal.timeout(GEMINI_TIMEOUT_MS) }).catch(() => null);
  // no answer at all (11-17: one «gemini down» in 7): once more, he is waiting
  if (!g || g.status >= 500) g = await f(url, { method: 'POST', headers, body: body(true), signal: AbortSignal.timeout(GEMINI_TIMEOUT_MS) }).catch(() => null);
  if (g && g.status === 400) g = await f(url, { method: 'POST', headers, body: body(false), signal: AbortSignal.timeout(GEMINI_TIMEOUT_MS) }).catch(() => null);
  if (!g || !g.ok) return { text: null, why: 'gemini ' + (g ? g.status : 'down') };
  const j = await g.json().catch(() => null) as { candidates?: { content?: { parts?: { text?: string }[] } }[] } | null;
  const parts = j?.candidates?.[0]?.content?.parts || [];
  const t = parts.map((p) => p.text || '').join(' ').replace(/["«»“”]/g, ' ').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim();
  return { text: t.slice(0, MAX_TEXT), why: '' };
}

// best effort, per running copy of the function
const seen = new Map<string, number[]>();
function tooMany(key: string, now: number): boolean {
  const list = (seen.get(key) || []).filter((t) => now - t < 60000);
  list.push(now); seen.set(key, list);
  if (seen.size > 50) for (const k of seen.keys()) { if (k !== key) seen.delete(k); }
  return list.length > PER_MINUTE;
}

const ENDS = /^(خلاص|شكرا|شكرًا|متشكر|كده تمام|تمام كده|مع السلامه|سلام|لا خلاص|خلاص كده|خلاص شكرا)[ .!]*$/;
// A page opens on his phone only when he asks for it (owner 2026-12-31); otherwise it is the notification's «افتح» button.
export const asksToOpen = (text: string) => /(^| )(افتح|افتحلي|افتحهالي|افتحي|وريني|وريهالي|اعرض|اعرضلي|اعرضهالي|فرجني|ادخل|روح)( |$)/.test(norm(text));
function pageOnAsk(a: Answer, text: string): Answer {
  const tab = (a.do_now || []).find((d) => d.type === 'open_tab');
  if (!tab || asksToOpen(text)) return a;
  const rest = (a.do_now || []).filter((d) => d !== tab);
  return { ...a, do_now: rest.length ? rest : undefined, open: a.open || { tab: tab.tab } };
}

// ---------- Adam does not hear himself, and stops when he is told (owner 2026-12-31: «انا عايزك توقف ادم … وما هوش فاهمني») ----------
// The words that stop him at once: the whole sentence is the order. «وقف آجل فلان» and «اقفل اللاب» are requests, not this.
// The phone has the same line (adam-android, Stop.kt); tests/asker-adam.cjs checks that they are the same.
export const STOP_SAID = '^(?:(?:لا|طيب|خلاص|يا عم|يا ابني) )*(?:يا )?(?:ادم )?(?:انا )?(?:(?:عايزك|عاوزك|ممكن) )?(?:يا )?(?:ادم )?(?:انك )?(?:ت?(?:وقف|قفل|سكت|بطل)|اقف|اقفل|اسكت|اخرس|هس|سكوت|ستوب|stop)(?: (?:وقف|اقف|اقفل|اسكت|بطل|يا ادم|ادم|يا عم|يا ابني|نفسك|كلام|الكلام|رغي|خالص|بقي|كده|دلوقتي|شويه|لو سمحت|خلاص|عني))*$';
const ENOUGH_SAID = /^(?:بس|كفايه)(?: (?:بس|كفايه|يا ادم|ادم|كده|بقي|كلام|خلاص))*$/;
/** 'stop' = be quiet now; 'enough' = «بس / كفاية»: quiet too, but in the middle of a list it only means the list is finished; null = something else. */
export function stopKind(said: string): 'stop' | 'enough' | null {
  const t = norm(said).replace(/[.%]+/g, ' ').replace(/\s+/g, ' ').trim();
  return new RegExp(STOP_SAID).test(t) ? 'stop' : ENOUGH_SAID.test(t) ? 'enough' : null;
}
// how a sentence sounds, for comparing: no spaces, «ما فيش» = «مفيش»
const joined = (s: string) => norm(s).replace(/(^| )ما ?(?=في|عند)/g, '$1م').replace(/ث/g, 'ت').replace(/ذ/g, 'د').replace(/ظ/g, 'ض');
const sound = (s: string) => joined(s).replace(/[^\p{L}\p{Nd}]/gu, '');
/** How far [a] is from the nearest piece of [b] (0 = it is in it word for word, 1 = nothing alike): letters changed, for each letter of [a]. */
export function farFrom(a: string, b: string): number {
  const x = sound(a), y = sound(b);
  if (!x || !y) return 1;
  let prev = new Array(y.length + 1).fill(0);
  for (let i = 1; i <= x.length; i++) {
    const cur = [i];
    for (let j = 1; j <= y.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1));
    prev = cur;
  }
  return Math.min(...prev) / x.length;
}
/** What was heard WHILE Adam was saying [said]: his own voice coming back ('echo'), an order to stop, or somebody talking (null). */
export function overAdam(heard: string, said: string): 'echo' | 'stop' | null {
  if (stopKind(heard)) return 'stop';
  // one short word over his voice is sometimes written in Latin letters («اسكت» came back as «SKat», 2026-12-31)
  if (/^\W*(?:[aeiou]?s+k[aeiou]{1,2}t+|w[aeou]{0,2}['’2qk]{1,2}[aeiou]{1,2}f+)\W*$/i.test(heard)) return 'stop';
  // …or a little off («إسكوت», «يسكت»), and «يا آدم» after it as another name («وقف يا عادل»)
  if (/^(?:[اي]?سكوت|يسكت|(?:وقف|اقف|اقفل|اسكت) يا \S+)$/.test(norm(heard).replace(/[.%]+/g, ' ').trim())) return 'stop';
  const words = joined(heard).split(' ').filter((w) => w.length > 1);
  if (!words.length) return 'echo';
  // his words mixed with Adam's: what is not Adam's is looked at alone
  const rest = words.filter((w) => farFrom(w, said) > 0.25);
  if (rest.length && rest.length < words.length && stopKind(rest.join(' '))) return 'stop';
  return rest.length * 4 <= words.length || farFrom(heard, said) <= (sound(heard).length < 8 ? 0.2 : 0.34) ? 'echo' : null;
}
/** The app before 2026-12-31 does not say when a sentence began: only the clear case, a sentence that begins as one of Adam's last sentences does. */
export function repeatsAdam(heard: string, said: string): boolean {
  if (/\d/.test(norm(heard)) || norm(heard).split(' ').length < 2 || sound(heard).length < 7) return false;
  return said.split(/[.؟?!\n]+/).some((s) => { const y = sound(s.replace(/^\s*(?:لأ|لا|صح|تمام|طيب|ايوه|أيوه)[،,\s]+/, '')); return y.length >= 7 && farFrom(heard, y.slice(0, sound(heard).length + 2)) <= 0.34; });
}

// answers to «تقصد X؟» (normalized text)
const YES = /^(ايوه|ايوا|اه|ايوه هو|هو ده|هو|صح|بالظبط|نعم|ايوه بالظبط|ايوه ده|ايوه هو ده|تمام|ايوه صح)$/;
const NO = /^(لا|لا مش ده|مش ده|لا خالص|لا مش هو|مش هو)$/;
// the phone calls the laptop «off» after 90 s without a sign from it (ar_adam_ask); the same here, so a question is never handed to a laptop that is busy with another one
const VOICE_LAPTOP_MS = 90_000;
// a greeting is answered here, anything else he says to talk goes to the brain (normalized text)
const GREETING = /^(?:يا ادم )?(?:ازيك|ازي الحال|عامل ايه|اخبارك|اخبارك ايه|صباح (?:الخير|النور|الفل)|مساء (?:الخير|النور|الفل)|السلام عليكم|اهلا|اهلا وسهلا|الو|تسلم|تسلم ايدك|ربنا يخليك|برافو|برافو عليك|شكرا .{1,20}|انت (?:معايا|سامعني|هنا|صاحي))(?: يا ادم| ادم| عامل ايه)?$/;
// the questions THIS file asks him: their answers are understood here; an answer to any other question belongs to the laptop that asked it
const MY_QUESTION = /تقصد |أقرالك الباقي|أفتحلك حسابه/;

export async function handle(req: Request, env: Env, fetchImpl: typeof fetch, now = Date.now()): Promise<Response> {
  const t0 = Date.now();
  // «اسأل السيستم» (2026-12-21): the owner's typed questions from the page: no device key, his own sign-in (Bearer), or the browser's preflight
  if (req.method === 'OPTIONS' || (!req.headers.get('x-adam-key') && /^Bearer\s+\S+$/.test(req.headers.get('authorization') || ''))) return handleWeb(req, env, fetchImpl, now);
  if (req.method !== 'POST') return reply(405, { error: 'method' });
  const key = String(req.headers.get('x-adam-key') || '');
  if (!KEY_RE.test(key)) return reply(401, { error: 'key' });
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY || !env.GEMINI_API_KEY) return reply(503, { error: 'not-configured' });
  const base = env.SUPABASE_URL.replace(/\/$/, '');
  const rr = await fetchImpl(base + '/rest/v1/rpc/ar_adam_role', {
    method: 'POST', headers: { ...serviceHeaders(env.SUPABASE_SERVICE_ROLE_KEY), 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_key: key }), signal: AbortSignal.timeout(TIMEOUT_MS),
  }).catch(() => null);
  const role = rr && rr.ok ? await rr.json().catch(() => null) : null;
  if (role !== 'phone' && role !== 'laptop') return reply(401, { error: 'key' });
  if (tooMany(key, now)) return reply(429, { error: 'rate' });
  let body: { action?: unknown; text?: unknown; history?: unknown; ctx?: unknown; audio?: unknown; mime?: unknown; mode?: unknown; vp?: unknown; idle?: unknown; id?: unknown; notes?: unknown; said?: unknown; ear?: unknown; system?: unknown; talk?: unknown };
  try { body = await req.json(); } catch { return reply(400, { error: 'body' }); }
  const c: Ctx = { base, key: env.SUPABASE_SERVICE_ROLE_KEY, fetch: fetchImpl };
  const model = (env.GEMINI_TEXT_MODEL || TEXT_MODEL).trim();
  if (!MODEL_RE.test(model)) return reply(500, { error: 'model' });

  if (body.action === 'hear') {
    const audio = typeof body.audio === 'string' ? body.audio.replace(/\s+/g, '') : '';
    const mime = String(body.mime || 'audio/aac');
    if (!audio || !/^[A-Za-z0-9+/]+=*$/.test(audio)) return reply(400, { error: 'audio' });
    if (audio.length > MAX_AUDIO) return reply(413, { error: 'long', max: MAX_AUDIO });
    if (!AUDIO_TYPES.has(mime)) return reply(400, { error: 'mime' });
    // [said] = what Adam was saying when this was heard: his own voice comes back into the microphone
    const said = body.mode !== 'idle' && typeof body.said === 'string' ? body.said.slice(0, 4000) : '';
    // the laptop's trial (ADAM_HEAR_TEST.ps1 -Over) may try other instructions on the same sound
    const system = role === 'laptop' && typeof body.system === 'string' && body.system ? body.system.slice(0, 4000) : said ? HEAR_OVER : HEAR;
    const h = await transcribe(env, fetchImpl, model, audio, mime, system);
    if (h.text === null) return reply(502, { error: 'gemini', why: h.why });
    const mode = body.mode === 'idle' ? 'idle' : 'convo';
    const vp = Number(body.vp);
    // for tuning his voiceprint from the logs: never the words themselves
    console.log(JSON.stringify({ hear: mode, vp: Number.isFinite(vp) ? Math.round(vp * 100) / 100 : null, chars: h.text.length, ms: Date.now() - t0 }));
    if (mode !== 'idle') {
      const over = said ? overAdam(h.text, said) : null, kind = stopKind(h.text);
      // a word or two over his voice that are not clearly anything: the phone goes quiet and listens, and does not take them as a request
      const short = !!said && !over && !kind && norm(h.text).split(' ').filter(Boolean).length <= 2;
      return reply(200, { ok: true, text: h.text, to: 'convo', stop: over === 'stop' || kind === 'stop', enough: kind === 'enough', echo: over === 'echo', short, ms: Date.now() - t0 });
    }
    const a = h.text ? addressed(h.text, await extraVerbs(c, now)) : { to: null, text: '' };
    return reply(200, { ok: true, text: h.text, to: a.to, rest: a.text, verb: (a as { verb?: string }).verb || null, ms: Date.now() - t0 });
  }

  if (body.action === 'models') {
    const m = await fetchImpl('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', { headers: { 'x-goog-api-key': env.GEMINI_API_KEY }, signal: AbortSignal.timeout(TIMEOUT_MS) }).catch(() => null);
    const j = m && m.ok ? await m.json().catch(() => null) as { models?: { name?: string }[] } | null : null;
    if (!j) return reply(502, { error: 'gemini', status: m ? m.status : 0 });
    return reply(200, { ok: true, models: (j.models || []).map((x) => String(x.name || '').replace(/^models\//, '')).filter((n) => /^gemini/.test(n) && !/tts|embedding|image|audio|live/i.test(n)) });
  }

  // the lines he reads while the laptop's brain works on his typed question
  if (body.action === 'note') {
    if (role !== 'laptop') return reply(403, { error: 'role' });
    const id = Number(body.id), notes = workNotes(body.notes);
    if (!Number.isInteger(id) || id < 1 || !notes.length) return reply(400, { error: 'note' });
    const r = await fetchImpl(base + '/rest/v1/ar_adam_requests?id=eq.' + id + '&status=eq.working&convo=like.' + WEB_CONVO + '*', {
      method: 'PATCH', headers: { ...serviceHeaders(c.key), 'Content-Type': 'application/json', Prefer: 'return=minimal' }, body: JSON.stringify({ reply: { notes } }), signal: AbortSignal.timeout(TIMEOUT_MS),
    }).catch(() => null);
    return reply(200, { ok: !!(r && r.ok) });
  }

  const text = typeof body.text === 'string' ? body.text.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim() : '';
  if (!text) return reply(400, { error: 'text' });
  if (text.length > MAX_TEXT) return reply(413, { error: 'long', max: MAX_TEXT });
  // the laptop, before it answers a spoken question: what was said just before it
  if (body.action === 'before') return role === 'laptop' ? reply(200, { ok: true, ...await talkBefore(c, text, now) }) : reply(403, { error: 'role' });
  const history = (Array.isArray(body.history) ? body.history as Turn[] : []).slice(-8)
    .map((h) => ({ who: h?.who === 'adam' ? 'adam' : 'me', text: String(h?.text || '').slice(0, MAX_TEXT) })).filter((h) => h.text);
  const ctx = body.ctx && typeof body.ctx === 'object' && !Array.isArray(body.ctx) ? body.ctx as Json : null;
  // a «لي» command heard without his name: answered only when there is a real answer (or it records something: the laptop and its
  // «أيوه»); small talk, «not found» and handovers that record nothing mean he was talking to someone else: Adam stays quiet
  const idle = body.idle === true;
  const idleVerb = idle ? commandVerb(text, await extraVerbs(c, now)) : null;
  const done = async (a: Answer, tool: string) => {
    if (idle) {
      const records = !!a.handoff && !!idleVerb && WRITE_VERBS.has(idleVerb);
      const empty = tool === 'chat' || tool === 'end' || tool === 'stop' || /^مش لاقي/.test(a.speak || '') || (!!a.handoff && !records) || !idleVerb;
      if (empty) return reply(200, { ok: true, ignore: true, tool, ms: Date.now() - t0 });
    }
    if (a.handoff) await saveTalk(c, text, history, now);
    const b = pageOnAsk(a, text);
    return reply(200, { ok: true, ...b, show: b.show || b.speak, tool, ms: Date.now() - t0 });
  };

  if (ENDS.test(norm(text))) return done({ speak: 'تمام', end: true }, 'end');
  // «وقف / اسكت / اقفل / بس»: quiet, with no word said
  if (stopKind(text)) return done({ speak: '', show: 'سكتّ', end: true }, 'stop');
  // the app before 2026-12-31 (it does not send «ear») answered its own voice again and again: such a sentence ends the conversation quietly
  if (!idle && !body.ear && repeatsAdam(text, history.filter((h) => h.who === 'adam').pop()?.text || '')) return reply(200, { ok: true, ignore: true, tool: 'own_voice', ms: Date.now() - t0 });
  // «زوّد أمر اطبع لي»: a new «لي» word (written in storage; the only thing this function writes)
  const add = ADD_COMMAND.exec(norm(text));
  if (add) {
    const v = add[1].replace(/(لي|ليا)$/, '');
    if (v.length < 2) return done({ speak: 'قول الكلمة تاني' }, 'add_command');
    const ok = await addVerb(c, v, now);
    return done({ speak: ok ? 'تمام، من دلوقتي «' + v + ' لي» أمر ليا، من غير ما تقول آدم.' : 'مقدرتش أحفظها دلوقتي، جرّب تاني' }, 'add_command');
  }
  const page = pageOf(text);
  if (page) return done({ speak: 'فتحتلك ' + PAGES[page], do_now: [{ type: 'open_tab', tab: page }] }, 'open_page');
  const age = await laptopAge(c, now), awake = age !== null && age < VOICE_LAPTOP_MS;
  const lastSaid = history.filter((h) => h.who === 'adam').pop()?.text || '';
  // «تقصد X؟» → his «أيوه» / «التاني» / «لا» is answered at once, without Gemini (only right after that question: the phone keeps the
  // suggestion while the laptop talks, and an «أيوه» to the laptop's question is not about it)
  const sug = ctx && ctx.suggest && typeof ctx.suggest === 'object' && (!lastSaid || lastSaid.includes(String((ctx.suggest as Json).name))) ? ctx.suggest as Json : null;
  if (sug) {
    const n = norm(text), s2 = ctx && ctx.suggest2 && typeof ctx.suggest2 === 'object' ? ctx.suggest2 as Json : null;
    const wantOf = (s: Json) => (WANTS.includes(String(s.want)) ? String(s.want) : 'price') as Want;
    if (YES.test(n)) return done(await itemAnswer(c, Number(sug.id), wantOf(sug), now), 'item_info');
    if (s2 && (/التاني|الثاني|التانيه|التانى/.test(n) || norm(String(s2.name)).split(' ').some((w) => w.length > 2 && n.includes(w)))) return done(await itemAnswer(c, Number(s2.id), wantOf(s2), now), 'item_info');
    if (NO.test(n)) return done({ speak: 'طيب، قول اسم الصنف تاني' }, 'item_info');
  }
  // a few words after a question the laptop asked him are the answer to it
  if (awake && !idle && /؟\s*$/.test(lastSaid) && !MY_QUESTION.test(lastSaid) && norm(text).split(' ').length <= 5) return done({ speak: '', handoff: true }, 'laptop:answer');
  const { pick, why, more } = await understand(env, fetchImpl, model, text, history, ctx, awake ? SYSTEM_AWAKE : SYSTEM);
  // Gemini not there: the laptop still answers (the old way)
  if (!pick) return done({ speak: '', handoff: true }, 'handoff:' + why);
  if ('text' in pick) return awake && !idle && !GREETING.test(norm(text)) ? done({ speak: '', handoff: true }, 'laptop:chat') : done({ speak: pick.text.slice(0, 300) }, 'chat');
  const a = pick.args;
  // a question for the brain; the quick tool answers when the laptop is off
  const toBrain = async (tool: string, quick: () => Promise<Answer>) => {
    // the app that has the conversation itself asks there, also with the laptop off (it says so itself): no total is said from here
    if (body.talk === true && !idle) return done({ speak: '', handoff: true }, 'laptop:' + tool);
    if (!awake) return done(await quick(), tool);
    if (idle) {
      // a «لي» command without his name goes to the laptop only when the quick tool finds what he asked about (else he was talking to someone)
      const q = await quick();
      if (!idleVerb || /^مش لاقي/.test(q.speak || '')) return done(q, tool);
      return reply(200, { ok: true, speak: '', show: '', handoff: true, tool: 'laptop:' + tool, ms: Date.now() - t0 });
    }
    return done({ speak: '', handoff: true }, 'laptop:' + tool);
  };
  // «بكام وعندنا كام» about one product: the stock's answer says both
  const quickItem = (x: { tool: string; args: Json }) => x.tool === 'item_info' && (x.args.want === 'stock' || x.args.want === 'price' || !x.args.want);
  const both = !!more?.length && [pick, ...more].every((x) => quickItem(x) && norm(String(x.args.name || a.name || '')) === norm(String(a.name || '')));
  if (both) a.want = 'stock';
  // several things in one sentence («بكام واشترينا منين»): one whole answer from the brain, not half of it from here
  if (awake && !idle && more?.length && !both) return done({ speak: '', handoff: true }, 'laptop:several');
  try {
    switch (pick.tool) {
      case 'item_info': {
        const want = (WANTS.includes(String(a.want)) ? String(a.want) : 'price') as Want;
        const quick = () => itemInfo(c, String(a.name || ''), want, now, ctx && ctx.item && typeof ctx.item === 'object' ? ctx.item as Json : null);
        return want === 'price' || want === 'stock' ? done(await quick(), 'item_info') : await toBrain('item_info', quick);
      }
      case 'shortages': {
        const ctxBag = ctx && ctx.list === 'bag' ? String(ctx.bag || '') : '';
        // «اقرالي الباقي» right after a bag means that bag, not the general list (unless he says «العامة»)
        const which = ctxBag && !a.bag && !/عام/.test(norm(text)) ? 'bag' : String(a.which || 'general');
        const quick = () => shortages(c, which, String(a.bag || ''), a.read_aloud === true, now, ctxBag);
        return a.read_aloud === true ? done(await quick(), 'shortages') : await toBrain('shortages', quick);   // reading item by item is done here, the brain has no such list
      }
      // the app that has the conversation itself (2027-01-02) asks there: an amount is heard only from the brain's own sentence
      case 'balance': return body.talk === true ? done({ speak: '', handoff: true }, 'laptop:balance') : done(await balance(c, String(a.party || 'customer'), String(a.name || '')), 'balance');
      case 'sales': return await toBrain('sales', () => sales(c, String(a.period || 'today'), now));
      case 'open_page': {
        const p = String(a.page || '');
        if (!PAGES[p]) return done({ speak: 'مش عارف الصفحة دي' }, 'open_page');
        return done({ speak: 'فتحتلك ' + PAGES[p], do_now: [{ type: 'open_tab', tab: p }] }, 'open_page');
      }
      case 'end': return done({ speak: 'تمام', end: true }, 'end');
      default: return done({ speak: '', handoff: true }, 'laptop');
    }
  } catch (e) {
    return done({ speak: '', handoff: true }, 'handoff:error ' + String((e as Error)?.message || e).slice(0, 80));
  }
}

// =====================================================================================================================
// «اسأل السيستم» (owner 2026-12-21: «لما افتحه الاقى فيه مكان اسال فيه عن اى حاجه … اسال بطريقتى زى ما بكلمك … ويفهمنى»)
// The same brain as Adam, for the TYPED box inside the system page (phone and «أجزا على الكمبيوتر», ar/ask.js). Differences:
//   - no device key: the owner's own sign-in (Authorization: Bearer <his session>); anyone else gets 403 (checked against OWNER_ID);
//   - it never speaks, so the screen may show details (purchase costs, suppliers, balances) when he asks;
//   - NOTHING IS DONE HERE: «سجّل / ابعت / حوّل» comes back from the laptop as a proposal ({op: {kind, ids, numbers}}, owner 2026-12-30: «انا عاوز كل العمليات»); the page
//     shows it as a card and does it only when he presses «نفّذ» (ar/ask-ops.js). The quick tools below never propose one;
//   - ONE brain (owner 12-22: the answers were not good enough): with the laptop awake EVERY question goes to its queue as {convo: 'web-owner:<cid>'} (one id per
//     chat of the page) and Claude there answers it with the whole conversation; the answer (text, table, source, page) comes back by `poll`.
//     The quick tools below (Gemini + the tables) answer only when the laptop is off.
//     Nothing in that queue changes anything without a spoken confirmation tied to a phone-key request (migration 202611150100).
//   POST {text, cid?, history?, ctx?}  -> {ok, text, lines?, table?, source?, asof?, open?, open_tab?, ctx?, handoff?, id?, laptop_ok?, tool, ms}
//   POST {action: 'poll', id, cid?} -> {ok, status: 'new'|'working'|'done'|'error', notes? (while working), text?, table?, source?, open_tab?, laptop_ok}
// A quick answer's numbers are written by this code from the bot's tables (up to ~10 minutes behind PharmaFly); Gemini only picks the tool. Deploy as before (--no-verify-jwt): the check is here.
// =====================================================================================================================
export const OWNER_ID = 'ff6c33dc-9dc5-4e2f-95bb-5d449e231f1c';
const WEB_ORIGINS = 'https://taherasker2560-dot.github.io';
const WEB_CONVO = 'web-owner';
// «محادثة جديدة» sends a new id, so the laptop's memory of the chat starts clean; a page from before this sends none
const convoOf = (cid: unknown) => typeof cid === 'string' && /^[a-z0-9]{6,32}$/.test(cid) ? WEB_CONVO + ':' + cid : WEB_CONVO;
const WEB_MAX_TEXT = 1200;   // typed, not spoken: longer than a voice command (the queue row holds 1500 with its prefix)
const TABLE_ROWS = 20;
type Table = { head: string[]; rows: string[][] };
type Web = { text: string; lines?: string[]; table?: Table; source?: string; open?: Json; open_tab?: string; ctx?: Json; handoff?: boolean; by_voice?: boolean };

function webCors(origin: string | null, env: Env, requested: string | null): Record<string, string> {
  const allowed = String(env.ALLOWED_ORIGINS || WEB_ORIGINS).split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
  const extra = String(requested || '').split(',').map((h) => h.trim().toLowerCase()).filter((h) => /^[a-z0-9-]{1,64}$/.test(h)).slice(0, 30);
  const h: Record<string, string> = {
    'Access-Control-Allow-Headers': [...new Set(['authorization', 'x-client-info', 'apikey', 'content-type', ...extra])].join(', '),
    'Access-Control-Max-Age': '600', 'Access-Control-Allow-Methods': 'POST, OPTIONS', Vary: 'Origin',
  };
  if (origin && allowed.includes(origin.toLowerCase())) h['Access-Control-Allow-Origin'] = origin;
  return h;
}

// ----- Cairo days -----
const cairoDay = (ms: number): string => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const dayMs = (d: string): number => Date.parse(d + 'T12:00:00Z');
export const addDays = (d: string, n: number): string => new Date(dayMs(d) + n * 86400000).toISOString().slice(0, 10);
const dm = (d: string): string => Number(d.slice(8, 10)) + '/' + Number(d.slice(5, 7));
/** The days a question means: {from, to (both included), label}; null when it names nothing usable. */
export function rangeOf(a: Json, now: number): { from: string; to: string; label: string } | null {
  const today = cairoDay(now);
  const back = (n: number) => addDays(today, -n);
  const period = String(a.period || '');
  let from = '', to = '', label = '';
  if (DAY_RE.test(String(a.from || ''))) {
    from = String(a.from); to = DAY_RE.test(String(a.to || '')) ? String(a.to) : from;
    if (to > today) to = today;
    if (from > to || isNaN(dayMs(from)) || isNaN(dayMs(to))) return null;
    label = from === to ? 'يوم ' + dm(from) : 'من ' + dm(from) + ' لـ ' + dm(to);
  } else if (period === 'yesterday') { from = to = back(1); label = 'امبارح'; }
  else if (period === 'week') { from = back(6); to = today; label = 'آخر 7 أيام'; }
  else if (period === 'month') { from = back(29); to = today; label = 'آخر 30 يوم'; }
  else if (period === 'this_month') { from = today.slice(0, 8) + '01'; to = today; label = 'من أول الشهر'; }   // «الشهر ده» = the calendar month
  else if (period === 'today' || period === '') { from = to = today; label = 'النهارده'; }
  else return null;
  return { from, to, label };
}
const daysIn = (r: { from: string; to: string }): number => Math.round((dayMs(r.to) - dayMs(r.from)) / 86400000) + 1;

// ----- what the screen shows under an answer -----
/** The time of the pharmacy's data (the newest send of any kind, ar_sync_log.data_at, Cairo wall clock), or null. */
async function dataAsOf(c: Ctx): Promise<string | null> {
  const r = (await rest(c, 'ar_sync_log?select=data_at&dry_run=eq.false&order=at.desc&limit=1')).rows[0];
  return r && r.data_at ? String(r.data_at) : null;
}
async function itemNames(c: Ctx, ids: number[]): Promise<Map<number, string>> {
  const m = new Map<number, string>();
  const list = [...new Set(ids)].slice(0, 60);
  if (!list.length) return m;
  for (const r of (await rest(c, 'ar_stock?select=item_id,name,arabic_name&item_id=in.(' + list.join(',') + ')')).rows) m.set(Number(r.item_id), String(r.arabic_name || r.name || ''));
  const left = list.filter((i) => !m.has(i));
  if (left.length) for (const r of (await rest(c, 'ar_store_items?select=id,name,arabic_name&id=in.(' + left.join(',') + ')')).rows) m.set(Number(r.id), String(r.arabic_name || r.name || ''));
  return m;
}
const nameOrId = (m: Map<number, string>, id: number): string => m.get(id) || 'صنف رقم ' + id;

// ----- the web tools (read only) -----
async function salesWeb(c: Ctx, a: Json, now: number): Promise<Web> {
  const r = rangeOf(a, now);
  if (!r) return { text: 'قول الفترة: النهارده، امبارح، الأسبوع، الشهر، أو من تاريخ لتاريخ.' };
  const res = await c.fetch(c.base + '/rest/v1/rpc/ar_sales_summary', {
    method: 'POST', headers: { ...serviceHeaders(c.key), 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_from: r.from + ' 00:00:00', p_to: addDays(r.to, 1) + ' 00:00:00' }), signal: AbortSignal.timeout(TIMEOUT_MS),
  }).catch(() => null);
  const j = res && res.ok ? await res.json().catch(() => null) as Json | null : null;
  if (!j) return { text: 'مقدرتش أقرا المبيعات دلوقتي. جرّب تاني بعد شوية.', source: 'من فواتير البيع' };
  const n = Number(j.sales_n || 0), ret = Number(j.returns || 0);
  if (!n && !Number(j.returns_n || 0)) return { text: 'مفيش مبيعات ' + r.label + '.', source: 'من فواتير البيع', open_tab: 'sales' };
  const parts = ['مبيعات ' + r.label + ': ' + money(Number(j.sales || 0)) + ' جنيه في ' + n + ' فاتورة'];
  if (Number(j.credit_n || 0)) parts.push('نقدي ' + money(Number(j.cash || 0)) + ' وآجل ' + money(Number(j.credit || 0)));
  const out: Web = { text: parts.join(' — ') + (Math.abs(ret) >= 1 ? '، والمرتجع ' + money(Math.abs(ret)) + ' جنيه' : '') + '.', source: 'من فواتير البيع (من غير المرتجع)', open_tab: 'sales' };
  const bars = (Array.isArray(j.bars) ? j.bars : []) as { t?: string; v?: number }[];
  if (bars.length > 1 && j.unit !== 'hour') {
    const shown = bars.slice(-31);
    out.table = { head: [j.unit === 'month' ? 'الشهر' : 'اليوم', 'المبيعات'], rows: shown.map((b) => [j.unit === 'month' ? String(b.t || '').slice(0, 7) : dm(String(b.t || '').slice(0, 10)), money(Number(b.v || 0))]) };
  }
  return out;
}

type Sums = Map<number, { packs: number; value: number }>;
/** What every item sold in the days of r (the sale lines of ar_sales, up to 12000 invoices); a screen answer instead when there is nothing or too much. */
async function saleSums(c: Ctx, r: { from: string; to: string; label: string }, itemId?: number): Promise<{ sum: Sums; n: number } | Web> {
  // ordered by the day (it has an index), never by id alone: «order=id» made the database walk every old sale first and the read timed out
  const q = 'ar_sales?select=lines&kind=eq.sale&at=gte.' + r.from + 'T00:00:00&at=lt.' + addDays(r.to, 1) + 'T00:00:00' + (itemId ? '&items=cs.{' + itemId + '}' : '') + '&order=at,id';   // one item: only the invoices that hold it (22 rows instead of 4000 lines)
  const CANT = { text: 'مقدرتش أقرا المبيعات دلوقتي. جرّب تاني بعد شوية.', source: 'من سطور فواتير البيع' };
  const head = await rest(c, q + '&offset=0&limit=1000', true);
  if (head.err) return CANT;
  if (!head.total) return { text: 'مفيش مبيعات ' + r.label + '.', source: 'من سطور فواتير البيع' };
  if (head.total > 12000) return { text: 'الفترة دي كبيرة. قصّرها.' };
  const more = await pagesFrom(c, q, 1, Math.ceil(head.total / 1000));
  if (!more) return CANT;
  const rows = head.rows.concat(more);
  // a line: p packs + u units of a pack of k units, s the price of a pack, d the discount (the same arithmetic as ar_sales_summary)
  const sum: Sums = new Map();
  for (const row of rows) {
    for (const l of (Array.isArray(row.lines) ? row.lines : []) as Json[]) {
      const id = Number(l.i), p = Number(l.p), u = Number(l.u), k = Number(l.k), s = Number(l.s), d = Number(l.d || 0);
      if (!Number.isFinite(id) || !Number.isFinite(p) || !Number.isFinite(u) || !Number.isFinite(s)) continue;
      const packs = p + (k > 0 ? u / k : 0);
      const e = sum.get(id) || { packs: 0, value: 0 };
      e.packs += packs; e.value += packs * s - (Number.isFinite(d) ? d : 0);
      sum.set(id, e);
    }
  }
  return { sum, n: head.total };
}

async function topSellers(c: Ctx, a: Json, now: number): Promise<Web> {
  const r = rangeOf(a, now);
  if (!r) return { text: 'قول الفترة: النهارده، الأسبوع، الشهر، أو من تاريخ لتاريخ.' };
  if (daysIn(r) > 31) return { text: 'أكتر الأصناف مبيعًا لحد 31 يوم في المرة. قصّر الفترة.' };
  const by = a.by === 'packs' ? 'packs' : 'value';
  const limit = Math.min(TABLE_ROWS, Math.max(3, Math.round(Number(a.limit) || 10)));
  const got = await saleSums(c, r);
  if (!('sum' in got)) return got;
  const { sum } = got, head = { total: got.n };
  const top = [...sum.entries()].sort((x, y) => y[1][by] - x[1][by]).slice(0, limit);
  if (!top.length) return { text: 'مفيش أصناف اتباعت ' + r.label + '.', source: 'من سطور فواتير البيع' };
  const names = await itemNames(c, top.map(([id]) => id));
  const packsTxt = (x: number) => String(Math.round(x * 10) / 10);
  return {
    text: 'أكتر ' + top.length + ' أصناف مبيعًا ' + r.label + ' (' + (by === 'packs' ? 'بعدد العلب' : 'بالقيمة') + '): ' + top.slice(0, 3).map(([id]) => nameOrId(names, id)).join('، ') + (top.length > 3 ? ' وغيرهم.' : '.'),
    table: { head: ['الصنف', 'العلب', 'القيمة'], rows: top.map(([id, e]) => [nameOrId(names, id), packsTxt(e.packs), money(e.value)]) },
    source: 'من سطور فواتير البيع (' + head.total + ' فاتورة)',
  };
}

async function topBalances(c: Ctx, party: string, limitIn: unknown): Promise<Web> {
  const limit = Math.min(TABLE_ROWS, Math.max(3, Math.round(Number(limitIn) || 10)));
  const vendor = party === 'vendor';
  const q = (vendor ? 'ar_vendors?select=id,name,balance&balance=gt.0&order=balance.desc' : 'ar_customers?select=id,name,balance&balance=gt.0&order=balance.desc');
  const top = await rest(c, q + '&limit=' + limit, true);
  const all = top.err ? null : await pagesFrom(c, (vendor ? 'ar_vendors' : 'ar_customers') + '?select=balance&balance=gt.0&order=id', 0, Math.ceil(top.total / 1000));   // every page, or no total at all
  if (!all) return { text: 'مقدرتش أقرا الأرصدة دلوقتي. جرّب تاني بعد شوية.', source: vendor ? 'من حسابات الموردين' : 'من حسابات العملاء' };
  const total = all.reduce((s, x) => s + Number(x.balance || 0), 0);
  if (!top.rows.length) return { text: vendor ? 'مفيش موردين ليهم عندنا فلوس.' : 'مفيش عملاء عليهم فلوس.', source: vendor ? 'من حسابات الموردين' : 'من حسابات العملاء' };
  return {
    text: (vendor ? 'علينا لـ ' + top.total + ' مورد' : 'عليهم فلوس ' + top.total + ' عميل') + '، إجمالي ' + money(total) + ' جنيه. الأكبر: ' + top.rows.slice(0, 3).map((x) => String(x.name)).join('، ') + '.',
    table: { head: [vendor ? 'المورد' : 'العميل', vendor ? 'علينا له' : 'عليه'], rows: top.rows.map((x) => [String(x.name), money(Number(x.balance || 0))]) },
    source: vendor ? 'من حسابات الموردين' : 'من حسابات العملاء', open_tab: vendor ? 'vendors' : 'customers',
  };
}

async function expiring(c: Ctx, a: Json, now: number): Promise<Web> {
  const days = Math.min(730, Math.max(1, Math.round(Number(a.days) || 90)));
  const limit = Math.min(TABLE_ROWS, Math.max(3, Math.round(Number(a.limit) || 15)));
  const until = addDays(cairoDay(now), days), today = cairoDay(now);
  const q = 'ar_stock?select=item_id,name,arabic_name,exp_near,packs,units&exp_near=lte.' + until + '&or=(packs.gt.0,units.gt.0)&order=exp_near.asc,item_id';
  const { rows, total } = await rest(c, q + '&limit=' + limit, true);
  if (!rows.length) return { text: 'مفيش أصناف في الرصيد صلاحيتها بتخلص في خلال ' + days + ' يوم.', source: 'من أقرب صلاحية لكل صنف في الرصيد', open_tab: 'expiry' };
  const gone = rows.filter((x) => String(x.exp_near) < today).length;
  const stockTxt = (x: Json) => num(Number(x.packs || 0)) + ' علبة' + (Number(x.units || 0) > 0 ? ' + ' + num(Number(x.units)) + ' وحدة' : '');
  return {
    text: total + ' صنف صلاحيته بتخلص في خلال ' + days + ' يوم' + (gone ? '، منهم ' + gone + ' منتهي من قبل كده' : '') + '. الأقرب: ' + rows.slice(0, 3).map((x) => String(x.arabic_name || x.name)).join('، ') + '.',
    table: { head: ['الصنف', 'الصلاحية', 'الرصيد'], rows: rows.map((x) => [String(x.arabic_name || x.name), String(x.exp_near) < today ? String(x.exp_near).slice(0, 7) + ' (منتهي)' : String(x.exp_near).slice(0, 7), stockTxt(x)]) },
    source: 'من أقرب صلاحية لكل صنف في الرصيد (مش كل الدفعات)', open_tab: 'expiry',
  };
}

// ----- more tools (owner 2026-12-21: «الاداء ضعيف جدا … كل ما اساله سؤال مش على مزاجه يقولى اسالنى بالطريقه الفلانيه … عاوز اكلمه زى ما بكلمك»):
// what the questions he really asks needed and no tool had: purchases, one item's sales, how many items, the cash boxes -----
/** The suppliers a name means (the same matching as the balance question: Arabic name, warehouse written in English, short name). */
async function vendorRows(c: Ctx, name: string): Promise<Json[]> {
  const ws = words(name);
  if (!ws.length) return [];
  const SEL = 'ar_vendors?select=id,name,invoices&order=invoices.desc.nullslast&';
  let rows = (await rest(c, SEL + ilikeAll('name', ws) + '&limit=6')).rows;
  const alias = VENDOR_ALIASES[norm(name).replace(/^(مخزن|شركه|شركة)\s+/, '').replace(/^و(?=\S{3})/, '')];
  if (!rows.length && alias) rows = (await rest(c, SEL + 'name=ilike.*' + alias + '*&limit=6')).rows;
  if (!rows.length) rows = (await rest(c, SEL.replace('select=id,name,invoices', 'select=id,name,invoices,short') + ilikeAll('short', ws) + '&limit=6')).rows;
  // the one he deals with most wins when it is clearly the main one
  if (rows.length > 1 && Number(rows[0].invoices || 0) >= 3 * Math.max(1, Number(rows[1].invoices || 0))) rows = [rows[0]];
  return rows;
}
const slashDay = (at: unknown): string => { const d = String(at || '').slice(0, 10); return DAY_RE.test(d) ? dm(d) : ''; };

/** The purchase invoices (what the warehouses sold us): totals and suppliers for a period, or the newest invoices. */
async function purchasesWeb(c: Ctx, a: Json, now: number): Promise<Web> {
  const SRC = 'من فواتير المشتريات (حركات الموردين)';
  const list = a.by === 'list';
  const asked = !!(a.period || a.from);
  const r = asked ? rangeOf(a, now) : (list ? null : rangeOf({ period: 'month' }, now));
  if (asked && !r) return { text: 'قول الفترة: النهارده، امبارح، الأسبوع، الشهر، أو من تاريخ لتاريخ.' };
  const vname = String(a.vendor || '').trim();
  let vq = '', vlabel = '';
  if (vname) {
    const vs = await vendorRows(c, vname);
    if (!vs.length) return { text: 'مش لاقي مورد بالاسم ده.', source: 'من حسابات الموردين', open_tab: 'vendors' };
    vq = '&vendor_id=in.(' + vs.map((v) => Number(v.id)).join(',') + ')';
    vlabel = ' من ' + (vs.length === 1 ? String(vs[0].name) : vs.slice(0, 3).map((v) => String(v.name)).join(' / '));
  }
  const when = r ? '&at=gte.' + r.from + 'T00:00:00&at=lt.' + addDays(r.to, 1) + 'T00:00:00' : '';
  const label = r ? r.label : 'آخر فواتير الشراء';
  if (list) {
    const limit = Math.min(TABLE_ROWS, Math.max(1, Math.round(Number(a.limit) || 5)));
    const { rows } = await rest(c, 'ar_vendor_moves?select=vendor_id,at,code,amount&kind=eq.purchase' + vq + when + '&order=at.desc&limit=' + limit);
    if (!rows.length) return { text: 'مفيش فواتير شراء' + vlabel + (r ? ' ' + r.label : '') + '.', source: SRC };
    const vn = new Map<number, string>();
    for (const v of (await rest(c, 'ar_vendors?select=id,name&id=in.(' + [...new Set(rows.map((x) => Number(x.vendor_id)))].join(',') + ')')).rows) vn.set(Number(v.id), String(v.name));
    const nm = (x: Json) => vn.get(Number(x.vendor_id)) || 'مورد رقم ' + x.vendor_id;
    const f = rows[0];
    return {
      text: (rows.length === 1 ? 'آخر فاتورة شراء' : 'آخر ' + rows.length + ' فواتير شراء') + vlabel + (r ? ' ' + r.label : '') + ': ' + nm(f) + ' يوم ' + slashDay(f.at) + ' بـ ' + money(Number(f.amount || 0)) + ' جنيه' + (rows.length > 1 ? '، وغيرها في الجدول' : '') + '.',
      table: { head: ['المورد', 'اليوم', 'رقم الفاتورة', 'القيمة'], rows: rows.map((x) => [nm(x), slashDay(x.at), String(x.code || ''), money(Number(x.amount || 0))]) },
      source: SRC, open_tab: 'vendors',
    };
  }
  const q = 'ar_vendor_moves?select=vendor_id,kind,amount&kind=in.(purchase,return)' + vq + when + '&order=at.desc,id.desc';   // never order=id alone: the database walked every old move first and timed out
  const head = await rest(c, q + '&offset=0&limit=1000', true);
  if (head.err) return { text: 'مقدرتش أقرا المشتريات دلوقتي. جرّب تاني بعد شوية.', source: SRC };
  if (!head.total) return { text: 'مفيش مشتريات' + vlabel + ' ' + label + '.', source: SRC };
  if (head.total > 6000) return { text: 'الفترة دي كبيرة. قصّرها.' };
  const more = await pagesFrom(c, q, 1, Math.ceil(head.total / 1000));
  if (!more) return { text: 'مقدرتش أقرا المشتريات دلوقتي. جرّب تاني بعد شوية.', source: SRC };
  const rows = head.rows.concat(more);
  const per = new Map<number, { n: number; v: number }>();
  let n = 0, total = 0, rn = 0, ret = 0;
  for (const x of rows) {
    const amt = Number(x.amount || 0);
    if (!Number.isFinite(amt)) continue;
    if (x.kind === 'return') { rn++; ret += Math.abs(amt); continue; }
    n++; total += amt;
    const e = per.get(Number(x.vendor_id)) || { n: 0, v: 0 };
    e.n++; e.v += amt; per.set(Number(x.vendor_id), e);
  }
  const top = [...per.entries()].sort((p, q2) => q2[1].v - p[1].v).slice(0, 10);
  const vn = new Map<number, string>();
  if (top.length) for (const v of (await rest(c, 'ar_vendors?select=id,name&id=in.(' + top.map(([id]) => id).join(',') + ')')).rows) vn.set(Number(v.id), String(v.name));
  const nm = (id: number) => vn.get(id) || 'مورد رقم ' + id;
  return {
    text: 'مشتريات' + vlabel + ' ' + label + ': ' + money(total) + ' جنيه في ' + n + ' فاتورة' + (per.size > 1 ? ' من ' + per.size + ' مورد' : '') + (rn ? '، والمرتجع ' + money(ret) + ' جنيه في ' + rn + ' مرتجع' : '')
      + (per.size > 1 ? '. الأكبر: ' + top.slice(0, 3).map(([id]) => nm(id)).join('، ') : '') + '.',
    table: per.size > 1 ? { head: ['المورد', 'الفواتير', 'القيمة'], rows: top.map(([id, e]) => [nm(id), String(e.n), money(e.v)]) } : undefined,
    source: SRC + ' (' + head.total + ' حركة)', open_tab: 'vendors',
  };
}

/** What ONE item sold: a short period from the sale lines (day by day), a longer one from the monthly summary (since 2018). */
async function itemSalesWeb(c: Ctx, a: Json, now: number): Promise<Web> {
  const name = String(a.name || '').trim();
  if (!name) return { text: 'اكتب اسم الصنف.' };
  const hits = findItems(await catalog(c, now), name);
  if (!hits.length) return { text: 'مش لاقي صنف بالاسم ده. اكتبه تاني.', source: 'من رصيد الصيدلية وقايمة الأصناف' };
  const top = hits[0];
  const nm = spoken(top.it.ar, top.it.name);
  if (top.score < SURE) {
    const n2 = hits[1] && hits[1].score >= CLOSE ? spoken(hits[1].it.ar, hits[1].it.name) : '';
    return { text: 'تقصد ' + nm + (n2 && n2 !== nm ? ' ولا ' + n2 : '') + '؟ اكتب اسمه كامل وأنا أجيبلك مبيعاته.', source: 'من رصيد الصيدلية وقايمة الأصناف' };
  }
  const months = Math.round(Number(a.months) || 0);
  const r = months ? null : rangeOf(a, now);
  if (!months && r && daysIn(r) <= 31) {
    const got = await saleSums(c, r, top.it.id);
    if (!('sum' in got)) return { text: /^مفيش مبيعات/.test(got.text) ? nm + ': ما اتباعش ' + r.label + '.' : got.text, source: got.source };
    const e = got.sum.get(top.it.id);
    const src = 'من سطور فواتير البيع (' + got.n + ' فاتورة فيها الصنف، من غير المرتجع)';
    if (!e || e.packs <= 0) return { text: nm + ': ما اتباعش ' + r.label + '.', source: src };
    return { text: nm + ': اتباع ' + num(e.packs) + ' علبة بـ ' + money(e.value) + ' جنيه ' + r.label + '.', source: src };
  }
  const row = (await rest(c, 'ar_item_sales_monthly?select=months&item_id=eq.' + top.it.id)).rows[0];
  const m = (row && row.months && typeof row.months === 'object' ? row.months : {}) as Record<string, number[]>;
  // the months: the last N (counted back from this month), or the months a long date range touches
  const keys: string[] = [];
  const last = r ? r.to : cairoDay(now);
  const count = months ? Math.min(24, Math.max(1, months)) : r ? Math.min(24, (Number(r.to.slice(0, 4)) - Number(r.from.slice(0, 4))) * 12 + Number(r.to.slice(5, 7)) - Number(r.from.slice(5, 7)) + 1) : 6;
  for (let i = 0, y = Number(last.slice(0, 4)), mo = Number(last.slice(5, 7)); i < count; i++) { keys.push(y + '-' + String(mo).padStart(2, '0')); mo--; if (mo < 1) { mo = 12; y--; } }
  const n = keys.length;
  // a month: [packs sold, packs returned, value, invoices]
  const rowsOut = keys.map((k) => { const v = m[k] || []; return { k, packs: Number(v[0] || 0) - Number(v[1] || 0), value: Number(v[2] || 0), inv: Number(v[3] || 0) }; });
  const packs = rowsOut.reduce((s, x) => s + x.packs, 0), value = rowsOut.reduce((s, x) => s + x.value, 0);
  const src = 'من ملخص المبيعات الشهري للصنف (الصافي بعد المرتجع)';
  if (packs <= 0 && value <= 0) return { text: nm + ': ما اتباعش في آخر ' + n + ' شهر.', source: src };
  return {
    text: nm + ': اتباع ' + num(packs) + ' علبة بـ ' + money(value) + ' جنيه في آخر ' + n + (n === 1 ? ' شهر' : ' شهور') + '.',
    table: { head: ['الشهر', 'العلب', 'القيمة', 'الفواتير'], rows: rowsOut.map((x) => [x.k, num(x.packs), money(x.value), String(x.inv)]) },
    source: src,
  };
}

/** How many items the pharmacy has in stock. */
async function stockSummary(c: Ctx): Promise<Web> {
  const head = await rest(c, 'ar_stock?select=item_id&or=(packs.gt.0,units.gt.0)&limit=1', true);
  return { text: 'عندنا ' + head.total + ' صنف في الرصيد.', source: 'من رصيد الصيدلية (الأصناف اللي رصيدها أكتر من صفر)', open_tab: 'stock' };
}

/** The cash boxes and what is in each (the drawer, the main safe, the wallet...). */
async function cashBoxes(c: Ctx, a: Json): Promise<Web> {
  const rows = (await rest(c, 'ar_cash_accounts?select=id,name,type,balance&order=id')).rows;
  const SRC = 'من أرصدة الخزن';
  if (!rows.length) return { text: 'مفيش خزن متسجلة.', source: SRC };
  const ts = tok(String(a.name || ''));
  const hit = ts.length ? rows.filter((r) => ts.every((t) => norm(String(r.name)).includes(t))) : [];
  if (hit.length) return { text: hit.slice(0, 4).map((r) => String(r.name) + ': ' + money(Number(r.balance || 0)) + ' جنيه').join('، ') + '.', source: SRC };
  return {
    text: 'عندك ' + rows.length + ' خزنة. ' + (ts.length ? 'مش لاقي خزنة بالاسم ده، دي كلها: ' : 'الأرصدة في الجدول: ') + rows.slice(0, 3).map((r) => String(r.name) + ' ' + money(Number(r.balance || 0))).join('، ') + (rows.length > 3 ? ' وغيرها' : '') + '.',
    table: { head: ['الخزنة', 'الرصيد'], rows: rows.slice(0, 20).map((r) => [String(r.name), money(Number(r.balance || 0))]) },
    source: SRC,
  };
}

/** Adam's voice answer as a screen answer: no question to answer by voice, the page's own buttons instead. */
function fromAnswer(a: Answer, source: string): Web {
  const strip = (t: string) => t.replace(/[ .]*(أفتحلك حسابه|أقرالك الباقي)؟\s*$/, '.').trim();
  const text = strip(String(a.quiet ? a.show : a.speak || a.show || ''));
  const out: Web = { text, source };
  if (a.show && !a.quiet && a.show !== a.speak) out.lines = String(a.show).split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 25);
  if (a.open) out.open = a.open as Json;
  if (a.ctx) out.ctx = a.ctx;
  const tab = (a.do_now || []).find((d) => (d as Json).type === 'open_tab') as Json | undefined;
  if (tab && PAGES[String(tab.tab)]) out.open_tab = String(tab.tab);
  return out;
}

// ----- the tools Gemini may pick on the page -----
const WEB_SYSTEM = (now: number): string => [
  'You are «اسأل السيستم», the question box of an Egyptian pharmacy owner inside his pharmacy system («السيستم»). He TYPES (or dictates) the way he talks, in Egyptian Arabic, often in fragments.',
  'Answer in short clear Egyptian Arabic, one to three sentences. Never invent a number: numbers come only from the tools. Today is ' + cairoDay(now) + ' (Cairo).',
  'You answer ONLY from the tools: never from your own knowledge and never "from memory". For any question about his pharmacy call the tool that fits, ONE tool per thing he asks (if one sentence asks two things, call two tools in the same turn, at most three). His wording is loose, short, dictated, with typos and without the exact words below: understand what he MEANS and pick the nearest tool. «هو / ده / اللي قلتلك عليه» mean the item or person talked about last (see the context).',
  'NEVER tell him to ask differently, to use other words, or that a tool or data is not available: if no tool fits, call `analysis` and the laptop will work it out. Meanings: «اشتريت / اشترينا / مشتريات / فواتير الشراء / جاتلنا بضاعة / دخل ايه / مين المورد اللي بنشتري منه اكتر / اكتر مورد / بنشتري من مين» = `purchases` (NOT sales; it lists the biggest suppliers, so never send these to `analysis`); «بعنا / مبيعات / بنبيع / ايراد» = `sales`; «اتباع كام من X / X بيتباع كام / مبيعات الصنف» = `item_sales`; «كام صنف عندنا / حجم المخزون» = `stock_summary`; «الدرج / الخزنة / المحفظة / فلوس الخزن / فاضل كام فلوس» = `cash_boxes`; «اخبار الشغل / ايه الجديد» = sales and purchases together (two tools).',
  'He is the owner and this screen is his alone: purchase costs, discounts, suppliers and balances may be shown when he asks. For a product: want=price for «بكام»، stock for «عندنا كام»، last_buy for «اشتريناه منين / بكام الشراء»، expiry for «صلاحيته»، all for «قولي عنه كل حاجة».',
  'Periods: «النهارده» = today, «امبارح» = yesterday, «الأسبوع» = week, «الشهر ده / الشهر الحالي» = this_month (from day 1 of this month), «آخر 30 يوم / آخر شهر» = month; for any other period («الشهر اللي فات»، «من 1/12 لـ 15/12»، «يوم 5») pass from and to as YYYY-MM-DD (both days included).',
  'Call `analysis` for a question that needs thinking over the data that no other tool answers: profit and margin, WHY something changed, comparisons between periods, trends, anything with «ليه / إزاي / قارن / حلل / الربح». Call `by_voice` for anything that records, changes or sends: a sale, a payment, a transfer, an order, a stock count, a WhatsApp message, a call, cancelling something: this box only reads.',
  'Only for a greeting, thanks, or «what can you do» answer yourself in a few words with no tool (for «what can you do»: sales, purchases, item prices and stock, balances, shortages, expiry, best sellers, cash boxes, and anything else by thinking it over). Never open a page instead of answering; open_page only when he asks to open or see a page.',
].join('\n');
const byName = (n: string) => (TOOLS[0].functionDeclarations as unknown as { name: string }[]).find((t) => t.name === n);
const DATES = { from: { type: 'STRING', description: 'First day, YYYY-MM-DD' }, to: { type: 'STRING', description: 'Last day, YYYY-MM-DD (same as from for one day)' } };
const WEB_TOOLS = [{
  functionDeclarations: [
    byName('item_info'), byName('shortages'), byName('balance'),
    { name: 'sales', description: 'Sales totals (cash, credit, returns) for a period, with the days listed.', parameters: { type: 'OBJECT', properties: { period: { type: 'STRING', enum: ['today', 'yesterday', 'week', 'this_month', 'month'] }, ...DATES } } },
    { name: 'top_sellers', description: 'The best-selling items in a period of up to 31 days, by value (default) or by packs.', parameters: { type: 'OBJECT', properties: { period: { type: 'STRING', enum: ['today', 'yesterday', 'week', 'this_month', 'month'] }, ...DATES, by: { type: 'STRING', enum: ['value', 'packs'] }, limit: { type: 'INTEGER' } } } },
    { name: 'top_balances', description: 'The biggest balances: customers who owe the pharmacy (customer) or what the pharmacy owes suppliers (vendor).', parameters: { type: 'OBJECT', properties: { party: { type: 'STRING', enum: ['customer', 'vendor'] }, limit: { type: 'INTEGER' } }, required: ['party'] } },
    { name: 'expiring', description: 'Items in stock whose nearest expiry falls within some days (default 90), already expired ones first.', parameters: { type: 'OBJECT', properties: { days: { type: 'INTEGER' }, limit: { type: 'INTEGER' } } } },
    { name: 'purchases', description: 'The purchase invoices (what the warehouses/suppliers sold the pharmacy): by default the total and the suppliers for a period (default last 30 days) with returns; by=list gives the newest invoices one by one («آخر 3 فواتير شراء»). A supplier name narrows it («اشتريت من الفتح»).', parameters: { type: 'OBJECT', properties: { period: { type: 'STRING', enum: ['today', 'yesterday', 'week', 'this_month', 'month'] }, ...DATES, vendor: { type: 'STRING', description: 'The supplier/warehouse name as he said it, only when he names one' }, by: { type: 'STRING', enum: ['vendor', 'list'], description: 'vendor = totals and the biggest suppliers (default); list = the newest invoices one by one' }, limit: { type: 'INTEGER', description: 'How many invoices for by=list' } } } },
    { name: 'item_sales', description: 'How much ONE item sold (packs and value): a short period (today / yesterday / week / month / from-to up to 31 days) day by day, or `months` = the last N months from the monthly summary (up to 24) for «السنة / آخر 6 شهور».', parameters: { type: 'OBJECT', properties: { name: { type: 'STRING', description: 'The product name as he said it' }, period: { type: 'STRING', enum: ['today', 'yesterday', 'week', 'this_month', 'month'] }, ...DATES, months: { type: 'INTEGER', description: 'The last N months, instead of a period' } }, required: ['name'] } },
    { name: 'stock_summary', description: 'How many different items the pharmacy has in stock right now.' },
    { name: 'cash_boxes', description: 'The cash boxes (the drawer, the main safe, the wallet, the reserves) and what is in each. A name narrows it to one box.', parameters: { type: 'OBJECT', properties: { name: { type: 'STRING', description: 'The box name as he said it, only when he names one' } } } },
    byName('open_page'),
    { name: 'analysis', description: 'ONLY a question that needs thinking over the data (profit, margins, WHY something changed, comparisons between periods, trends, dead stock, advice) or that no other tool above can answer, however it is worded. Never when a tool above can give the number or the list. Read only. Never refuse: call this.' },
    { name: 'by_voice', description: 'He asks to record, change or send something (sale, payment, transfer, order, count, message, call, cancel).' },
  ].filter(Boolean),
}];

const webReply = (status: number, body: unknown, h: Record<string, string>) =>
  new Response(JSON.stringify(body), { status, headers: { ...h, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });

/** The laptop assistant's answer text from its reply row: what it says on the screen, never a way to act. */
/** The brain's «what I am doing now» lines: a few short plain ones. */
const workNotes = (v: unknown): string[] => (Array.isArray(v) ? v : []).filter((x) => typeof x === 'string').map((x) => (x as string).replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 90)).filter(Boolean).slice(-4);
function replyText(rep: Json | null): string {
  if (!rep) return '';
  const t = String(rep.show || rep.speak || '').trim();
  return rep.confirm && typeof rep.confirm === 'object' ? (t ? t + '\n' : '') + 'ده محتاج تأكيد بصوتك على آدم قبل ما يتنفذ، ومتنفذش من هنا.' : t;
}
// The box gives the laptop five minutes before calling it unreachable: its worker sends no beat while it answers a question (up to two
// minutes) and a weak line loses a few beats. With the voice path's 90 s the box said «closed» while the laptop was working (12-21).
const WEB_LAPTOP_MS = 300_000;
/** A photo the page (or the purchases group) put in the bucket: docs/<day>/<name>.<ext>, the same rule as the laptop's (Hub AskPhoto.ps1) and the page's (ar/ask-ops.js). */
const PHOTO_RE = /^docs\/\d{4}-\d{2}-\d{2}\/[A-Za-z0-9_-]{6,90}\.(jpg|jpeg|png|webp|pdf|xlsx|xlsm|xls|csv)$/;
/** A paper of the purchases group he asked to see (owner 2027-01-02): the laptop put its photo in his private store; only its place, its title and its time pass here. */
const PAPER_RE = /^papers\/[a-z0-9]{32,64}\.json$/;
// The operations the page can show on its confirmation card (ar/ask-ops.js, owner 2026-12-30). The laptop only proposes one; the page checks it again, reads
// the names and balances itself, and nothing happens until he presses «نفّذ» there. This function never executes any of them.
export const OP_KINDS = ['payment', 'sale', 'return', 'transfer', 'drawdown', 'pay', 'stock', 'po', 'credit', 'limit', 'phone', 'note', 'whatsapp', 'bag', 'waitlist', 'cancel', 'invoice', 'short', 'unshort', 'barcode', 'fixinv', 'message', 'paper', 'buyfor', 'card'];
/** The laptop chat's small table, source line, page to open and proposed operation (Hub AskBrain.ps1 writes them); anything malformed is left out. */
function replyExtras(rep: Json | null): { table?: Table; source?: string; open_tab?: string; op?: Json; papers?: Json[]; say?: string } {
  const out: { table?: Table; source?: string; open_tab?: string; op?: Json; papers?: Json[]; say?: string } = {};
  // «كلّمني» (2027-01-02): the sentence he hears. Its money is looked at on the laptop (Hub AskBrain.ps1, ConvertTo-TalkSay)
  const say = typeof rep?.say === 'string' ? rep.say.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 400) : '';
  if (say) out.say = say;
  const op = rep?.op as Json | null | undefined;
  if (op && typeof op === 'object' && !Array.isArray(op) && OP_KINDS.includes(String(op.kind)) && JSON.stringify(op).length <= 6000) out.op = op;
  const t = rep?.table as { head?: unknown; rows?: unknown } | null | undefined;
  if (t && Array.isArray(t.head) && Array.isArray(t.rows) && t.head.length && t.rows.length) {
    const cells = (r: unknown[]) => r.slice(0, 6).map((v) => String(v ?? ''));
    out.table = { head: cells(t.head), rows: t.rows.filter(Array.isArray).slice(0, 40).map((r) => cells(r as unknown[])) };
  }
  const papers = (Array.isArray(rep?.papers) ? rep.papers as Json[] : []).filter((p) => p && typeof p === 'object' && PAPER_RE.test(String(p.p))).slice(0, 6)
    .map((p) => ({ p: String(p.p), t: String(p.t ?? '').slice(0, 90), at: String(p.at ?? '').slice(0, 16) }));
  if (papers.length) out.papers = papers;
  if (typeof rep?.source === 'string' && rep.source) out.source = rep.source.slice(0, 200);
  if (typeof rep?.open_tab === 'string' && Object.hasOwn(PAGES, rep.open_tab)) out.open_tab = rep.open_tab;
  return out;
}
/** Milliseconds since the laptop last asked for work; null when unknown. */
const laptopAge = async (c: Ctx, now: number): Promise<number | null> => {
  const s = (await rest(c, 'ar_adam_state?select=laptop_seen_at&id=eq.1')).rows[0];
  const at = s && s.laptop_seen_at ? Date.parse(String(s.laptop_seen_at).replace(' ', 'T').replace(/(\.\d{3})\d+/, '$1')) : NaN;
  return Number.isFinite(at) ? Math.max(0, now - at) : null;
};
const laptopOk = async (c: Ctx, now: number): Promise<boolean> => { const a = await laptopAge(c, now); return a !== null && a < WEB_LAPTOP_MS; };
/** «من 6 دقايق» / «من 3 ساعات». */
const since = (ms: number): string => {
  const m = Math.round(ms / 60_000), h = Math.round(ms / 3_600_000);
  return m < 90 ? m + (m <= 10 ? ' دقايق' : ' دقيقة') : h === 1 ? 'ساعة' : h === 2 ? 'ساعتين' : h + (h <= 10 ? ' ساعات' : ' ساعة');
};

export async function handleWeb(req: Request, env: Env, fetchImpl: typeof fetch, now = Date.now()): Promise<Response> {
  const t0 = Date.now();
  const h = webCors(req.headers.get('origin'), env, req.headers.get('access-control-request-headers'));
  if (req.method === 'OPTIONS') return new Response('ok', { headers: h });
  if (req.method !== 'POST') return webReply(405, { error: 'method' }, h);
  if (!h['Access-Control-Allow-Origin']) return webReply(403, { error: 'origin', message: 'الطلب جاي من صفحة مش مسموح لها.' }, h);
  const anon = env.SUPABASE_ANON_KEY || env.SUPABASE_PUBLISHABLE_KEY || req.headers.get('apikey') || '';
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY || !env.GEMINI_API_KEY || !anon) return webReply(503, { error: 'not-configured', message: 'الإعدادات ناقصة على السيرفر.' }, h);
  const base = env.SUPABASE_URL.replace(/\/$/, '');
  const me = await fetchImpl(base + '/auth/v1/user', { headers: { Authorization: req.headers.get('authorization') || '', apikey: anon }, signal: AbortSignal.timeout(TIMEOUT_MS) }).catch(() => null);
  const user = me && me.ok ? await me.json().catch(() => null) as { id?: string } | null : null;
  if (!user?.id || user.id !== (env.OWNER_ID || OWNER_ID)) return webReply(403, { error: 'forbidden', message: 'ده لصاحب الصيدلية بس.' }, h);
  if (tooMany('web:' + user.id, now)) return webReply(429, { error: 'rate', message: 'استنى شوية وأسأل تاني.' }, h);
  let body: { action?: unknown; text?: unknown; history?: unknown; ctx?: unknown; id?: unknown; model?: unknown; cid?: unknown; cards?: unknown; photos?: unknown; names?: unknown; voice?: unknown; before?: unknown };
  try { body = await req.json(); } catch { return webReply(400, { error: 'body' }, h); }
  const c: Ctx = { base, key: env.SUPABASE_SERVICE_ROLE_KEY, fetch: fetchImpl };
  const convo = convoOf(body.cid);

  // the laptop's answer to a question we handed over
  if (body.action === 'poll') {
    const id = Number(body.id);
    if (!Number.isInteger(id) || id < 1) return webReply(400, { error: 'id' }, h);
    const row = (await rest(c, 'ar_adam_requests?select=status,reply&convo=eq.' + convo + '&id=eq.' + id + '&limit=1')).rows[0];
    if (!row) return webReply(404, { error: 'none' }, h);
    const status = String(row.status);
    const text = status === 'done' ? replyText(row.reply as Json | null) : status === 'error' ? 'اللاب ما قدرش يجاوب. جرّب تاني.' : '';
    const notes = status === 'working' ? workNotes((row.reply as Json | null)?.notes) : [];
    return webReply(200, { ok: true, status, text, ...(notes.length ? { notes } : {}), ...(status === 'done' ? replyExtras(row.reply as Json | null) : {}), laptop_ok: await laptopOk(c, now), ms: Date.now() - t0 }, h);
  }

  const text = typeof body.text === 'string' ? body.text.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim() : '';
  if (!text) return webReply(400, { error: 'text' }, h);
  if (text.length > WEB_MAX_TEXT) return webReply(413, { error: 'long', max: WEB_MAX_TEXT }, h);
  // his own sign-in only gets here: he may name a model in the request to compare speed and understanding (a name that is not a Gemini name is ignored)
  const asked = typeof body.model === 'string' && MODEL_RE.test(body.model.trim()) ? body.model.trim() : '';
  const model = (asked || env.GEMINI_WEB_MODEL || WEB_MODEL).trim();
  if (!MODEL_RE.test(model)) return webReply(500, { error: 'model' }, h);
  let usedModel = model;   // shown in the answer, so the model that really answered can be checked
  let gms = 0;   // how long understanding the sentence took (the rest of ms is reading the tables)
  const history = (Array.isArray(body.history) ? body.history as Turn[] : []).slice(-8)
    .map((x) => ({ who: x?.who === 'adam' ? 'adam' : 'me', text: String(x?.text || '').slice(0, MAX_TEXT) })).filter((x) => x.text);
  const ctx = body.ctx && typeof body.ctx === 'object' && !Array.isArray(body.ctx) ? body.ctx as Json : null;
  const done = async (w: Web, tool: string, fresh = true) => {
    const asof = fresh ? await dataAsOf(c) : null;
    return webReply(200, { ok: true, ...w, ...(asof ? { asof } : {}), tool, ms: Date.now() - t0, gms, model: usedModel }, h);
  };
  // the photos he sent with it (owner 2027-01-01; the page has put them in the bucket): only their paths go on, in the row's own words, the laptop opens them
  const photos = [...new Set((Array.isArray(body.photos) ? body.photos : []).filter((p): p is string => typeof p === 'string' && PHOTO_RE.test(p)))].slice(0, 6);
  // a file (PDF, Excel) goes with its own name, known by the first 8 letters of its place
  const given = Array.isArray(body.photos) ? body.photos : [], said = Array.isArray(body.names) ? body.names : [];
  const names = photos.map((p) => [p.split('/')[2].slice(0, 8), String(said[given.indexOf(p)] ?? '').replace(/[\[\]|\u0000-\u001f\u200e\u200f\u202a-\u202e]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40)]).filter((x) => x[1]);
  const shown = (photos.length ? ' [صور: ' + photos.join(', ') + ']' : '') + (names.length ? ' [ملفات: ' + names.map((x) => x.join('=')).join(' | ') + ']' : '');
  const spoken = body.voice === true ? ' [بالصوت]' : '';   // he is talking («كلّمني»): the brain answers with a sentence to hear too
  // what «آدم» answered him by himself a moment ago (a price, the stock): the brain did not see it, and «واشترينا منين» is about it
  const quickSaid = typeof body.before === 'string' ? body.before.replace(/[\[\]\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 400) : '';
  const justBefore = quickSaid && text.length + shown.length + spoken.length + quickSaid.length < 1340 ? ' [رد آدم قبلها: ' + quickSaid + ']' : '';
  if (text.length + shown.length + spoken.length > 1380) return webReply(413, { error: 'long', message: 'الكلام طويل مع الصور أو الملفات دي. قصّره شوية أو ابعته على مرتين.' }, h);
  // what became of the last cards on the page (kinds, states and ids only: «payment=done <id>»), so «الغيها» after one is understood
  // (the newest first; the queue's row holds 1500 characters, so with a long question the oldest cards are left out whole)
  let cards = typeof body.cards === 'string' ? body.cards.replace(/[^A-Za-z0-9=;,\-]+/g, ' ').trim().slice(0, 420) : '';
  for (const room = 1500 - 130 - text.length - shown.length - spoken.length - justBefore.length; cards.length > room;) cards = cards.includes(';') ? cards.slice(0, cards.lastIndexOf(';')) : '';
  // hand the question to the laptop (it is told this is a reading question: an operation only comes back as a card to confirm); null = the queue did not take it
  const handOver = async () => {
    const res = await fetchImpl(base + '/rest/v1/ar_adam_requests', {
      method: 'POST', headers: { ...serviceHeaders(c.key), 'Content-Type': 'application/json', Prefer: 'return=representation' },
      body: JSON.stringify({ convo, body: '[سؤال مكتوب من شاشة «اسأل السيستم»: قراية وتحليل بس، من غير تنفيذ أو إرسال أو تسجيل] ' + text + spoken + justBefore + shown + (cards ? ' [كروت الشاشة: ' + cards + ']' : '') }), signal: AbortSignal.timeout(TIMEOUT_MS),
    }).catch(() => null);
    const row = res && res.ok ? (await res.json().catch(() => null) as Json[] | null)?.[0] : null;
    return row && row.id ? webReply(200, { ok: true, text: 'بعتّه للاب وهيرد هنا.', handoff: true, id: Number(row.id), laptop_ok: true, tool: 'analysis', ms: Date.now() - t0 }, h) : null;
  };

  // a photo or a file is only for the brain on the laptop: none of the quick tools can see it
  const isFile = photos.some((p) => !/\.(jpg|jpeg|png|webp)$/.test(p));
  if (photos.length) {
    const age = await laptopAge(c, now);
    if (age !== null && age < WEB_LAPTOP_MS) { const sent = await handOver(); if (sent) return sent; return done({ text: isFile ? 'مقدرتش أبعت الملف للاب. جرّب تاني.' : 'مقدرتش أبعت الصورة للاب. جرّب تاني.' }, 'analysis', false); }
    return done({ text: (isFile ? 'الملف محتاج اللاب يقراه' : 'الصورة محتاجة اللاب يشوفها') + '، واللاب مش واصل بالسيرفر' + (age === null ? '' : ' من ' + since(age)) + '. افتحه وابعتها تاني.' }, 'analysis', false);
  }

  // «أيوه» to «تقصد X؟»: answered at once
  const sug = ctx && ctx.suggest && typeof ctx.suggest === 'object' ? ctx.suggest as Json : null;
  if (sug) {
    const n = norm(text), s2 = ctx && ctx.suggest2 && typeof ctx.suggest2 === 'object' ? ctx.suggest2 as Json : null;
    const wantOf = (s: Json) => (WANTS.includes(String(s.want)) ? String(s.want) : 'price') as Want;
    if (YES.test(n)) return done(fromAnswer(await itemAnswer(c, Number(sug.id), wantOf(sug), now), 'من رصيد الصيدلية وآخر مشتريات'), 'item_info');
    if (s2 && (/التاني|الثاني|التانيه|التانى/.test(n) || norm(String(s2.name)).split(' ').some((w) => w.length > 2 && n.includes(w)))) return done(fromAnswer(await itemAnswer(c, Number(s2.id), wantOf(s2), now), 'من رصيد الصيدلية وآخر مشتريات'), 'item_info');
    if (NO.test(n)) return done({ text: 'طيب، اكتب اسم الصنف تاني.' }, 'item_info', false);
  }
  const page = pageOf(text);
  if (page) return done({ text: 'فتحتلك ' + PAGES[page] + '.', open_tab: page }, 'open_page', false);

  // ONE brain: with the laptop awake it answers everything, small talk and short questions too, so the chat is one conversation
  const age = await laptopAge(c, now);
  const awake = age !== null && age < WEB_LAPTOP_MS;
  if (awake) { const sent = await handOver(); if (sent) return sent; }
  // from here: the laptop is off (or the queue did not take the question): the quick tools
  const needLaptop = () => done({ text: awake ? 'مقدرتش أبعت السؤال للاب. جرّب تاني.' : 'السؤال ده محتاج اللاب، واللاب مش واصل بالسيرفر' + (age === null ? '' : ' من ' + since(age)) + ' (مقفول أو النت عنده واقع). شوفه واسأل تاني.' }, 'analysis', false);
  const quickMark = (source?: string) => [source, 'رد سريع من غير اللاب'].filter(Boolean).join(' · ');

  const tg = Date.now();
  let u = await understand(env, fetchImpl, model, text, history, ctx, WEB_SYSTEM(now), WEB_TOOLS);
  // a model name the API does not know (the «latest» alias moved): the plain one that always worked
  if (!u.pick && /gemini (404|400)/.test(u.why) && model !== TEXT_MODEL) { usedModel = TEXT_MODEL; u = await understand(env, fetchImpl, TEXT_MODEL, text, history, ctx, WEB_SYSTEM(now), WEB_TOOLS); }
  gms = Date.now() - tg;
  const { pick } = u;
  if (!pick) return needLaptop();   // Gemini not there
  if ('text' in pick) {
    // never «ask me another way» (owner 2026-12-21): Gemini's own words are shown only for a greeting / thanks / «what can you do»; any other sentence is a question for the laptop
    return SMALL_TALK.test(norm(text)) ? done({ text: pick.text.slice(0, 400) }, 'chat', false) : needLaptop();
  }
  // one sentence may ask for several things: each tool answers its own part, the answers sit one under the other
  const calls = oneItemOnce([pick, ...(u.more || [])]);
  const tools = new Set(calls.map((x) => x.tool));
  try {
    const outs: Web[] = [];
    for (const k of calls) {
      const w = await runWebTool(c, k.tool, k.args, text, ctx, now);
      if (!w) return needLaptop();   // «analysis», or a tool we do not know
      outs.push(w);
    }
    const fresh = [...tools].some((t) => !['open_page', 'by_voice'].includes(t));
    const tool = calls.length === 1 ? calls[0].tool : calls.map((k) => k.tool).join('+');
    if (outs.length === 1) return done(fresh ? { ...outs[0], source: quickMark(outs[0].source) } : outs[0], tool, fresh);
    const first = outs.find((w) => w.table);
    return done({
      text: outs.map((w) => w.text).join('\n'), table: first?.table,
      source: quickMark([...new Set(outs.map((w) => w.source).filter(Boolean))].join(' · ')), open_tab: outs.find((w) => w.open_tab)?.open_tab,
    }, tool, fresh);
  } catch {
    return done({ text: 'حصلت مشكلة وأنا بقرا الداتا. جرّب تاني.' }, 'error', false);
  }
}

/** Two item_info calls for the same item («بكام وعندنا منه كام») become one: every item answer already starts with the price, so only what else he asked is kept (two things = all). */
function oneItemOnce<T extends { tool: string; args: Json }>(calls: T[]): T[] {
  const out: T[] = [], at = new Map<string, number>(), wants = new Map<string, Set<string>>();
  for (const k of calls) {
    const key = k.tool === 'item_info' ? norm(String(k.args.name || '')) : '';
    if (!key) { out.push(k); continue; }
    const w = wants.get(key) || new Set<string>();
    if (k.args.want && k.args.want !== 'price') w.add(String(k.args.want));
    wants.set(key, w);
    if (!at.has(key)) { at.set(key, out.length); out.push(k); }
  }
  for (const [key, i] of at) {
    const w = [...wants.get(key)!];
    out[i] = { ...out[i], args: { ...out[i].args, want: w.length > 1 ? 'all' : w[0] || 'price' } };
  }
  return out;
}

/** Only a greeting, thanks or «what can you do» is answered by the model's own words (normalized text). */
const SMALL_TALK = /^(يا )?(اهلا|هلا|مرحبا|صباح|مساء|السلام|سلام|ازيك|عامل ايه|عامله ايه|شكرا|تسلم|كتر خيرك|متشكر|تمام|حاضر|ماشي|ساعدني)|(انت مين|مين انت|بتعمل ايه|بتعرف|بتقدر|تقدر تعمل|تعمل ايه|ايه الاوامر|اسالك ايه|اسال ايه)/;

/** One tool of the question box → its screen answer; null for a tool this box does not have (the laptop reads the question then). */
async function runWebTool(c: Ctx, tool: string, a: Json, text: string, ctx: Json | null, now: number): Promise<Web | null> {
  switch (tool) {
    case 'item_info': {
      const want = (WANTS.includes(String(a.want)) ? String(a.want) : 'price') as Want;
      return fromAnswer(await itemInfo(c, String(a.name || ''), want, now, ctx && ctx.item && typeof ctx.item === 'object' ? ctx.item as Json : null), 'من رصيد الصيدلية وآخر مشتريات');
    }
    case 'shortages': {
      const ctxBag = ctx && ctx.list === 'bag' ? String(ctx.bag || '') : '';
      const which = ctxBag && !a.bag && !/عام/.test(norm(text)) ? 'bag' : String(a.which || 'general');
      return fromAnswer(await shortages(c, which, String(a.bag || ''), false, now, ctxBag), which === 'bag' ? 'من حقائب النواقص' : 'من قايمة النواقص');
    }
    case 'balance': return fromAnswer(await balance(c, String(a.party || 'customer'), String(a.name || '')), a.party === 'vendor' ? 'من حسابات الموردين' : 'من حسابات العملاء');
    case 'sales': return salesWeb(c, a, now);
    case 'top_sellers': return topSellers(c, a, now);
    case 'top_balances': return topBalances(c, String(a.party || 'customer'), a.limit);
    case 'expiring': return expiring(c, a, now);
    case 'purchases': return purchasesWeb(c, a, now);
    case 'item_sales': return itemSalesWeb(c, a, now);
    case 'stock_summary': return stockSummary(c);
    case 'cash_boxes': return cashBoxes(c, a);
    case 'open_page': {
      const p = String(a.page || '');
      return PAGES[p] ? { text: 'فتحتلك ' + PAGES[p] + '.', open_tab: p } : { text: 'مش عارف الصفحة دي.' };
    }
    case 'by_voice': return { text: 'عشان أجهّزلك العملية هنا لازم اللاب يكون شغال، واللاب مش واصل دلوقتي. شغّله واطلبها تاني، أو اعملها من شاشتها.', by_voice: true };
    default: return null;
  }
}

const deno = (globalThis as unknown as { Deno?: { serve: (h: (req: Request) => Promise<Response>) => void; env: { toObject: () => Env } } }).Deno;
if (deno) deno.serve((req) => handle(req, deno.env.toObject(), fetch));
