// ==UserScript==
// @name         ナゲルゾーPからまとめて開く
// @namespace    https://ykiwm.github.io/nageruzo-mini/
// @version      2.0
// @description  ナゲルゾーP 小型版で選んだ投稿先を、中継ページからまとめてタブで開き、貼り付ける文章を各サイトへ届ける
// @match        https://ykiwm.github.io/nageruzo-mini/open.html*
// @match        https://discord.com/*
// @match        https://cara.app/*
// @match        https://*.cara.app/*
// @match        https://xfolio.jp/*
// @match        https://*.xfolio.jp/*
// @match        https://note.com/*
// @match        https://editor.note.com/*
// @match        https://studio.youtube.com/*
// @grant        GM_openInTab
// @grant        GM_setValue
// @grant        GM_getValue
// @noframes
// @run-at       document-end
// @updateURL    https://ykiwm.github.io/nageruzo-mini/open.user.js
// @downloadURL  https://ykiwm.github.io/nageruzo-mini/open.user.js
// ==/UserScript==

// ここは運ぶ係。Tampermonkey の命令（タブを開く・サイトをまたいで覚える）が要る所だけを受け持ち、通信は何もしない。
// 「文章を入れる」ボタンを出して文章の欄へ入れるのは paste.user.js。二つの間は、ページの中の合図でやりとりする。
// ほかのサイトを足すときは、Tampermonkey の「ユーザーによるマッチ」に、このスクリプトと paste.user.js の両方でURLを書く。
(() => {
  'use strict';
  const tell = (name, v) => window.dispatchEvent(new CustomEvent(name, { detail: JSON.stringify(v) }));
  const hear = (name, fn) => window.addEventListener(name, ev => { let v; try { v = JSON.parse(ev.detail); } catch { return; } fn(v); });

  // 中継ページ（open.js）の側
  if (location.hostname === 'ykiwm.github.io') {
    hear('nageruzo-open', list => {
      const opened = [];
      for (const { i, u } of list.slice(0, 30)) {
        if (!/^https:\/\//.test(u)) continue;
        // ふつうのページは2枚目からのタブを Firefox に止められるが、Tampermonkey の命令なら止められない。
        // 中継ページは前に出したままにして、文章をコピーできるようにする
        try { GM_openInTab(u, { active: false, insert: false, setParent: false }); opened.push(i); } catch { /* 開けなかった物は、番号を返さない */ }
      }
      tell('nageruzo-opened', opened);
    });
    // 届ける文章：[{ u 投稿画面のURL, l 言語, t 文章 }]。最後に開いた分だけを覚える
    hear('nageruzo-texts', s => GM_setValue('texts', { at: Date.now(), s }));
    document.documentElement.dataset.opener = '2';
    window.dispatchEvent(new CustomEvent('nageruzo-opener'));
    return;
  }

  // 投稿先のサイトの側。このサイト宛ての文章を1つ選ぶ。半日たった物と、もう入れた物は出さない
  const box = GM_getValue('texts', null);
  if (!box || !(Date.now() - box.at < 12 * 36e5)) return;
  const path = u => { const { origin, pathname } = new URL(u); return origin + pathname; };
  const mine = s => { const h = new URL(s.u).hostname; return location.hostname === h || location.hostname.endsWith('.' + h); };
  // 同じサイトが二つあるとき（Discordの別のチャンネルなど）は、URLが同じ方を選ぶ
  const same = box.s.find(s => path(s.u) === path(location.href));
  const hit = same || box.s.find(s => mine(s) && !s.used);
  if (!hit || hit.used) return;
  const give = () => tell('nageruzo-text', { t: hit.t, l: hit.l });
  window.addEventListener('nageruzo-want', give);   // 相手が後から用意できたとき
  give();
  window.addEventListener('nageruzo-used', () => {
    const now = GM_getValue('texts', null);
    if (now?.at !== box.at) return;   // その間に、別の文章が届いていた
    now.s[box.s.indexOf(hit)].used = true;
    GM_setValue('texts', now);
  });
})();
