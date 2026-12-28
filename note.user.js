// ==UserScript==
// @name         ナゲルゾーPへ送る（note）
// @namespace    https://ykiwm.github.io/nageruzo-mini/
// @version      1.1
// @description  noteの予約記事の画面にボタンを足し、題名・URL・公開日時をナゲルゾーP 小型版へ渡す。公開した記事の画面には、Obsidianの記事一覧へ書くボタンを足す
// @match        https://note.com/*
// @grant        none
// @noframes
// @run-at       document-idle
// @updateURL    https://ykiwm.github.io/nageruzo-mini/note.user.js
// @downloadURL  https://ykiwm.github.io/nageruzo-mini/note.user.js
// ==/UserScript==

// 画面に出ている文字を読むだけで、noteへの通信・変更は何もしない。
//   予約記事     … 「ナゲルゾーPへ」。告知のカードを作る
//   公開した記事 … 「noteの公開記事一覧(Obsidian)」。カードを通らず、Obsidian のプラグイン（ykiwm/obsidian-note-log）へ直接渡す
(() => {
  'use strict';
  const APP = 'ykiwm.github.io/nageruzo-mini/';
  const KEY = 'nageruzo-webapk';   // 小型版の「アプリの名前」。入っていれば共有の画面を通らずに開く
  const WHO = 'nageruzo-note-user';   // 入っていれば、この人の公開記事にだけ Obsidian のボタンを出す
  const ARTICLE = /^\/[^/]+\/n\/n[0-9a-z]+/;

  const byText = t => [...document.querySelectorAll('button,a')].filter(b => b.textContent.includes(t));
  // 「共有用リンクをコピー」は「…」のメニューにもあるので、「公開リンクをコピー」のすぐ近くの物を選ぶ
  function findSpot() {
    const pub = byText('公開リンクをコピー')[0];
    if (!pub) return null;
    let box = pub.parentElement;
    for (let i = 0; i < 3 && box; i++, box = box.parentElement) {
      const hit = byText('共有用リンクをコピー').find(b => box.contains(b));
      if (hit) return hit;
    }
    return pub;
  }
  // 記事の題名にも日付が入ることがあるので、「公開日時」「公開予定」に続く物だけを見る
  const planned = () => document.body.innerText.match(/公開(?:日時|予定)[\s：:]*(\d{4})年(\d{1,2})月(\d{1,2})日\s*(\d{1,2}):(\d{2})/);
  function read() {
    const m = planned();
    const p = v => v.padStart(2, '0');
    const path = location.pathname.match(ARTICLE)?.[0];
    return {
      title: (document.querySelector('h1')?.innerText || '').replace(/\s+/g, ' ').trim(),
      at: m ? `${m[1]}-${p(m[2])}-${p(m[3])} ${p(m[4])}:${m[5]}` : '',
      // ?以降には下書きを見せるための合言葉が付くことがあるので、必ず落とす
      url: path ? location.origin + path : ''
    };
  }
  /** 公開した記事の画面なら、書く中身とボタンの置き場所を返す。予約・下書き・記事でない画面なら null */
  function readPublished() {
    const [, user, id] = location.pathname.match(/^\/([^/]+)\/n\/(n[0-9a-z]+)/) || [];
    if (!id || new URLSearchParams(location.search).has('prev_access_key')) return null;   // 合言葉つきは下書きの下見
    const art = document.querySelector('article');
    const h1 = art?.querySelector('h1'), time = art?.querySelector('time[datetime]');
    const at = Date.parse(time?.getAttribute('datetime') || '');
    if (!h1 || !(at <= Date.now())) return null;
    // 画面が移る途中は、URLだけ先に次の記事へ変わっていることがある
    const shown = art.querySelector('[data-note-key]')?.dataset.noteKey;
    if (shown && shown !== id) return null;
    let spot = time;   // 題名と並ぶ所まで上がり、筆者と日付の行のすぐ下に置く
    while (!spot.parentElement.contains(h1)) spot = spot.parentElement;
    return {
      user, spot,
      date: new Date(at + 9 * 36e5).toISOString().slice(0, 10),   // 日本の日付
      title: h1.innerText.replace(/\s+/g, ' ').trim(),
      url: `https://note.com/${user}/n/${id}`
    };
  }
  // 小型版の lib.js の noteLogUrl と同じ形
  const logUrl = d => 'obsidian://note-log?' + ['date', 'title', 'url'].map(k => `${k}=${encodeURIComponent(d[k])}`).join('&');
  const message = d => [d.title, d.at && `公開日時 ${d.at}`].filter(Boolean).join('\n');
  const get = k => { try { return localStorage.getItem(k) || ''; } catch { return ''; } };
  const put = (k, v) => { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); return true; } catch { return false; } };
  const getApp = () => get(KEY), setApp = v => put(KEY, v);

  const host = document.createElement('span');
  host.id = 'nageruzo-send';
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `<style>
    :host{all:initial;display:inline-block;vertical-align:middle;margin:4px 12px}
    :host(.pub){display:block;margin:12px 0}
    .r{display:inline-flex;flex-wrap:wrap;gap:6px}
    button,#obs{min-height:44px;box-sizing:border-box;padding:8px 16px;border:0;border-radius:8px;background:#0f5c40;color:#fff;font:700 15px/1.3 sans-serif;cursor:pointer}
    #obs{display:inline-flex;align-items:center;text-decoration:none}
    #set{padding:8px 12px;background:#0a4630}
    #box{position:fixed;left:12px;bottom:12px;z-index:2147483647;width:min(480px,calc(100vw - 24px));box-sizing:border-box;padding:16px;border-radius:12px;background:#0f5c40;color:#fff;font:15px/1.6 sans-serif;box-shadow:0 4px 20px #0008}
    #box p{margin:0 0 8px}#box b{font-size:16px}#form p{font-size:14px}
    input{width:100%;min-height:44px;box-sizing:border-box;margin:0 0 10px;padding:8px 10px;border:0;border-radius:8px;background:#fff;color:#10211a;font:15px sans-serif}
    #box button{background:#b4ec7a;color:#0b2a1c}#box #close,#box #clear,#box #all{background:#0a4630;color:#fff}
    [hidden]{display:none!important}
  </style><span class="r"><button id="send">ナゲルゾーPへ</button><a id="obs" hidden>noteの公開記事一覧(Obsidian)</a><button id="set">設定</button></span>
  <div id="box" hidden><p id="msg" role="status"></p>
    <div id="form"><p><b>共有の画面を通らずに開く</b></p>
      <p>1. Chromeのアドレス欄に chrome://webapks と入れて開く。<br>2. 「ナゲルゾーP」の所の Package name（org.chromium.webapk. で始まる文字）をコピーする。<br>3. 下に貼って保存する。空にすると、共有の画面に戻る。</p>
      <input id="pkg" autocapitalize="off" autocomplete="off" spellcheck="false" placeholder="org.chromium.webapk.…"></div>
    <p id="who"></p>
    <div class="r"><button id="mine"></button><button id="all">だれの記事にも出す</button><button id="save">保存</button><button id="clear">共有に戻す</button><button id="close">閉じる</button></div></div>`;
  const $ = id => root.getElementById(id);
  let now = null;   // 公開した記事の画面なら、その記事
  function show(msg, form) {
    const who = get(WHO), pub = !!now;
    $('msg').textContent = msg; $('msg').hidden = !msg;
    $('form').hidden = $('save').hidden = !form || pub;
    $('clear').hidden = pub || !getApp();
    $('who').hidden = !form || !(pub || who);
    $('who').textContent = `Obsidianのボタンは、${who ? `${who} の公開記事にだけ出している。` : 'だれの公開記事にも出している。自分の記事を開いて下のボタンを押すと、ほかの人の記事には出なくなる。'}`;
    $('mine').hidden = !form || !pub || now.user === who;
    if (pub) $('mine').textContent = `${now.user} の記事だけに出す`;
    $('all').hidden = !form || !who;
    if (form) $('pkg').value = getApp();
    $('box').hidden = false;
  }

  $('send').addEventListener('click', async () => {
    const d = read(), app = getApp();
    $('box').hidden = true;
    if (!d.url || !d.at) return show(`読めない物があったので、送らなかった（${[!d.url && 'URL', !d.at && '公開日時'].filter(Boolean).join('・')}）`);
    if (app) {
      const q = new URLSearchParams({ title: d.title, text: message(d), url: d.url });
      const a = document.createElement('a');
      a.href = `intent://${APP}?${q}#Intent;scheme=https;package=${app};end`;
      root.append(a); a.click(); a.remove();
      // 小型版が開けば、この画面は裏に回る
      setTimeout(() => { if (document.visibilityState === 'visible') show('小型版が開かなかったら、アプリの名前が違うか、変わったのかもしれない。「共有に戻す」を押すと、共有の画面で送れる。'); }, 3000);
      return;
    }
    if (!navigator.share) return show('このブラウザでは、共有の画面を呼べない');
    try { await navigator.share({ title: d.title, text: message(d), url: d.url }); }
    catch (e) { if (e.name !== 'AbortError') show(`共有の画面を呼べなかった（${e.name}）`); }
  });
  // リンクそのものを押させる（Firefoxは、人が押したリンクでないと別のアプリを開かないことがある）
  $('obs').addEventListener('click', () => {
    $('box').hidden = true;
    let left = false;   // Obsidian が開けば、この画面は裏に回る。戻ってきてから知らせを出さないよう、覚えておく
    const seen = () => { left ||= document.visibilityState !== 'visible'; };
    document.addEventListener('visibilitychange', seen);
    setTimeout(() => { document.removeEventListener('visibilitychange', seen); if (!left && now && document.visibilityState === 'visible') show('Obsidianが開かなかったら、Firefoxの設定の「アプリでリンクを開く」が「しない」になっていないか確かめてほしい。'); }, 5000);
  });
  $('mine').addEventListener('click', () => { if (now) show(put(WHO, now.user) ? `${now.user} の公開記事にだけ出す形にした` : 'このブラウザに保存できなかった'); });
  $('all').addEventListener('click', () => show(put(WHO, '') ? 'だれの公開記事にも出す形にした' : 'このブラウザに保存できなかった'));
  $('set').addEventListener('click', () => show('', true));
  $('close').addEventListener('click', () => { $('box').hidden = true; });
  $('clear').addEventListener('click', () => { setApp(''); show('共有の画面で送る形に戻した'); });
  $('save').addEventListener('click', () => {
    const v = $('pkg').value.trim(), app = v.match(/org\.chromium\.webapk\.\w+/)?.[0] || '';
    if (v && !app) return show('org.chromium.webapk. で始まる文字を入れてほしい', true);
    if (!setApp(app)) return show('このブラウザに保存できなかった', true);
    show(app ? '保存した。次から小型版を直接開く' : '共有の画面で送る形にした');
  });

  // noteは読み直さずにページが移り、画面も描き直すので、ときどき見直して置き直す
  function place() {
    const plan = findSpot(), pub = readPublished(), who = get(WHO);
    // 予約記事の画面では、今まで通り「ナゲルゾーPへ」だけを出す
    const next = pub && !(plan && planned()) ? pub : null;
    if (now?.url !== next?.url) $('box').hidden = true;   // 別の記事へ移ったら、前の記事の知らせを残さない
    now = next;
    host.classList.toggle('pub', !!now);
    $('send').hidden = !!now; $('obs').hidden = !now;
    if (now) $('obs').href = logUrl(now);
    const spot = now ? (!who || who === now.user) && now.spot : plan;
    if (!spot) { if (host.isConnected) { $('box').hidden = true; host.remove(); } return; }
    if (host.previousElementSibling !== spot) spot.after(host);
  }
  // 初めの1回も少し待つ。noteが画面を組み立て終える前に物を足すと、組み立ての邪魔になる
  setInterval(place, 1500);
})();
