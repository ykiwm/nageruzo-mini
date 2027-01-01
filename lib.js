// 画面に触らない計算だけを置く（tests/tablet-lib.mjs で確かめる）

/** https のURLなら整えて返す。それ以外は空 */
export function webUrl(v) {
  try {
    const u = new URL(String(v ?? '').trim());
    return u.protocol === 'https:' ? u.href : '';
  } catch { return ''; }
}

/**
 * 投稿先のサイトの初めの値。並び順は、新しいカードに並ぶ順でもある。
 *   k 変わらない印（カードはこれで指す）  n 名前  u 投稿画面のURL（{text} に文章が入る）
 *   l 初めに選ぶ言語  b 開くブラウザ（''＝おまかせ、'firefox'）
 *   a 「＋ 告知」に並べる  w 「＋ 作品」に並べる  off 一覧から消した（使っているカードのために残す）
 */
export const DEFAULT_SITES = [
  { k: 'youtube', n: 'YouTube', u: 'https://studio.youtube.com/', l: 'ja', b: '', a: false, w: true },
  { k: 'xfolio', n: 'Xfolio', u: 'https://xfolio.jp/', l: 'ja', b: '', a: false, w: true },
  { k: 'cara', n: 'Cara', u: 'https://cara.app/', l: 'en', b: '', a: true, w: true },
  { k: 'note', n: 'note', u: 'https://note.com/notes/new', l: 'ja', b: '', a: false, w: true },
  { k: 'misskey', n: 'Misskey', u: 'https://misskey.io/share?text={text}', l: 'ja', b: '', a: true, w: true },
  { k: 'bluesky', n: 'Bluesky', u: 'https://bsky.app/intent/compose?text={text}', l: 'en', b: '', a: true, w: true },
  { k: 'discord', n: 'Discord', u: 'https://discord.com/channels/@me', l: 'ja', b: '', a: true, w: false }
];

/** 前の版で保存した中身を、サイトの一覧を持つ形へ移す。済んでいれば何も変えない */
export function migrate(v, newKey) {
  if (Array.isArray(v.sites)) return v;
  const { sv, dc, ...set } = v.set || {};
  const sites = DEFAULT_SITES.map(s => ({ ...s }));
  if (sv) sites.find(s => s.k === 'misskey').u = `https://${sv}/share?text={text}`;
  if (dc) sites.find(s => s.k === 'discord').u = dc;
  // カードごとに足していたサイト（k が 'x'）も一覧へ入れる
  const cards = v.cards.map(c => ({ ...c, sites: c.sites.map(s => {
    if (s.k !== 'x') return s;
    const { n, u, ...rest } = s;
    let d = sites.find(x => x.n === n && x.u === u);
    if (!d) sites.push(d = { k: newKey(), n, u, l: s.l, b: '', a: false, w: false });
    return { ...rest, k: d.k };
  }) }));
  return { ...v, cards, set, sites };
}

/**
 * 保存した中身を、今の版の初めの値に合わせる。済んだ所は ver で覚え、二度は直さない。
 *   1: Cara を「＋ 告知」にも並べる
 */
export const VER = 1;
export function upgrade(v) {
  const ver = v.ver || 0;
  if (ver >= VER) return v;
  const sites = v.sites.map(s => (ver < 1 && s.k === 'cara' ? { ...s, a: true } : s));
  return { ...v, sites, ver: VER };
}

/** 入力されたURLを整える。使えない物は空 */
export function siteUrl(v) {
  const u = String(v ?? '').trim().replace(/%7Btext%7D/gi, '{text}');
  return webUrl(u.replaceAll('{text}', 'x')) ? u : '';
}
export const fills = u => u.includes('{text}');
/** 「文章を入れる」ボタンが出るサイトか（open.user.js の @match と対） */
export const takesText = u => !fills(u) && /^https:\/\/((discord|note|studio\.youtube)\.com|([^/]+\.)?(cara\.app|xfolio\.jp))\//.test(u);
export const limitOf = u => (/^https:\/\/bsky\.app\//.test(u) ? 300 : 0);

/**
 * 実際に開くリンクを作る。firefox のときは「このアプリで開け」と宛名を書いた形にする。
 * Firefox が入っていなければ、Chrome が S.browser_fallback_url の方を開く。
 */
export function openUrl(u, text, firefox) {
  const url = u.replaceAll('{text}', () => encodeURIComponent(text));
  if (!firefox) return url;
  return `intent://${url.replace(/^https:\/\//i, '')}#Intent;scheme=https;package=org.mozilla.firefox;` +
    `S.browser_fallback_url=${encodeURIComponent(url)};end`;
}

/**
 * まとめて開くときに、中継ページ（open.html）へ渡す荷物。URLの # の後ろに入れるので、サーバーへは送られない。
 *   p はコピーしてある画像の数
 *   { id 押すたびに変わる印, p, n カードの名前, t:{ja,en} 使う言語の文章, s:[{ n サイト名, u 投稿画面のURL, l 言語 }] }
 */
export const packOpen = o => encodeURIComponent(JSON.stringify(o));
/** 荷物を読む。壊れていれば null。https でない行き先は捨てる */
export function readOpen(hash) {
  try {
    const o = JSON.parse(decodeURIComponent(String(hash).replace(/^#/, ''))), str = v => (typeof v === 'string' ? v : '');
    const s = o.s.map(x => ({ n: str(x.n), u: siteUrl(x.u), l: x.l === 'en' ? 'en' : 'ja' })).filter(x => x.u).slice(0, 30);
    return s.length && str(o.id) ? { id: o.id, n: str(o.n), p: Math.max(0, Math.trunc(o.p)) || 0, t: { ja: str(o.t?.ja), en: str(o.t?.en) }, s } : null;
  } catch { return null; }
}

/**
 * Android で開いているか。大きめのタブレットの Chrome は、初めから「PC版サイト」の表示になっていて
 * 「Linux のパソコン」と名乗る。そのため、指で触れる Linux も Android とみなす。
 */
export const isAndroid = (ua, touch) => /Android/.test(ua) || (/Linux/.test(ua) && touch > 0);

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

// noteのボタン（note.user.js）が本文に入れてくる、予約の公開日時
const PUB = /公開日時 (\d{4}-\d{2}-\d{2}) (\d{2}:\d{2})/;

/** 'YYYY-MM-DD' の翌日 */
export function nextDay(day) {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

/** noteのユーザー名。プロフィールのURLや @ 付きで入れられても名前だけにする */
export const noteUser = v => String(v ?? '').trim().replace(/^https?:\/\/note\.com\//, '').replace(/^@/, '').replace(/[/?#].*$/, '');
/** 自分のnoteの記事か */
export function isMyNote(url, user) {
  try {
    const u = new URL(url);
    return !!user && u.hostname === 'note.com' && u.pathname.toLowerCase().startsWith(`/${user.toLowerCase()}/n/`);
  } catch { return false; }
}

/**
 * Obsidian の「note記事一覧」プラグイン（ykiwm/obsidian-note-log）へ記事を渡すリンク。noteの記事でなければ空。
 *   date  … noteのボタンから届いた公開日時（pub）の日。無ければ today（'YYYY-MM-DD'）
 *   title … カードの名前
 *   url   … 記事のURL（? から後ろは落とす）
 * 差し込む場所と、もう載っているかは、プラグインがノートを読んで決める。
 */
export function noteLogUrl({ name = '', url = '', pub = '' }, today) {
  const m = String(url).trim().match(/^https:\/\/note\.com\/([A-Za-z0-9_\-]+)\/n\/(n[0-9a-z]+)(?:[?#/]|$)/);
  if (!m) return '';
  const date = /^\d{4}-\d{2}-\d{2}/.test(pub) ? pub.slice(0, 10) : today;
  const q = { date, title: String(name).trim(), url: `https://note.com/${m[1]}/n/${m[2]}` };
  // 空白を「+」にせず %20 で送る（受け手が「+」を空白と読むとは限らないため）
  return 'obsidian://note-log?' + Object.entries(q).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
}

// 公開の10分後。'YYYY-MM-DDTHH:MM' で受けて返す
const soonAfter = pub => new Date(Date.parse(`${pub}Z`) + 6e5).toISOString().slice(0, 16);

/**
 * 記事を受け取ったときの告知の日時を決める。変えないときは null。
 *   公開日時が届いた … 12:00までの公開（AM）なら当日、それより後（PM）なら翌日。境目はPC版と同じ。
 *     当日の告知が公開より先か同時になるときだけ、公開の10分後にする。
 *     前と同じ公開日時なら、手で直した日付を尊重して触らない
 *   自分の記事だけ届いた … 日時が空のときだけ、今日の翌日
 * 時刻は、もう入っていればそれを残し、無ければ time を使う。
 */
export function announceAt({ at = '', pub = '' }, got, { today, time, mine }) {
  // 「公開の10分後」で入れた時刻は選ばれた時刻ではないので、送り直しのときに引き継がない
  const keep = (pub && at === soonAfter(pub) ? '' : at.slice(11)) || time;
  if (got.pub) {
    if (got.pub === pub && at) return null;
    const day = got.pub.slice(0, 10);
    if (got.pub.slice(11) > '12:00') return `${nextDay(day)}T${keep}`;
    return `${day}T${keep}` > got.pub ? `${day}T${keep}` : soonAfter(got.pub);
  }
  return mine && !at ? `${nextDay(today)}T${keep}` : null;
}

/** 'HH:MM' の一覧を整える（重なりを除いて早い順）。空になったら 12:00 */
export function cleanTimes(a) {
  const t = [...new Set((Array.isArray(a) ? a : []).filter(x => /^([01]\d|2[0-3]):[0-5]\d$/.test(x)))].sort();
  return t.length ? t : ['12:00'];
}

/** タグのボタンの一覧（n 名前、t 入れる文章）を整える。文章が空の物は除く */
export const cleanTags = a => (Array.isArray(a) ? a : [])
  .map(x => ({ n: String(x?.n ?? '').trim(), t: String(x?.t ?? '').trim() })).filter(x => x.t);

const endsWithTag = t => /(^|\s)[#＃]\S+$/.test(t);
/** 文章にそのタグが入っているか。「#絵」を「#絵本」の一部と取り違えないよう、タグの切れ目まで見る */
export function hasTag(text, tag) {
  for (let i = text.indexOf(tag); tag && i >= 0; i = text.indexOf(tag, i + 1)) {
    if (!endsWithTag(tag) || !/^[\p{L}\p{N}\p{M}_]/u.test(text.slice(i + tag.length))) return true;
  }
  return false;
}
/** 進捗報告の文章か。名前か中身に「進捗」とあるタグのボタン（tags）の文章が、入っているかで見分ける */
export const isProgress = (text, tags) => cleanTags(tags).some(x => /進捗/.test(x.n + x.t) && hasTag(text, x.t));
/** 文章の start～end にタグを差し込む。前後の文字とくっつくとタグにならないので、間を1つ空ける */
export function putTag(text, tag, start = text.length, end = start) {
  const a = text.slice(0, start), b = text.slice(end);
  const put = (/^[#＃]/.test(tag) && /\S$/.test(a) ? ' ' : '') + tag + (endsWithTag(tag) && /^\S/.test(b) ? ' ' : '');
  return { text: a + put + b, caret: a.length + put.length };
}

/**
 * 「共有」で届いた中身から、題名とURLを取り出す。noteのボタンからなら公開日時（pub）も。何も無ければ null。
 * Android では url が空で、URLは text（まれに title）に混ざって届く。
 */
export function parseShare(params) {
  const get = k => (params.get(k) || '').trim();
  const p = get('text').match(PUB);
  const [title, text, url] = [get('title'), get('text').replace(PUB, '').trim(), get('url')];
  if (!title && !text && !url) return null;
  const re = /https?:\/\/[^\s<>"'「」『』（）、。　]+/;
  let found = '';
  for (const s of [url, text, title]) {
    const m = s.match(re);
    if (m) { try { found = cleanUrl(m[0]); break; } catch { /* URLとして読めない物は飛ばす */ } }
  }
  const rest = s => s.replace(new RegExp(re, 'g'), '').split('\n').map(x => x.trim()).find(Boolean) || '';
  return { name: rest(title) || rest(text), url: found, pub: p && !Number.isNaN(Date.parse(`${p[1]}T${p[2]}Z`)) ? `${p[1]}T${p[2]}` : '' };
}

/**
 * 記事の題名を取りに行く。取れなければ空。
 * noteのアプリは共有のときURLしか渡さず、noteのページはブラウザから直接は読めない。
 * そこで、Blueskyがリンクカードを作るときに使う入口に尋ねる（記事のURLだけが送られる）。
 */
export async function fetchTitle(url, fetcher = fetch) {
  try {
    const res = await fetcher(`https://cardyb.bsky.app/v1/extract?url=${encodeURIComponent(url)}`, { signal: AbortSignal.timeout(15000) });
    if (!res.ok) return '';
    const d = await res.json();
    let t = typeof d.title === 'string' ? d.title.replace(/\s+/g, ' ').trim() : '';
    // noteの題名は「題名｜書いた人」で来るので、書いた人を外す
    if (/(^|\.)note\.com$/.test(new URL(url).hostname)) t = t.replace(/｜[^｜]*$/, '').trim() || t;
    return t.slice(0, 120);
  } catch { return ''; }
}

/** Android の共有画面へ一度に渡せる上限（Chrome の決まり） */
export const SHARE_MAX = 10, SHARE_BYTES = 50 * 1024 * 1024;
/** ファイルの一覧を共有できないわけ。できるなら空 */
export function shareProblem(files) {
  if (files.length > SHARE_MAX) return `一度に共有できるのは${SHARE_MAX}個まで。1つずつの「共有」を使ってほしい`;
  if (files.reduce((n, f) => n + f.size, 0) > SHARE_BYTES) return `一度に共有できるのは合わせて50MBまで。${files.length > 1 ? '1つずつの「共有」を使ってほしい' : '投稿画面で、元のファイルを選んでほしい'}`;
  return '';
}
/** ファイルの大きさの見せ方 */
export const sizeOf = n => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))}KB` : `${(n / 1024 / 1024).toFixed(1)}MB`);

/** JPEGに、撮った場所や機種などの情報（APP1）が付いているか */
export function hasShotInfo(b) {
  for (let p = 2; p + 4 <= b.length && b[p] === 0xff && b[p + 1] !== 0xda; p += 2 + (b[p + 2] << 8 | b[p + 3])) if (b[p + 1] === 0xe1) return true;
  return false;
}

/** 「動くままコピー」「まとめてコピー」で運べる大きさの上限。大きすぎると、途中の画像を作れない */
export const PACK_BYTES = 30 * 1024 * 1024;
/**
 * ファイルの中身を、1粒（RGB）に3バイトずつ入れた画像の点に置き換える。元へ戻すのは paste.user.js の unpack。
 *   並び … 目印 'NGZ1'、説明の長さ（4バイト）、説明（JSON：name・type・size・sum）、中身
 * いくつかをまとめて運ぶときの説明は { files:[{ name, type, size }], sum }。中身は、files の順につなげる
 * クリップボードには止まったPNGしか入らないので、GIFや動画はこの形で運ぶ。透明にすると色が変わるため、すべて不透明にする
 */
export function packPixels(bytes, meta) {
  const head = new TextEncoder().encode(JSON.stringify(meta)), total = 8 + head.length + bytes.length;
  const w = Math.max(8, Math.ceil(Math.sqrt(total / 3))), h = Math.ceil(total / 3 / w);
  const raw = new Uint8Array(w * h * 3), data = new Uint8ClampedArray(w * h * 4);
  raw.set([78, 71, 90, 49]); new DataView(raw.buffer).setUint32(4, head.length);
  raw.set(head, 8); raw.set(bytes, 8 + head.length);
  for (let i = 0, o = 0; i < raw.length; i += 3, o += 4) {
    data[o] = raw[i]; data[o + 1] = raw[i + 1]; data[o + 2] = raw[i + 2]; data[o + 3] = 255;
  }
  return { w, h, data };
}

export const MODEL = 'gemini-3.5-flash-lite';

/** タグ（行の頭か空白の後の #… ／ ＃…）を、翻訳で変わらない印 {{T0}} {{T1}} … に置き換える */
export function maskTags(text) {
  const tags = [];
  const masked = text.replace(/(^|\s)([#＃][^\s#＃]+)/gu, (_, sp, t) => `${sp}{{T${tags.push(t) - 1}}}`);
  return { masked, tags };
}
/** 印をタグに戻す。訳から落ちた印のタグは、最後の行の終わりに足す */
export function unmaskTags(text, tags) {
  const used = new Set();
  let out = text.replace(/\{\{\s*T(\d+)\s*\}\}/g, (m, i) => (tags[i] == null ? m : (used.add(+i), tags[i])));
  const lost = tags.filter((_, i) => !used.has(i));
  if (lost.length) out = out.replace(/\s*$/, '') + ' ' + lost.join(' ');
  return out;
}

/** 翻訳の頼み方。文面はPC版（src/main.js の translate）と同じで、タグの印を残す決まりだけを足した */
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
          `- Keep placeholders like {{T0}} exactly as they are, in the same position\n` +
          `- Return ONLY the translation, no explanations or notes\n\n` +
          `Japanese text:\n${text}`
        }] }]
      })
    }
  };
}

/** タグはそのまま残して訳す。タグしか無い文章は、頼まずにそのまま返す */
export async function translate(text, key, fetcher = fetch) {
  const { masked, tags } = maskTags(text);
  if (!masked.replace(/\{\{T\d+\}\}/g, '').trim()) return text;
  const { url, init } = translateRequest(masked, key);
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
  return unmaskTags(out, tags);
}
