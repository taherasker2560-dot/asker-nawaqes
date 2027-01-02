// asker-voice: a natural Egyptian-Arabic voice for «آدم» and the bot (owner 2026-11-15: «عايز صوت يكون طبيعي زي ما انا بكلمك،
// سواء اللي بينطق من البوت او سواء ادم»). The phone's own voice is a small offline engine; this one is Gemini's speech model.
//   POST {text, voice?, style?, model?, stream?}   header x-adam-key: <Adam's 64-hex device key (phone or laptop)>
//        -> audio/wav (24 kHz, mono, 16 bit): the words spoken. `voice` is one of Gemini's voice names (default Charon, a man),
//           `style` a way of speaking (default none: an instruction in the text can be read aloud), `model` a speech model name.
//           With stream:true the answer is the raw 16-bit mono PCM (rate in the X-Voice-Rate header), sent as it is made.
//   POST {action:'models'}                same key -> the speech models this Gemini key can use (to choose one).
// Nothing is stored: the text goes to Gemini, the audio comes back. Secrets: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY (set by
// Supabase), GEMINI_API_KEY, GEMINI_TTS_MODEL (optional).
// Deploy with --no-verify-jwt (the phone has no sign-in): the device key is checked here, with ar_adam_role (service role only),
// so nobody without Adam's key can use the owner's Gemini quota.

type Env = Record<string, string | undefined>;
const DEFAULT_MODEL = 'gemini-2.5-flash-preview-tts';
const DEFAULT_VOICE = 'Charon';
// tried in this order after the asked-for model (the same voice sounds almost the same on all of them)
export const FALLBACK_MODELS = ['gemini-3.8-flash-lite-tts', 'gemini-3.8-flash-tts', 'gemini-3.1-flash-tts-preview'];
// NO style line by default (2026-11-15): the owner heard an English sentence before Adam's words, the model had spoken the
// instruction. The voice reads the Arabic text as it is; a style is sent only when a caller asks for one.
export const DEFAULT_STYLE = '';
export const MAX_TEXT = 500;
// Low "freedom" so every sentence comes out the same way, like the sample he picked (owner 2026-11-15: «انا عايز الصوت دايما ثابت زي
// الصوت اللي انا سمعته وانا بختار، مش عايزه يتغير بالشكل ده»). The model's default (1.0) changes the tone from one sentence to the next.
export const TEMPERATURE = 0.4;
const TIMEOUT_MS = 12000, GEMINI_TIMEOUT_MS = 40000, PER_MINUTE = 40;
const KEY_RE = /^[0-9a-f]{64}$/, VOICE_RE = /^[A-Za-z]{3,24}$/, MODEL_RE = /^gemini-[a-z0-9.\-]{0,60}tts[a-z0-9.\-]{0,30}$/;

const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
const serviceHeaders = (k: string): Record<string, string> => k.startsWith('sb_') ? { apikey: k } : { Authorization: 'Bearer ' + k, apikey: k };

// raw 16-bit mono PCM -> a WAV file the phone's player opens
export function wav(pcm: Uint8Array, rate = 24000): Uint8Array {
  const h = new DataView(new ArrayBuffer(44));
  const w = (o: number, s: string) => { for (let i = 0; i < s.length; i++) h.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); h.setUint32(4, 36 + pcm.length, true); w(8, 'WAVE'); w(12, 'fmt ');
  h.setUint32(16, 16, true); h.setUint16(20, 1, true); h.setUint16(22, 1, true); h.setUint32(24, rate, true);
  h.setUint32(28, rate * 2, true); h.setUint16(32, 2, true); h.setUint16(34, 16, true); w(36, 'data'); h.setUint32(40, pcm.length, true);
  const out = new Uint8Array(44 + pcm.length);
  out.set(new Uint8Array(h.buffer), 0); out.set(pcm, 44);
  return out;
}
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

// best effort, per running copy of the function: a key may ask at most PER_MINUTE times a minute
const seen = new Map<string, number[]>();
function tooMany(key: string, now: number): boolean {
  const list = (seen.get(key) || []).filter((t) => now - t < 60000);
  list.push(now);
  seen.set(key, list);
  if (seen.size > 50) for (const k of seen.keys()) { if (k !== key) seen.delete(k); }
  return list.length > PER_MINUTE;
}

export async function handle(req: Request, env: Env, fetchImpl: typeof fetch, now = Date.now()): Promise<Response> {
  if (req.method !== 'POST') return reply(405, { error: 'method' });
  const key = String(req.headers.get('x-adam-key') || '');
  if (!KEY_RE.test(key)) return reply(401, { error: 'key' });
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY || !env.GEMINI_API_KEY) return reply(503, { error: 'not-configured' });
  const base = env.SUPABASE_URL.replace(/\/$/, '');
  // who is this key? (the table of keys is closed to everybody but the service role)
  const rr = await fetchImpl(base + '/rest/v1/rpc/ar_adam_role', {
    method: 'POST', headers: { ...serviceHeaders(env.SUPABASE_SERVICE_ROLE_KEY), 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_key: key }), signal: AbortSignal.timeout(TIMEOUT_MS),
  }).catch(() => null);
  const role = rr && rr.ok ? await rr.json().catch(() => null) : null;
  if (role !== 'phone' && role !== 'laptop') return reply(401, { error: 'key' });
  if (tooMany(key, now)) return reply(429, { error: 'rate' });
  let body: { action?: unknown; text?: unknown; voice?: unknown; style?: unknown; model?: unknown; stream?: unknown };
  try { body = await req.json(); } catch { return reply(400, { error: 'body' }); }

  if (body.action === 'models') {
    const m = await fetchImpl('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', {
      headers: { 'x-goog-api-key': env.GEMINI_API_KEY }, signal: AbortSignal.timeout(TIMEOUT_MS),
    }).catch(() => null);
    const j = m && m.ok ? await m.json().catch(() => null) as { models?: { name?: string }[] } | null : null;
    if (!j) return reply(502, { error: 'gemini', status: m ? m.status : 0 });
    return reply(200, { ok: true, models: (j.models || []).map((x) => String(x.name || '').replace(/^models\//, '')).filter((n) => /tts/i.test(n)) });
  }

  // anything not plain text is refused; control characters go; at most MAX_TEXT characters
  const text = typeof body.text === 'string' ? body.text.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim() : '';
  if (!text) return reply(400, { error: 'text' });
  if (text.length > MAX_TEXT) return reply(413, { error: 'long', max: MAX_TEXT });
  const voice = body.voice === undefined ? DEFAULT_VOICE : String(body.voice);
  if (!VOICE_RE.test(voice)) return reply(400, { error: 'voice' });
  const model = body.model === undefined ? (env.GEMINI_TTS_MODEL || DEFAULT_MODEL).trim() : String(body.model);
  if (!MODEL_RE.test(model)) return reply(400, { error: 'model' });
  const style = body.style === undefined ? DEFAULT_STYLE : String(body.style).replace(/[\u0000-\u001f\u007f]+/g, ' ').slice(0, 300);

  const t0 = Date.now();
  // stream:true = the raw PCM (16 bit, mono, rate in X-Voice-Rate) comes as Gemini makes it, so the phone starts speaking after
  // about a second instead of after the whole sentence (owner 2026-11-15: «عايزه أسرع من كده»)
  const streaming = body.stream === true;
  // Every speech model has its OWN daily quota on the free plan (2026-11-15: the fast model ran out after about a hundred calls
  // while the others still answered), so when the asked-for model is out of quota (429) or down (5xx) the next one is tried.
  const chain = [model, ...FALLBACK_MODELS.filter((m) => m !== model)];
  let g: Response | null = null, used = model, why = '';
  for (const m of chain) {
    used = m;
    g = await fetchImpl(`https://generativelanguage.googleapis.com/v1beta/models/${m}:${streaming ? 'streamGenerateContent?alt=sse' : 'generateContent'}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY }, signal: AbortSignal.timeout(GEMINI_TIMEOUT_MS),
      body: JSON.stringify({
        contents: [{ parts: [{ text: style + text }] }],
        generationConfig: { responseModalities: ['AUDIO'], temperature: TEMPERATURE, speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } } },
      }),
    }).catch(() => null);
    if (g && g.status !== 429 && g.status < 500 && !(g.status === 404 && m !== model)) break;   // a fallback Google retired (404) = the next one
    if (g) why = (await g.text().catch(() => '')).replace(/\s+/g, ' ').slice(0, 900);
  }
  if (!g) return reply(504, { error: 'gemini-timeout' });
  if (g.status === 429) return reply(429, { error: 'gemini-busy', detail: why });
  if (g.status >= 500) return reply(502, { error: 'gemini', status: g.status, detail: why.slice(0, 300) });
  if (streaming) {
    if (!g.ok || !g.body) return reply(502, { error: 'gemini', status: g.status });
    const reader = g.body.getReader(), dec = new TextDecoder();
    let buf = '', end = '', sent = false;
    const stream = new ReadableStream<Uint8Array>({
      async pull(ctrl) {
        for (;;) {
          let lost = false;
          const { done, value } = await reader.read().catch(() => { lost = true; return { done: true as const, value: undefined }; });
          if (done) {
            // broken off (not «STOP», in the middle of a line, or the line to Google lost): the phone must know it was not the whole
            // sentence (2027-01-02, «أيوه» is only to what he heard). An error thrown here leaves the phone's connection hanging
            // (measured the same day: nothing came back in 16 s), so it is closed at once and ONE byte too many says it: sound is 16 bit, a
            // whole sentence is always an even number of bytes. No sound at all: an empty answer, and the phone's own voice says it.
            const cut = lost || !!buf.trim() || (end !== '' && end !== 'STOP');
            console.log(JSON.stringify({ voice: 'stream', chars: text.length, end: lost ? 'lost' : end || 'none', cut }));
            if (cut && sent) ctrl.enqueue(new Uint8Array(1));
            ctrl.close();
            return;
          }
          buf += dec.decode(value, { stream: true });
          const chunks: Uint8Array[] = [];
          for (let i = buf.indexOf('\n'); i >= 0; i = buf.indexOf('\n')) {
            const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
            if (!line.startsWith('data:')) continue;
            try {
              const c = JSON.parse(line.slice(5))?.candidates?.[0];
              if (c?.finishReason) end = String(c.finishReason);
              const d = c?.content?.parts?.find((p: { inlineData?: { data?: string } }) => p.inlineData?.data)?.inlineData?.data;
              if (d) chunks.push(unb64(d));
            } catch { /* a line that is not an audio event */ }
          }
          if (chunks.length) { sent = true; for (const c of chunks) ctrl.enqueue(c); return; }
        }
      },
      cancel() { reader.cancel().catch(() => {}); },
    });
    return new Response(stream, {
      status: 200,
      headers: { 'Content-Type': 'application/octet-stream', 'Cache-Control': 'no-store', 'X-Voice-Rate': '24000', 'X-Voice-Model': used, 'X-Voice-Voice': voice },
    });
  }
  const out = g.ok ? await g.json().catch(() => null) as { candidates?: { content?: { parts?: { inlineData?: { data?: string; mimeType?: string } }[] } }[] } | null : null;
  const part = out?.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data);
  if (!part?.inlineData?.data) return reply(502, { error: 'gemini', status: g.status });
  // «audio/L16;codec=pcm;rate=24000»
  const rate = Number(/rate=(\d{4,6})/.exec(String(part.inlineData.mimeType || ''))?.[1] || 24000);
  const pcm = unb64(part.inlineData.data);
  if (!pcm.length) return reply(502, { error: 'empty' });
  return new Response(wav(pcm, rate), {
    status: 200,
    headers: { 'Content-Type': 'audio/wav', 'Cache-Control': 'no-store', 'X-Voice-Model': used, 'X-Voice-Voice': voice, 'X-Voice-Ms': String(Date.now() - t0) },
  });
}

const deno = (globalThis as unknown as { Deno?: { serve: (h: (req: Request) => Promise<Response>) => void; env: { toObject: () => Env } } }).Deno;
if (deno) deno.serve((req) => handle(req, deno.env.toObject(), fetch));
