// ==UserScript==
// @name         ナゲルゾーPから動くまま貼る（Bluesky・Misskey）
// @namespace    https://ykiwm.github.io/nageruzo-mini/
// @version      1.0
// @description  ナゲルゾーP 小型版の「動くままコピー」でコピーしたGIFや動画を、貼り付けたときに元のファイルへ戻す
// @match        https://bsky.app/*
// @match        https://misskey.io/*
// @match        https://*/share?*
// @grant        none
// @noframes
// @run-at       document-start
// @updateURL    https://ykiwm.github.io/nageruzo-mini/paste.user.js
// @downloadURL  https://ykiwm.github.io/nageruzo-mini/paste.user.js
// ==/UserScript==

// 貼り付けられた画像を読むだけで、通信は何もしない。「/share?」はMisskeyのどのサーバーでも効かせるためで、Misskeyでなければ手を出さない。
(() => {
  'use strict';
  const here = () => location.hostname === 'bsky.app' || document.querySelector('meta[name="application-name"]')?.content === 'Misskey';

  let bar, timer;
  function say(msg, keep) {
    if (!bar) {
      bar = document.createElement('div');
      bar.setAttribute('role', 'status');
      bar.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:2147483647;max-width:calc(100vw - 32px);padding:12px 18px;border-radius:10px;border:1px solid #5c9a80;background:#10211a;color:#fff;font:16px/1.5 sans-serif;pointer-events:none';
    }
    bar.textContent = msg;
    document.documentElement.append(bar);
    clearTimeout(timer);
    if (!keep) timer = setTimeout(() => bar.remove(), 5000);
  }

  /**
   * 色の粒に置き換えたPNGから、元のファイルを取り出す。ナゲルゾーPの画像でなければ null、壊れていれば例外。
   * 粒の並べ方は lib.js の packPixels と対になっている。
   * canvas で読むと、Firefox の追跡よけが色をわずかに変えることがあるので、PNGを自分でほどく。
   */
  async function unpack(png) {
    const b = new Uint8Array(await png.arrayBuffer()), v = new DataView(b.buffer);
    if (b.length < 45 || v.getUint32(0) !== 0x89504e47) return null;
    const w = v.getUint32(16), h = v.getUint32(20), depth = b[24], color = b[25], lace = b[28];
    if (depth !== 8 || (color !== 2 && color !== 6) || lace) return null;
    const parts = [];
    for (let p = 8; p + 12 <= b.length;) {
      const n = v.getUint32(p);
      if (v.getUint32(p + 4) === 0x49444154) parts.push(b.subarray(p + 8, p + 8 + n));   // IDAT
      p += n + 12;
    }
    const size = color === 2 ? 3 : 4, line = w * size;
    let up = new Uint8Array(line), row = new Uint8Array(line), filter = -1, x = 0, y = 0, o = 0, out = new Uint8Array(w * 3);
    const reader = new Blob(parts).stream().pipeThrough(new DecompressionStream('deflate')).getReader();
    while (y < h) {
      const { done, value } = await reader.read();
      if (done) break;
      for (let i = 0; i < value.length && y < h; i++) {
        if (filter < 0) { filter = value[i]; continue; }
        const a = x < size ? 0 : row[x - size], u = up[x], c = x < size ? 0 : up[x - size];
        let add = 0;
        if (filter === 1) add = a;
        else if (filter === 2) add = u;
        else if (filter === 3) add = (a + u) >> 1;
        else if (filter === 4) {
          const pa = Math.abs(u - c), pb = Math.abs(a - c), pc = Math.abs(a + u - 2 * c);
          add = pa <= pb && pa <= pc ? a : pb <= pc ? u : c;
        }
        row[x] = value[i] + add;
        if (++x < line) continue;
        for (let k = 0; k < line; k += size) { out[o++] = row[k]; out[o++] = row[k + 1]; out[o++] = row[k + 2]; }
        // 1行目に目印が無ければ、ふつうの画像。残りは読まない
        if (!y) {
          if (w < 8 || String.fromCharCode(...out.subarray(0, 4)) !== 'NGZ1') { reader.cancel().catch(() => {}); return null; }
          const all = new Uint8Array(w * h * 3); all.set(out); out = all;
        }
        [up, row] = [row, up]; filter = -1; x = 0; y++;
      }
    }
    const head = new DataView(out.buffer).getUint32(4);
    const meta = JSON.parse(new TextDecoder().decode(out.subarray(8, 8 + head)));
    const data = out.slice(8 + head, 8 + head + meta.size);
    const sum = [...new Uint8Array(await crypto.subtle.digest('SHA-256', data))].map(n => n.toString(16).padStart(2, '0')).join('');
    if (data.length !== meta.size || sum !== meta.sum) throw new Error('中身が合わない');
    return new File([data], meta.name, { type: meta.type });
  }

  // 「このファイルが貼られた」という合図を作り直して、ページに渡す
  function hand(target, files, strings) {
    const el = target?.isConnected ? target : document.activeElement || document.body;
    const fill = d => { strings.forEach(([t, s]) => d.setData(t, s)); files.forEach(f => d.items.add(f)); };
    const box = new DataTransfer(); fill(box);
    const ev = new ClipboardEvent('paste', { clipboardData: box, bubbles: true, cancelable: true, composed: true });
    // Firefox は上の渡し方だとファイルを落とすので、できた合図に後から入れる
    if (ev.clipboardData && !ev.clipboardData.files.length) try { fill(ev.clipboardData); } catch { /* 次の行で補う */ }
    if (!ev.clipboardData?.files.length) Object.defineProperty(ev, 'clipboardData', { value: box });
    el.dispatchEvent(ev);
    // 本物の合図は、渡し終わると中身が消える。Blueskyの編集部品は後からもう一度読むので、消しておかないと2回貼られる
    for (const d of [box, ev.clipboardData]) try { d.items.clear(); } catch { /* 空にできなくても、1回目は届いている */ }
  }

  addEventListener('paste', async ev => {
    const d = ev.clipboardData, files = [...(d?.files || [])];
    // 自分で作り直した合図（isTrusted でない物）には、もう触らない
    if (!ev.isTrusted || files.length !== 1 || files[0].type !== 'image/png' || !here()) return;
    const strings = [...d.types].filter(t => t !== 'Files' && t.startsWith('text/')).map(t => [t, d.getData(t)]);
    const target = ev.composedPath()[0];
    ev.preventDefault(); ev.stopImmediatePropagation();
    say('貼り付けた画像を調べている…', true);
    let file;
    try { file = await unpack(files[0]); }
    catch { return say('コピーした中身が途中で変わっていて、元に戻せなかった。ナゲルゾーPでもう一度コピーしてほしい'); }
    if (!file) { bar.remove(); return hand(target, files, strings); }   // ふつうの画像は、そのまま渡す
    hand(target, [file], []);
    say(`${file.name} を動くまま貼り付けた`);
  }, true);
})();
