// ==UserScript==
// @name         ナゲルゾーPへ送る（note）
// @namespace    https://ykiwm.github.io/nageruzo-mini/
// @version      1.0
// @description  noteの予約記事の画面にボタンを足し、題名・URL・公開日時をナゲルゾーP 小型版へ渡す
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
  const KEY = 'nageruzo-webapk';   // 小型版の「アプリの名前」。入っていれば共有の画面を通らずに開く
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
  function read() {
    // 記事の題名にも日付が入ることがあるので、「公開日時」「公開予定」に続く物だけを見る
    const m = document.body.innerText.match(/公開(?:日時|予定)[\s：:]*(\d{4})年(\d{1,2})月(\d{1,2})日\s*(\d{1,2}):(\d{2})/);
    const p = v => v.padStart(2, '0');
    const path = location.pathname.match(ARTICLE)?.[0];
    return {
      title: (document.querySelector('h1')?.innerText || '').replace(/\s+/g, ' ').trim(),
      at: m ? `${m[1]}-${p(m[2])}-${p(m[3])} ${p(m[4])}:${m[5]}` : '',
      // ?以降には下書きを見せるための合言葉が付くことがあるので、必ず落とす
      url: path ? location.origin + path : ''
    };
  }
  const message = d => [d.title, d.at && `公開日時 ${d.at}`].filter(Boolean).join('\n');
  const getApp = () => { try { return localStorage.getItem(KEY) || ''; } catch { return ''; } };
  const setApp = v => { try { v ? localStorage.setItem(KEY, v) : localStorage.removeItem(KEY); return true; } catch { return false; } };

  const host = document.createElement('span');
  host.id = 'nageruzo-send';
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `<style>
    :host{all:initial;display:inline-block;vertical-align:middle;margin:4px 12px}
    .r{display:inline-flex;gap:6px}
    button{min-height:44px;box-sizing:border-box;padding:8px 16px;border:0;border-radius:8px;background:#0f5c40;color:#fff;font:700 15px/1.3 sans-serif;cursor:pointer}
    #set{padding:8px 12px;background:#0a4630}
    #box{position:fixed;left:12px;bottom:12px;z-index:2147483647;width:min(480px,calc(100vw - 24px));box-sizing:border-box;padding:16px;border-radius:12px;background:#0f5c40;color:#fff;font:15px/1.6 sans-serif;box-shadow:0 4px 20px #0008}
    #box p{margin:0 0 8px}#box b{font-size:16px}#form p{font-size:14px}
    input{width:100%;min-height:44px;box-sizing:border-box;margin:0 0 10px;padding:8px 10px;border:0;border-radius:8px;background:#fff;color:#10211a;font:15px sans-serif}
    #box button{background:#b4ec7a;color:#0b2a1c}#box #close,#box #clear{background:#0a4630;color:#fff}
    [hidden]{display:none!important}
  </style><span class="r"><button id="send">ナゲルゾーPへ</button><button id="set" aria-label="ナゲルゾーPへの送り方の設定">設定</button></span>
  <div id="box" hidden><p id="msg" role="status"></p>
    <div id="form"><p><b>共有の画面を通らずに開く</b></p>
      <p>1. Chromeのアドレス欄に chrome://webapks と入れて開く。<br>2. 「ナゲルゾーP」の所の Package name（org.chromium.webapk. で始まる文字）をコピーする。<br>3. 下に貼って保存する。空にすると、共有の画面に戻る。</p>
      <input id="pkg" autocapitalize="off" autocomplete="off" spellcheck="false" placeholder="org.chromium.webapk.…"></div>
    <div class="r"><button id="save">保存</button><button id="clear">共有に戻す</button><button id="close">閉じる</button></div></div>`;
  const $ = id => root.getElementById(id);
  function show(msg, form) {
    $('msg').textContent = msg; $('msg').hidden = !msg;
    $('form').hidden = $('save').hidden = !form;
    $('clear').hidden = !getApp();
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
    const spot = findSpot();
    if (!spot) { if (host.isConnected) { $('box').hidden = true; host.remove(); } return; }
    if (host.previousElementSibling !== spot) spot.after(host);
  }
  place();
  setInterval(place, 1500);
})();
