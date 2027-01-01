// ==UserScript==
// @name         ナゲルゾーPから動くまま貼る
// @namespace    https://ykiwm.github.io/nageruzo-mini/
// @version      1.5
// @description  ナゲルゾーP 小型版の「動くままコピー」「まとめてコピー」でコピーした画像や動画を、貼り付けたときに元のファイルへ戻す。コピーした画像を貼るボタンと、選んで開いたサイトに文章を入れるボタンも出す
// @match        https://bsky.app/*
// @match        https://misskey.io/*
// @match        https://*/share?*
// @match        https://discord.com/*
// @match        https://cara.app/*
// @match        https://*.cara.app/*
// @match        https://xfolio.jp/*
// @match        https://*.xfolio.jp/*
// @match        https://note.com/*
// @match        https://editor.note.com/*
// @match        https://studio.youtube.com/*
// @grant        none
// @noframes
// @run-at       document-start
// @updateURL    https://ykiwm.github.io/nageruzo-mini/paste.user.js
// @downloadURL  https://ykiwm.github.io/nageruzo-mini/paste.user.js
// ==/UserScript==

// 貼り付けられた画像を読むだけで、通信は何もしない。「/share?」はMisskeyのどのサーバーでも効かせるためで、Misskeyでなければ手を出さない。
//   Bluesky・Misskey … 貼り付けでそのまま入る
//   ほかのサイト     … 貼り付けで入らなければファイルを持っておき、サイトの「画像を選ぶ」ボタンが押されたときに、選ぶ画面の代わりに渡す
//   どのサイトでも   … 長押しで「貼り付け」が出ないときのために、「画像を貼る」ボタンも出す。ふつうにコピーした画像でもよい
//   文章             … まとめて開いたサイトでは、open.user.js から届いた文章を入れる「文章を入れる」ボタンも出す（YouTubeではこれだけ）
// ほかのサイトを足すときは、Tampermonkey の「ユーザーによるマッチ」にそのURLを書けばよい。ボタンも出る。
(() => {
  'use strict';
  // 貼り付けで受け取ると分かっているサイト
  const direct = () => location.hostname === 'bsky.app' || document.querySelector('meta[name="application-name"]')?.content === 'Misskey';
  const KNOWN = /(^|\.)(discord\.com|cara\.app|xfolio\.jp|note\.com)$/;
  // 「/share?」で開いた知らないサイトには、中で画面が移っても手を出さない
  const viaShare = location.pathname.startsWith('/share');
  const here = () => location.hostname !== 'studio.youtube.com' && (direct() || KNOWN.test(location.hostname) || !viaShare);

  const CARA = /(^|\.)cara\.app$/.test(location.hostname);

  let bar, timer, low = false;   // low 帯を下に出す（ほかのサイトで「よける」を押したとき）
  /** サイトに気づかれずに押せるボタンを作る。窓の外を押すと閉じる投稿画面でも、閉じさせない */
  function button(name, act) {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = name;
    b.style.cssText = 'pointer-events:auto;min-height:44px;padding:6px 14px;border:0;border-radius:8px;background:#b4ec7a;color:#0b2a1c;font:700 15px/1.3 sans-serif;cursor:pointer';
    for (const t of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend', 'focusin', 'click']) b.addEventListener(t, e => e.stopPropagation());
    b.addEventListener('mousedown', e => e.preventDefault());   // 文章の欄からカーソルを奪わない
    b.addEventListener('click', act);
    return b;
  }
  /** 知らせを出す。buttons は [名前, 押したときの動き] の並びで、付けるときは keep も付ける。帯の裏にあるサイトのボタンを押せるよう、文字の所は指を素通りさせる */
  function say(msg, keep, buttons = []) {
    if (!bar) {
      bar = document.createElement('div');
      bar.setAttribute('role', 'status');
      bar.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:2147483647;pointer-events:none;max-width:calc(100vw - 32px);padding:12px 18px;border-radius:10px;border:1px solid #5c9a80;background:#10211a;color:#fff;font:16px/1.5 sans-serif;display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;width:max-content';
    }
    // 投稿のボタンや文章の欄を隠さないよう、ほかのサイトでは上に出す
    const place = () => { const down = low || direct(); bar.style.top = down ? '' : '12px'; bar.style.bottom = down ? '24px' : ''; };
    place();
    bar.textContent = msg;
    if (buttons.length) buttons = [...buttons, ['よける', () => { low = !low; place(); }]];
    for (const [name, act] of buttons) bar.append(button(name, act));
    document.documentElement.append(bar);
    clearTimeout(timer);
    if (!keep) timer = setTimeout(() => bar.remove(), 5000);
  }

  /**
   * 色の粒に置き換えたPNGから、元のファイルの並び [File] を取り出す。ナゲルゾーPの画像でなければ null、壊れていれば例外。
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
    const list = meta.files || [meta], total = list.reduce((n, f) => n + f.size, 0);   // files は「まとめてコピー」の物
    const data = out.slice(8 + head, 8 + head + total);
    const sum = [...new Uint8Array(await crypto.subtle.digest('SHA-256', data))].map(n => n.toString(16).padStart(2, '0')).join('');
    if (data.length !== total || sum !== meta.sum) throw new Error('中身が合わない');
    let at = 0;
    return list.map(f => new File([data.subarray(at, at += f.size)], f.name, { type: f.type }));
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
    const took = !el.dispatchEvent(ev);   // サイトが「こちらで受け取った」と答えたか
    // 本物の合図は、渡し終わると中身が消える。Blueskyの編集部品は後からもう一度読むので、消しておかないと2回貼られる
    for (const d of [box, ev.clipboardData]) try { d.items.clear(); } catch { /* 空にできなくても、1回目は届いている */ }
    return took;
  }

  const label = files => (files.length > 1 ? `${files.length}個（${files[0].name} ほか）` : files[0].name);
  // 貼り付けで受け取らないサイトのために持っているファイルの並び
  let held = null;
  const QUIT = ['やめる', () => { held = null; bar.remove(); }];
  function hold(files) {
    held = files;
    say(`${label(files)} を持っている。${CARA ? '投稿画面の画像のアイコン' : 'サイトの「画像を選ぶ」ボタン'}を押すと、選ぶ画面の代わりに入る。もう付いていれば「やめる」`, true, [QUIT]);
  }
  /** 選び口（input）が、その種類のファイルを受け取ると言っているか */
  function accepts(input, file) {
    const list = input.accept.toLowerCase().split(',').map(s => s.trim()).filter(Boolean), name = file.name.toLowerCase();
    return !list.length || list.some(a => a === '*/*' || a === file.type || (a.startsWith('.') ? name.endsWith(a) : a.endsWith('/*') && file.type.startsWith(a.slice(0, -1))));
  }
  /** 選ぶ画面が開く代わりに、持っているファイルを入れる。入れたら true */
  function feed(input) {
    if (!held || input.disabled) return false;
    const fit = held.filter(f => accepts(input, f));
    if (!fit.length) {
      const kind = held[0].type.split('/')[1].toUpperCase();
      say(`このボタンは ${kind} を受け取らないようだ。別のボタンがあれば、そちらを押してほしい`, true, [QUIT]);
      return false;
    }
    // 一度に1つしか受け取らない選び口には、押すたびに1つずつ渡す
    const files = input.multiple ? fit : fit.slice(0, 1), rest = held.filter(f => !files.includes(f));
    held = rest.length ? rest : null;
    // ボタンを押した後で受け取りの用意をするサイトもあるので、一呼吸おいて渡す
    setTimeout(() => {
      const box = new DataTransfer(); files.forEach(f => box.items.add(f));
      input.files = box.files;
      input.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
      if (rest.length) say(`${label(files)} を渡した。残りの${rest.length}個は、もう一度「画像を選ぶ」ボタンを押すと入る`, true, [QUIT]);
      else say(`${label(files)} を渡した`);
    }, 50);
    return true;
  }
  addEventListener('click', ev => {
    const el = ev.composedPath()[0];
    if (el instanceof HTMLInputElement && el.type === 'file' && feed(el)) ev.preventDefault();
  }, true);
  // 画面に置かれていない選び口は、押されても上の見張りに届かない。showPicker は押した合図そのものが出ない
  const { click, showPicker } = HTMLInputElement.prototype;
  HTMLInputElement.prototype.click = function () {
    if (this.type === 'file' && !this.isConnected && feed(this)) return;
    return click.call(this);
  };
  if (showPicker) HTMLInputElement.prototype.showPicker = function () {
    if (this.type === 'file' && feed(this)) return;
    return showPicker.call(this);
  };

  const BROKEN = 'コピーした中身が途中で変わっていて、元に戻せなかった。ナゲルゾーPでもう一度コピーしてほしい';

  /** ファイルを貼り付けとして渡す。入らなければ持っておき、「画像を選ぶ」ボタンを待つ */
  function give(target, files, strings = []) {
    // note の編集画面は、一度に1つずつ受け取る物とみなす
    if (files.length > 1 && /(^|\.)note\.com$/.test(location.hostname)) return hand(target, files.slice(0, 1), []) ? step(files, 1) : hold(files);
    if (!hand(target, files, strings)) return hold(files);
    // 受け取ったと答えても、付いたかどうかまでは分からない
    const more = files.length > 1;
    say(`${label(files)} を貼り付けた。${more ? '足りなければ「1つずつ貼る」、' : ''}付いていなければ「ボタンから入れる」`, true,
      [...(more ? [['1つずつ貼る', () => step(files, 0)]] : []), ['ボタンから入れる', () => hold(files)], ['閉じる', () => bar.remove()]]);
  }
  /** i 番目から、押すたびに1つずつ貼り付ける */
  function step(files, i) {
    if (i >= files.length) return say(`${files.length}個の終わりまで来た`);
    say(`${i ? `${i}個目まで済んだ。付いたのを見てから、` : ''}${i + 1}/${files.length}個目の ${files[i].name} を貼る`, true, [
      ['貼る', () => (hand(spot(), [files[i]], []) ? step(files, i + 1) : hold(files.slice(i)))],
      ['飛ばす', () => step(files, i + 1)],
      ['残りをボタンから入れる', () => hold(files.slice(i))],
      ['やめる', () => bar.remove()]]);
  }

  // 文章の欄。ボタンを押したり Firefox の確認が出たりするとカーソルが外れることがあるので、最後に触った欄を覚えておく
  const FIELD = 'textarea, [contenteditable=""], [contenteditable="true"], [contenteditable="plaintext-only"]';
  const seen = el => el.isConnected && el.getClientRects().length > 0 && !el.disabled && !el.readOnly;
  let last = null;
  addEventListener('focusin', ev => {
    const el = ev.composedPath()[0];
    if (el instanceof Element) last = el.closest(FIELD) || last;
  }, true);
  const near = () => (last && seen(last) ? last : [...document.querySelectorAll(FIELD)].find(seen));

  // 長押しの「貼り付け」の代わり。クリップボードを直接読むので、Firefox が小さな「貼り付け」の確認を出す
  async function pull() {
    if (!navigator.clipboard?.read) return say('このFirefoxでは、ボタンから貼れない。画像のアイコンから選んでほしい');
    let png, files;
    try {
      const item = (await navigator.clipboard.read()).find(i => i.types.includes('image/png'));
      if (!item) return say('コピーした画像が見つからない。読めるのは最後にコピーした物だけなので、画像をコピーし直してから、もう一度押してほしい');
      png = await item.getType('image/png');
    } catch (e) {
      return say(e.name === 'NotAllowedError' ? '貼り付けが許されなかった。もう一度押して、出てきた「貼り付け」を選んでほしい' : `クリップボードを読めなかった（${e.name}）`);
    }
    say('貼り付けた画像を調べている…', true);
    try { files = await unpack(png) || [new File([png], 'image.png', { type: 'image/png' })]; }
    catch { return say(BROKEN); }
    held = null;
    // Cara は貼り付けを受け取らない。文章の欄が無い画面でも、画像のボタンを待つ
    const to = !CARA && spot();
    if (to) give(to, files); else hold(files);
  }

  // まとめて開いたサイトに、届いた文章を入れる。{ t 文章, l 言語 }。open.user.js が無いか、このサイト宛ての物が無ければ null のまま
  let words = null;
  addEventListener('nageruzo-text', ev => { try { words = JSON.parse(ev.detail); } catch { /* 読めない物は捨てる */ } });
  dispatchEvent(new CustomEvent('nageruzo-want'));
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const read = el => ('value' in el ? el.value : el.innerText);
  const squeeze = s => s.replace(/[\s\u200b\ufeff]+/g, '');
  // 題名や検索の欄は、本文と間違えない
  const aside = el => /タイトル|題名|検索|title|search/i.test(['aria-label', 'placeholder', 'data-placeholder', 'name', 'id'].map(k => el.getAttribute(k) || '').join(' '));
  const size = el => { const r = el.getBoundingClientRect(); return r.width * r.height; };
  /** 本文の欄。最後に触った欄が本文ならそれ、でなければ一番大きい物 */
  const body = () => (last && seen(last) && !aside(last) ? last
    : [...document.querySelectorAll(FIELD)].filter(el => seen(el) && !aside(el)).sort((a, b) => size(b) - size(a))[0]);
  /** 画像を貼る先。題名の欄に触った後でも、本文の欄を選ぶ */
  const spot = () => body() || near();
  /** カーソルが欄の外にあれば、欄の最後に置く */
  function caret(el) {
    if ('value' in el) { if (document.activeElement !== el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } return; }
    const sel = getSelection(), inside = document.activeElement === el && sel.rangeCount && el.contains(sel.anchorNode);
    if (inside) return;
    el.focus();
    sel.selectAllChildren(el); sel.collapseToEnd();
  }
  async function write(again) {
    const el = body(), text = words.t;
    if (!el) return say('文章の欄が見つからない。投稿の画面を開き、文章の欄を一度押してから、もう一度押してほしい');
    const old = read(el);
    if (!again && squeeze(old).includes(squeeze(text).slice(0, 40))) {
      return say('同じ文章が、もう入っているようだ', true, [['それでも入れる', () => write(true)], ['閉じる', () => bar.remove()]]);
    }
    caret(el);
    await wait(150);   // 編集部品が、カーソルの場所を知るのを待つ
    const now = () => (el.isConnected ? el : body() || el);
    if ('value' in el) {
      document.execCommand('insertText', false, text);
      if (el.value === old) {
        el.setRangeText(text, el.selectionStart, el.selectionEnd, 'end');
        el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: text }));
      }
    } else {
      // 編集部品は、自分で受け取らない書き込みをされると壊れることがある。先に貼り付けとして渡し、受け取らないときだけ直に書く
      const took = hand(el, [], [['text/plain', text]]);
      await wait(150);
      if (!took && read(now()) === old) document.execCommand('insertText', false, text);
    }
    await wait(200);
    const got = read(now());
    if (got === old) return say('このサイトは、ボタンからの文章を受け取らなかった。中継ページで「コピー」して、貼り付けてほしい');
    dispatchEvent(new CustomEvent('nageruzo-used'));
    if ('value' in el && !squeeze(got).includes(squeeze(text))) return say('途中までしか入っていない。このサイトの字数の上限を確かめてほしい');
    const head = [...text.trim().split('\n')[0]];
    say(`${words.l === 'en' ? '英語' : '日本語'}の文章「${head.slice(0, 12).join('')}${head.length > 12 ? '…' : ''}」を入れた`);
  }

  {
    const box = document.createElement('div');
    box.style.cssText = 'position:fixed;left:12px;bottom:96px;z-index:2147483646;display:flex;gap:4px;pointer-events:none';
    let gone = false;
    const x = button('×', () => { gone = true; box.remove(); });
    x.setAttribute('aria-label', 'このボタンを、読み直すまで隠す');
    let busy = false;   // 続けて押されても、二重に入れない
    const put = button('文章を入れる', async () => { if (busy) return; busy = true; try { await write(); } finally { busy = false; } });
    const pic = button('画像を貼る', pull);
    box.append(put, pic, x);
    // 読むだけの画面が多いサイトでは、文章の欄があるときだけ出す
    const wanted = () => here() && (!(direct() || /(^|\.)note\.com$/.test(location.hostname)) || !!near());
    // サイトが画面を描き終えてから置く。描き直しで消されたら、また置く
    setInterval(() => {
      if (gone || document.readyState !== 'complete') return;
      const image = wanted(), want = image || !!words;
      pic.style.display = image ? '' : 'none'; put.style.display = words ? '' : 'none';
      if (want !== box.isConnected) want ? document.documentElement.append(box) : box.remove();
    }, 1000);
  }

  addEventListener('paste', async ev => {
    const d = ev.clipboardData, raw = [...(d?.files || [])];
    // 自分で作り直した合図（isTrusted でない物）には、もう触らない
    if (!ev.isTrusted || raw.length !== 1 || raw[0].type !== 'image/png' || !here()) return;
    const strings = [...d.types].filter(t => t !== 'Files' && t.startsWith('text/')).map(t => [t, d.getData(t)]);
    const target = ev.composedPath()[0];
    ev.preventDefault(); ev.stopImmediatePropagation();
    say('貼り付けた画像を調べている…', true);
    let files;
    try { files = await unpack(raw[0]); }
    catch { return say(BROKEN); }
    held = null;
    if (direct()) {
      if (!files) { bar.remove(); return hand(target, raw, strings); }   // ふつうの画像は、そのまま渡す
      hand(target, files, []);
      return say(`${label(files)} を貼り付けた`);
    }
    give(target, files || raw, files ? [] : strings);
  }, true);
})();
