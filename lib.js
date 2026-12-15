// 画面に触らない計算だけを置く（tests/tablet-lib.mjs で確かめる）

/** https のURLなら整えて返す。それ以外は空 */
export function webUrl(v) {
  try {
    const u = new URL(String(v ?? '').trim());
    return u.protocol === 'https:' ? u.href : '';
  } catch { return ''; }
}

/** 共有の途中で付く、計測用の印だけを外す */
export function cleanUrl(v) {
  const u = new URL(v);
  const before = u.search;
  const youtube = /(^|\.)(youtube\.com|youtu\.be)$/.test(u.hostname);
  for (const k of [...u.searchParams.keys()]) {
    if (/^utm_/.test(k) || ['sub_rt', 'fbclid', 'gclid'].includes(k) || (youtube && k === 'si')) u.searchParams.delete(k);
  }
  return u.search === before ? v : u.href;
}

/**
 * 「共有」で届いた中身から、題名とURLを取り出す。何も無ければ null。
 * Android では url が空で、URLは text（まれに title）に混ざって届く。
 */
export function parseShare(params) {
  const get = k => (params.get(k) || '').trim();
  const [title, text, url] = [get('title'), get('text'), get('url')];
  if (!title && !text && !url) return null;
  const re = /https?:\/\/[^\s<>"'「」『』（）、。　]+/;
  let found = '';
  for (const s of [url, text, title]) {
    const m = s.match(re);
    if (m) { try { found = cleanUrl(m[0]); break; } catch { /* URLとして読めない物は飛ばす */ } }
  }
  const rest = s => s.replace(new RegExp(re, 'g'), '').split('\n').map(x => x.trim()).find(Boolean) || '';
  return { name: rest(title) || rest(text), url: found };
}

export const MODEL = 'gemini-3.5-flash-lite';

/** 翻訳の頼み方。文面はPC版（src/main.js の translate）と同じ */
export function translateRequest(text, key) {
  return {
    url: `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`,
    init: {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        contents: [{ parts: [{ text:
          `Translate the following Japanese text to English.\n` +
          `- Preserve the EXACT line break structure: the output must have the same number of lines as the input\n` +
          `- Each line in the input corresponds to exactly one line in the output (blank lines stay blank)\n` +
          `- Return ONLY the translation, no explanations or notes\n\n` +
          `Japanese text:\n${text}`
        }] }]
      })
    }
  };
}

export async function translate(text, key, fetcher = fetch) {
  const { url, init } = translateRequest(text, key);
  let res;
  try { res = await fetcher(url, { ...init, signal: AbortSignal.timeout(30000) }); }
  catch { throw new Error('翻訳につながらなかった。ネットの状態を確かめてほしい'); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const m = data.error?.message || '';
    if (res.status === 401 || res.status === 403 || /api key/i.test(m)) throw new Error('Geminiの鍵が使えなかった。設定を確かめてほしい');
    if (res.status === 429) throw new Error('Geminiの回数の上限に達した。しばらく待ってほしい');
    throw new Error(`翻訳できなかった（${res.status}）${m.slice(0, 80)}`);
  }
  const out = (data.candidates?.[0]?.content?.parts || []).filter(p => !p.thought).map(p => p.text || '').join('').trim();
  if (!out) throw new Error('翻訳が空で返ってきた。もう一度押してほしい');
  return out;
}
