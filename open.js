// 中継ページ。ナゲルゾーPで選んだ投稿先を受け取り、まとめて開く。文章のコピーもここでできる。
// タブを開くのは Tampermonkey のスクリプト（open.user.js）。無ければ、1つずつ押して開く。
import { readOpen, openUrl, fills, takesText } from './lib.js';

const $ = s => document.querySelector(s), KEY = 'nageruzo-open-1';
const el = (tag, props, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const data = readOpen(location.hash);

// 開いた物の控え：[[荷物の印, [開いた順番]]]。ページが読み直されても、同じ物を二度開かないため
const load = () => { try { const a = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(a) ? a : []; } catch { return []; } };
const before = data && load().find(x => x[0] === data.id);
const done = new Set(before?.[1]);
function keep() {
  try { localStorage.setItem(KEY, JSON.stringify([...load().filter(x => x[0] !== data.id), [data.id, [...done]]].slice(-20))); return true; }
  catch { return false; }
}

const links = [];
const left = () => data.s.map((_, i) => i).filter(i => !done.has(i));
function draw() {
  links.forEach((a, i) => { a.textContent = done.has(i) ? 'もう一度開く' : '開く'; a.closest('li').classList.toggle('ok', done.has(i)); });
  const n = left().length;
  $('#state').textContent = !n ? `${data.s.length}件を開いた。タブの一覧から移って投稿する` : done.size ? `残り${n}件` : `${n}件の投稿先が届いた`;
  data.s.forEach((s, i) => {
    const l = s.l === 'en' ? '英語' : '日本語';
    links[i].closest('li').querySelector('.w').textContent = fills(s.u) ? '文章は入っている' : version() > 1 && takesText(s.u) ? `左下の「文章を入れる」で、${l}の文章が入る` : `${l}の文章を貼り付ける`;
  });
  $('#more').hidden = !n || !ready();
  $('#rest').textContent = `${n}件をまとめて開く`;
}

// スクリプトとのやりとり。スクリプトは <html data-opener> の印で、いることを知らせる
const version = () => +document.documentElement.dataset.opener || 0;   // 1 は、文章を届けられない前の版
const ready = () => version() > 0;
// 開く直前に、{text} の無いサイトの文章を届けておく。読み直しただけでは届けない（新しいカードの文章を、古い物で上書きしないため）
const send = () => dispatchEvent(new CustomEvent('nageruzo-texts', { detail: JSON.stringify(data.s.filter(s => !fills(s.u)).map(s => ({ u: s.u, l: s.l, t: data.t[s.l] }))) }));
function openRest() {
  const a = left();
  if (a.length) send();
  if (a.length) dispatchEvent(new CustomEvent('nageruzo-open', { detail: JSON.stringify(a.map(i => ({ i, u: links[i].href }))) }));
}
addEventListener('nageruzo-opened', e => {
  for (const i of JSON.parse(e.detail)) done.add(i);
  keep(); draw();
  if (left().length) $('#state').textContent = `${left().length}件を開けなかった。下の「開く」を押してほしい`;
});

async function copy(text, area, b) {
  let ok = true;
  try { await navigator.clipboard.writeText(text); }
  catch { area.focus(); area.select(); ok = document.execCommand('copy'); }
  const name = b.dataset.name;
  b.textContent = ok ? 'コピーした' : '長押しで選んでほしい';
  clearTimeout(b.timer); b.timer = setTimeout(() => { b.textContent = name; }, 2500);
}
function textBox(name, text, use, rows = 4) {
  const id = 'x' + $('#texts').children.length;
  const area = el('textarea', { id, readOnly: true, value: text, rows });
  const b = el('button', { type: 'button', className: use ? 'go' : '', textContent: 'コピー' });
  b.dataset.name = 'コピー'; b.setAttribute('aria-label', `${name}をコピー`);
  b.onclick = () => copy(text, area, b);
  $('#texts').append(el('div', { className: 'f' }, el('div', { className: 'hd' }, el('label', { htmlFor: id, textContent: name }), b), area,
    ...(use ? [el('p', { className: 'w', textContent: use })] : [])));
}

function start() {
  if (!data) { $('#state').textContent = '投稿先が届いていない。ナゲルゾーPで投稿先にチェックを付けて、開き直してほしい'; return; }
  if (data.n) $('#name').textContent = data.n;
  for (const [i, s] of data.s.entries()) {
    const a = el('a', { className: 'btn go', target: '_blank', rel: 'noopener', href: openUrl(s.u, data.t[s.l], false) });
    a.setAttribute('aria-label', `${s.n}を開く`);
    a.onclick = () => { send(); done.add(i); keep(); draw(); };
    links.push(a);
    $('#sites').append(el('li', {}, el('div', { className: 'l1' }, el('strong', { textContent: s.n }), a),
      el('p', { className: 'w' })));
  }
  for (const [l, name] of [['ja', '日本語'], ['en', '英語']]) if (data.t[l]) {
    const to = data.s.filter(s => s.l === l && !fills(s.u)).map(s => s.n);
    textBox(name, data.t[l], to.length ? `${to.join('・')}に貼り付ける` : '');
  }
  if (data.p) {
    $('#pics').hidden = false;
    $('#pics').textContent = `画像を${data.p > 1 ? `${data.p}個まとめて` : ''}コピーしてある。ここで「コピー」を押すと押し出されるので、先に各サイトの「画像を貼る」を済ませる。`;
  }
  if (data.n) textBox('名前（題名の欄に）', data.n, '', 1);
  $('#rest').onclick = openRest;
  $('#body').hidden = false; draw();

  // スクリプトの用意ができたら、初めの一度だけ自動で開く。控えを残せないときは、読み直しで二重に開かないよう、押してもらう
  const go = () => { $('#noscript').hidden = true; $('#older').hidden = version() > 1; draw(); if (!before && !done.size && keep()) openRest(); };
  if (ready()) return go();
  addEventListener('nageruzo-opener', go, { once: true });
  setTimeout(() => { if (!ready() && left().length) { $('#noscript').hidden = false; $('#state').textContent = '下の「開く」を1つずつ押してほしい'; } }, 2500);
}
start();
addEventListener('hashchange', () => location.reload());
