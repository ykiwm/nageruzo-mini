// ==UserScript==
// @name         ナゲルゾーPへ送る（note・試し）
// @namespace    https://ykiwm.github.io/nageruzo-mini/
// @version      0.1
// @description  noteの記事から題名・URL・公開日時を読み、ナゲルゾーP 小型版へ渡せるかを試す
// @match        https://note.com/*
// @grant        none
// @noframes
// @run-at       document-idle
// @updateURL    https://ykiwm.github.io/nageruzo-mini/note.user.js
// @downloadURL  https://ykiwm.github.io/nageruzo-mini/note.user.js
// ==/UserScript==

// 画面に出ている文字を読むだけで、noteへの通信・変更は何もしない。
(() => {
  'use strict';
  const APP = 'ykiwm.github.io/nageruzo-mini/';
  const ARTICLE = /^\/[^/]+\/n\/n[0-9a-z]+/;

  function read() {
    const body = document.body.innerText;
    // 記事の題名にも日付が入ることがあるので、「公開日時」「公開予定」に続く物だけを見る
    const m = body.match(/公開(?:日時|予定)[\s：:]*(\d{4})年(\d{1,2})月(\d{1,2})日\s*(\d{1,2}):(\d{2})/);
    const p = v => v.padStart(2, '0');
    const path = location.pathname.match(ARTICLE)?.[0];
    return {
      title: (document.querySelector('h1')?.innerText || '').replace(/\s+/g, ' ').trim(),
      at: m ? `${m[1]}-${p(m[2])}-${p(m[3])} ${p(m[4])}:${m[5]}` : '',
      // ?以降には下書きを見せるための合言葉が付くことがあるので、必ず落とす
      url: path ? location.origin + path : '',
      spot: [...document.querySelectorAll('button,a')].some(b => b.textContent.includes('共有用リンクをコピー'))
    };
  }
  const message = d => [d.title, d.at && `公開日時 ${d.at}`].filter(Boolean).join('\n');

  const host = document.createElement('div');
  host.id = 'nageruzo-test';
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `<style>
    :host{all:initial}
    section{position:fixed;left:12px;bottom:12px;z-index:2147483647;width:min(420px,calc(100vw - 24px));box-sizing:border-box;padding:14px;border-radius:12px;background:#0f5c40;color:#fff;font:15px/1.5 sans-serif;box-shadow:0 4px 20px #0008}
    b{font-size:16px}dl{margin:8px 0;display:grid;grid-template-columns:auto 1fr;gap:2px 10px}dt{color:#cfe8da}dd{margin:0;overflow-wrap:anywhere}
    .r{display:flex;gap:8px;flex-wrap:wrap}
    button,a{flex:1 1 auto;min-height:44px;box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;padding:8px 12px;border:0;border-radius:8px;background:#b4ec7a;color:#0b2a1c;font:700 15px sans-serif;text-decoration:none}
    #x{flex:none;background:#0a4630;color:#fff}p{margin:8px 0 0;font-weight:700}p:empty{display:none}
  </style><section><b>ナゲルゾーPへ渡す試し</b>
    <dl><dt>題名</dt><dd id="t"></dd><dt>公開日時</dt><dd id="d"></dd><dt>URL</dt><dd id="u"></dd><dt>置き場所</dt><dd id="s"></dd></dl>
    <div class="r"><button id="a">A 共有で渡す</button><a id="b">B Chromeで開く</a><button id="x">閉じる</button></div><p id="m" role="status"></p></section>`;
  const $ = id => root.getElementById(id);

  let now = {}, shut = '';
  function update() {
    // 記事と予約のページだけに出す。閉じたページでは、移るまで出さない
    const here = location.pathname;
    const d = shut === here ? null : read();
    if (!d || !(d.url || d.at)) { host.remove(); return; }
    if (!host.isConnected) { $('m').textContent = ''; document.body.append(host); }
    if (JSON.stringify(d) === JSON.stringify(now)) return;
    now = d;
    $('t').textContent = d.title || '読めなかった';
    $('d').textContent = d.at || '見当たらない（公開済みの記事なら、これでよい）';
    $('u').textContent = d.url || `読めなかった（${here}）`;
    $('s').textContent = d.spot ? '「共有用リンクをコピー」の隣に置ける' : 'ボタンの隣には置けない（公開済みの記事なら、これでよい）';
    const q = new URLSearchParams({ title: d.title, text: message(d), url: d.url });
    $('b').href = `intent://${APP}?${q}#Intent;scheme=https;package=com.android.chrome;end`;
  }

  $('a').addEventListener('click', async () => {
    const say = v => { $('m').textContent = v; };
    if (!navigator.share) return say('A：このブラウザでは共有の画面を呼べない');
    try {
      await navigator.share({ title: now.title, text: message(now), url: now.url || undefined });
      say('A：共有の画面へ渡せた');
    } catch (e) {
      say(e.name === 'AbortError' ? 'A：共有の画面は出たが、選ばずに閉じた' : `A：失敗（${e.name}）${e.message}`);
    }
  });
  $('b').addEventListener('click', () => { $('m').textContent = 'B：Chromeを呼んだ。何も起きなければ失敗'; });
  $('x').addEventListener('click', () => { shut = location.pathname; host.remove(); });

  // noteは読み直さずにページが移るので、ときどき見直す
  update();
  setInterval(update, 1500);
})();
