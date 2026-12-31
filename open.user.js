// ==UserScript==
// @name         ナゲルゾーPからまとめて開く
// @namespace    https://ykiwm.github.io/nageruzo-mini/
// @version      1.0
// @description  ナゲルゾーP 小型版で選んだ投稿先を、中継ページからまとめてタブで開く
// @match        https://ykiwm.github.io/nageruzo-mini/open.html*
// @grant        GM_openInTab
// @noframes
// @run-at       document-end
// @updateURL    https://ykiwm.github.io/nageruzo-mini/open.user.js
// @downloadURL  https://ykiwm.github.io/nageruzo-mini/open.user.js
// ==/UserScript==

// ふつうのページは、2枚目からのタブを Firefox に止められる。Tampermonkey の命令なら止められないので、開く所だけを受け持つ。
// 中継ページ（open.js）が「開いてほしい」と合図した https のURLだけを開き、開けた物の番号を返す。
(() => {
  'use strict';
  window.addEventListener('nageruzo-open', ev => {
    const opened = [];
    let list;
    try { list = JSON.parse(ev.detail).slice(0, 30); } catch { return; }
    for (const { i, u } of list) {
      if (!/^https:\/\//.test(u)) continue;
      // 中継ページを前に出したままにして、文章をコピーできるようにする
      try { GM_openInTab(u, { active: false, insert: false, setParent: false }); opened.push(i); } catch { /* 開けなかった物は、番号を返さない */ }
    }
    window.dispatchEvent(new CustomEvent('nageruzo-opened', { detail: JSON.stringify(opened) }));
  });
  document.documentElement.dataset.opener = '1';
  window.dispatchEvent(new CustomEvent('nageruzo-opener'));
})();
