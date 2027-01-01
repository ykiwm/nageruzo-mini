import { DEFAULT_SITES, VER, migrate, upgrade, siteUrl, fills, limitOf, openUrl, packOpen, isAndroid, webUrl, parseShare, noteUser, isMyNote, announceAt, cleanTimes, cleanTags, hasTag, isProgress, putTag, fetchTitle, translate, noteLogUrl, shareProblem, sizeOf, PACK_BYTES } from './lib.js';
import { putMat, delMat, matsOf, sweepMats, thumb, toPng, toCarrier, toBundle } from './mats.js';

const $=s=>document.querySelector(s), KEY='nageruzo-mini-1';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const uid=()=>Math.random().toString(36).slice(2,9);
const p2=n=>String(n).padStart(2,'0');
const local=d=>`${d.getFullYear()}-${p2(d.getMonth()+1)}-${p2(d.getDate())}T${p2(d.getHours())}:${p2(d.getMinutes())}`;
const card=o=>({id:uid(),name:'',ja:'',en:'',url:'',at:'',mat:'',sites:[],...o});

// 保存の形：{ cards:[カード], cur:開いているカードのid, set:設定, sites:[投稿先のサイト], ver:初めの値に合わせ済みの版, pick:{サイトの印:まとめて開くか} }
const SET={mat:'',gk:'',note:'',times:['12:00'],time:'12:00',tags:[]};   // times 時刻のボタン  time 自動で入る時刻  tags タグのボタン
function load(){
  let raw=null;
  try{raw=localStorage.getItem(KEY);const v=JSON.parse(raw);if(v&&Array.isArray(v.cards)){const m=upgrade(migrate(v,newKey));const set={...SET,...m.set};set.times=cleanTimes(set.times);set.tags=cleanTags(set.tags);if(!set.times.includes(set.time))set.time=set.times[0];return {...m,set}}}
  catch{try{localStorage.setItem(KEY+'-broken',raw)}catch{}}   // 読めない控えは捨てずに脇へ退ける
  return {cards:[],cur:null,set:{...SET},sites:DEFAULT_SITES.map(s=>({...s})),ver:VER};
}
function newKey(){return 's'+uid()}
let S=load();
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(S))}catch{toast('端末に保存できなかった。空き容量を確かめてほしい')}};

// カードの中の投稿先は印（k）だけを持ち、名前やURLは一覧から引く。一覧を直せば、どのカードにも効く
const site=d=>({id:uid(),k:d.k,l:d.l,memo:'',done:false,...(S.pick?.[d.k]===false&&{on:false})});
const def=s=>S.sites.find(d=>d.k===s.k)||{k:s.k,n:'消えたサイト',u:'',l:'ja',b:''};
const shown=()=>S.sites.filter(d=>!d.off);
const ANN=()=>shown().filter(d=>d.a).map(site);
const WORK=()=>shown().filter(d=>d.w).map(site);
const cur=()=>S.cards.find(c=>c.id===S.cur)||S.cards[0];

const nameOf=s=>def(s).n;
// まとめて開く相手に選んでいるか。開いた物は選ばれていない側へ移る。on は選び方を変えた物だけが持つ
const on=s=>!!def(s).u&&(s.on??!s.done);
const setOn=(s,v)=>{s.on=v;if(!s.done)S.pick={...S.pick,[s.k]:v}};   // 選び方は、次に作るカードにも引き継ぐ
const opened=s=>{s.done=true;delete s.on};
const problem=(c,s)=>{   // 開く前に直したい所。無ければ空
  const n=count(text(c,s)),max=limitOf(def(s).u);
  return !(s.l==='en'?c.en:c.ja).trim()?`${s.l==='en'?'英語':'日本語'}の文章がまだ空`:max&&n>max?`${max}字を${n-max}字超えている`:'';
};
const count=t=>window.Intl&&Intl.Segmenter?[...new Intl.Segmenter('ja').segment(t)].length:[...t].length;
const text=(c,s)=>[(s.l==='en'?c.en:c.ja).trim(),c.url.trim()].filter(Boolean).join('\n\n');
const ANDROID=isAndroid(navigator.userAgent,navigator.maxTouchPoints);   // アプリの宛名が効くのは Android だけ
const inFirefox=d=>d.b==='firefox'&&ANDROID;
const href=(c,s)=>{const d=def(s);return d.u?openUrl(d.u,text(c,s),inFirefox(d)):'#'};
const state=c=>{
  const d=c.sites.filter(s=>s.done).length,all=c.sites.length>0&&d===c.sites.length;
  return {d,all,due:!all&&!!c.at&&new Date(c.at)<=new Date()};
};
const when=at=>{
  if(!at)return '日時なし';
  const d=new Date(at),t=new Date();
  const days=Math.round((new Date(d).setHours(0,0,0,0)-t.setHours(0,0,0,0))/864e5);
  return ({'0':'今日','1':'明日','-1':'昨日'}[days]||`${d.getMonth()+1}/${d.getDate()}`)+` ${d.getHours()}:${p2(d.getMinutes())}`;
};
const calUrl=c=>{
  if(!c.at)return '#';
  const f=d=>local(d).replace(/[-:]/g,'')+'00',a=new Date(c.at),b=new Date(+a+6e5);
  const q=new URLSearchParams({action:'TEMPLATE',text:`告知：${c.name||'名前なし'}`,dates:`${f(a)}/${f(b)}`,
    details:`投稿先：${c.sites.map(nameOf).join('、')}\nカードを開く：${location.origin}${location.pathname}#c=${c.id}`});
  try{q.set('ctz',Intl.DateTimeFormat().resolvedOptions().timeZone)}catch{}
  return 'https://calendar.google.com/calendar/render?'+q;
};

let timer;
function toast(m,label,fn){
  const t=$('#toast');([...document.querySelectorAll('dialog[open]')].pop()||document.body).append(t);   // 開いている窓の裏に隠れないように
  t.innerHTML=`<span>${esc(m)}</span>`;
  if(label){const b=document.createElement('button');b.textContent=label;b.onclick=()=>{t.hidden=true;fn()};t.append(b)}
  t.hidden=false;clearTimeout(timer);timer=setTimeout(()=>t.hidden=true,label?8000:4500);
}
// 画面が切り替わる前に済ませたいので、まずその場で終わるやり方でコピーする
let clip=null;   // 最後にコピーしたのが画像なら { id カードのid, n 枚数 }
let packing=false;   // 画像をコピーする用意をしている間
function copy(v){
  clip=null;
  const a=document.createElement('textarea'),back=document.activeElement;
  a.value=v;a.readOnly=true;a.style.cssText='position:fixed;top:0;left:0;opacity:0';
  document.body.append(a);a.select();let ok=false;
  try{ok=document.execCommand('copy')}catch{}
  a.remove();back?.focus?.({preventScroll:true});
  return ok?Promise.resolve(true):(navigator.clipboard?.writeText(v)??Promise.reject()).then(()=>true,()=>false);
}

function list(){
  const rank=c=>{const s=state(c);return s.due?0:s.all?3:c.at?1:2};
  const a=[...S.cards].sort((x,y)=>rank(x)-rank(y)||(x.at||'').localeCompare(y.at||''));
  $('#list').innerHTML=a.map(c=>{const s=state(c);
    return `<button data-c="${c.id}" class="${s.due?'due':''}" aria-current="${c===cur()}"><b>${esc(c.name)||'名前なし'}</b><span><span>${s.due?'告知の時刻':when(c.at)}</span><span>${s.all?'すべて開いた':`開いた ${s.d}/${c.sites.length}`}</span></span></button>`}).join('');
}
function tags(c){
  $('#tags').innerHTML=cleanTags(S.set.tags).map(x=>`<button data-tag="${esc(x.t)}">${esc(x.n||x.t)}</button>`).join('')+'<button class="back" id="gedit">タグを編集</button>';
  markTags(c);
}
// 日本語の文章にまだ入っていないタグを赤くする
const markTags=c=>$('#tags').querySelectorAll('[data-tag]').forEach(b=>{
  const on=hasTag(c.ja,b.dataset.tag);
  b.classList.toggle('yet',!on);b.setAttribute('aria-label',`${b.textContent}（${on?'入っている':'まだ入っていない'}）`);
});
function notes(c){   // 入力のたびに変わる所だけを書き直す（日本語入力を途切れさせないため）
  markTags(c);
  for(const s of c.sites){
    const li=$(`li[data-s="${s.id}"]`);if(!li)continue;
    const d=def(s),fill=fills(d.u),go=li.querySelector('a');go.href=href(c,s);go.textContent=s.done?'開いた':fill?'開く':'コピーして開く';
    if(inFirefox(d))go.removeAttribute('target');else go.target='_blank';   // 宛名つきのリンクで空のタブを残さない
    li.classList.toggle('ok',s.done);
    const ck=li.querySelector('[data-a=on]');ck.checked=on(s);ck.disabled=!d.u;
    const w=li.querySelector('.w'),bad=problem(c,s),max=limitOf(d.u);
    w.textContent=bad||(fill?`文章が入った投稿画面を開く（${count(text(c,s))}${max?'/'+max:''}字）`:'文章をコピーして開く。投稿画面で貼り付ける')+(inFirefox(d)?'・Firefoxで開く':'');
    w.classList.toggle('bad',!!bad);
  }
  const sel=c.sites.filter(on),ng=sel.filter(s=>problem(c,s)),all=$('#openall'),aw=$('#allw');
  all.textContent=sel.length?`選んだ${sel.length}件を${ANDROID?'Firefoxで':'まとめて'}開く`:'開くサイトを選ぶ';all.classList.toggle('off',!sel.length);
  $('#pickall').textContent=c.sites.filter(s=>def(s).u).every(on)?'すべて外す':'すべて選ぶ';$('#pickall').hidden=!c.sites.length;
  aw.hidden=!ng.length;aw.textContent='まだ直す所がある：'+ng.map(s=>`${nameOf(s)}（${problem(c,s)}）`).join('、');
  // noteの記事なら、Obsidian の記事一覧へ書くボタン（noteの公開記事一覧）を出す（noteのユーザー名を入れていれば、自分の記事だけ）
  const today=local(new Date()).slice(0,10),obs=noteLogUrl(c,today),ob=$('#obs');
  const showObs=!!obs&&(!S.set.note||isMyNote(c.url.trim(),S.set.note));
  $('#obsf').hidden=!showObs;
  if(showObs){
    const skip=isProgress(c.ja,S.set.tags);   // 進捗報告は一覧に載せないので、赤で目立たせず緑にする（押せば書ける）
    ob.href=obs;ob.classList.toggle('done',!!c.obs);ob.classList.toggle('need',!skip);ob.textContent=c.obs?'書いた（もう一度送る）':'noteの公開記事一覧(Obsidian)';
    const day=obs.match(/date=([\d-]+)/)[1].replace(/-/g,'/');
    $('#obsw').textContent=skip?`進捗報告の記事なので、書かなくてよい。押せば ${day} の記事として書く。`:c.pub?`公開日の ${day} の記事として書く。`:`公開日が届いていないので、今日の ${day} の記事として書く。`;
  }
  const own=webUrl(c.mat),base=webUrl(S.set.mat),mg=$('#matgo');
  mg.hidden=!own&&!base;if(own||base)mg.href=own||base;
  mg.textContent=own?'素材を開く':'いつものフォルダを開く';
  $('#matw').textContent=own||base?'':'リンクを貼ると、開くボタンが出る。設定で「いつものフォルダ」も決められる。';
  $('#cal').href=calUrl(c);$('#cal').hidden=$('#clr').hidden=!c.at;
  const moved=c.at&&c.cal&&c.cal!==c.at;   // カレンダーの予定は外から直せないので、ずれたら知らせる
  $('#calw').hidden=!moved;if(moved)$('#calw').textContent=`カレンダーに入れた予定は ${when(c.cal)} のまま。その予定を消して、入れ直してほしい。`;
  $('#due').hidden=!state(c).due;$('.cols').classList.toggle('late',state(c).due);
}
function row(s,i,n){
  return `<li data-s="${s.id}" class="${s.done?'ok':''}">
  <div class="mv"><button data-a="up" aria-label="${esc(nameOf(s))}を上へ" ${i?'':'disabled'}>▲</button><button data-a="down" aria-label="${esc(nameOf(s))}を下へ" ${i<n-1?'':'disabled'}>▼</button></div>
  <div><div class="l1"><label class="ck"><input type="checkbox" data-a="on" aria-label="${esc(nameOf(s))}をまとめて開く"><strong>${esc(nameOf(s))}</strong></label>
    <button class="lang" data-a="lang" aria-label="使う文章を切り替える。今は${s.l==='en'?'英語':'日本語'}">${s.l==='en'?'英語':'日本語'}</button>
    <a class="btn go" data-a="open" target="_blank" rel="noopener" href="#"></a></div>
  <p class="w"></p>
  <div class="l2"><input data-a="memo" aria-label="${esc(nameOf(s))}のメモ" placeholder="メモ" value="${esc(s.memo)}"><button class="back" data-a="undo" aria-label="${esc(nameOf(s))}を開いた印を消す">印を消す</button><button data-a="del" aria-label="${esc(nameOf(s))}を外す">外す</button></div></div></li>`;
}
function sites(){const c=cur();$('#sites').innerHTML=c.sites.map((s,i)=>row(s,i,c.sites.length)).join('');notes(c);list();save()}
function main(){
  const c=cur();
  if(!c){$('#main').innerHTML='<h2>まだカードがない</h2><p class="hint">「＋ 告知」か「＋ 作品」を押すと、新しいカードができる。<br>初めて使うときは、先に「設定」で投稿先のサイトとGeminiの鍵を確かめておく。</p>';list();save();return}
  const ta=(k,t)=>`<div class="f"><div class="hd"><label for="t-${k}">${t}</label>${k==='en'?'<button id="tr">日本語から翻訳</button>':''}<button data-copy="${k}">コピー</button></div><textarea data-f="${k}" id="t-${k}">${esc(c[k])}</textarea>${k==='ja'?'<div class="row" id="tags"></div>':''}</div>`;
  $('#main').innerHTML=`<p class="alert" id="due" hidden>告知の時刻になった。投稿先を上から順に開いて投稿する。</p>
  <div class="top"><label><span class="cap">カードの名前<em>作品名や記事名</em></span><input data-f="name" id="t-name" value="${esc(c.name)}"></label><button data-copy="name">コピー</button><button id="rm">削除</button></div>
  <div class="cols"><section aria-label="投稿の中身"><div class="box red">
    ${ta('ja','日本語')}${ta('en','英語')}
    <div class="f"><label><span class="cap">共有するURL<em>文章の最後に付く</em></span><input data-f="url" id="t-url" inputmode="url" autocapitalize="off" placeholder="https://" value="${esc(c.url)}"></label></div>
    <div class="f"><div class="cap">素材置き場<em>この端末の中に写しをしまう</em></div><ul id="mats"></ul>
      <div class="row"><button class="go" id="madd">画像・動画を足す</button>${byName?'<button id="mpho">写真の一覧から足す</button>':''}<button id="mpack" class="go" hidden></button><button id="mshare" hidden>まとめて共有</button></div><p class="w" id="mw"></p></div>
    <div class="f"><label><span class="cap">素材のフォルダ<em>ドライブなどのリンク</em></span><input data-f="mat" id="t-mat" autocapitalize="off" placeholder="フォルダのリンクを貼る" value="${esc(c.mat)}"></label><div class="row"><a class="btn go" id="matgo" target="_blank" rel="noopener"></a></div><p class="w" id="matw"></p></div>
  </div><div class="box blue">
    <div class="f" id="obsf" hidden><div class="row"><a class="btn go" id="obs" href="#"></a></div><p class="w" id="obsw"></p></div>
    <div class="f"><div class="two"><label><span class="cap">知らせてほしい日</span><input type="date" id="t-day" value="${c.at.slice(0,10)}"></label><label><span class="cap">時刻</span><input type="time" id="t-time" value="${c.at.slice(11)}"></label></div>
      <div class="row" id="times">${S.set.times.map(t=>`<button data-time="${t}">${t}</button>`).join('')}<button class="back" id="tedit">時刻を編集</button></div>
      <div class="row"><a class="btn go" id="cal" target="_blank" rel="noopener">カレンダーに入れる</a><button id="clr">日時を消す</button></div><p class="w bad" id="calw" hidden></p></div>
  </div></section><section aria-label="投稿先" id="main-sites" class="box yellow"><h2>投稿先</h2><p class="hint">チェックを付けた所をまとめて開く。右のボタンなら1つだけ開く。一度開いたボタンは黒くなり、チェックが外れる。</p>
    <div class="row bulk"><a class="btn go" id="openall" href="#" ${ANDROID?'':'target="_blank" rel="noopener"'}></a><button id="pickall"></button></div><p class="w bad" id="allw" hidden></p>
    <ul id="sites"></ul><button id="add">＋ 投稿先を足す</button></section></div>`;
  placed=false;tags(c);sites();mats();
}
const addCard=c=>{S.cards.push(c);S.cur=c.id;main();scrollTo(0,0)};

$('#newA').onclick=()=>{addCard(card({sites:ANN()}));$('#t-name').focus()};
$('#newW').onclick=()=>{addCard(card({sites:WORK()}));$('#t-name').focus()};
$('#list').onclick=e=>{const b=e.target.closest('[data-c]');if(b){S.cur=b.dataset.c;main();scrollTo(0,0)}};

const M=$('#main');
M.addEventListener('input',e=>{
  const c=cur(),f=e.target.dataset.f;
  if(f){c[f]=e.target.value;notes(c);list();save()}
  else if(e.target.dataset.a==='memo'){c.sites.find(s=>s.id===e.target.closest('li').dataset.s).memo=e.target.value;save()}
});
// タグは、日本語の欄に置いたカーソルの所へ入れる。まだ触っていなければ文章の最後
let placed=false;
M.addEventListener('focusin',e=>{if(e.target.id==='t-ja')placed=true});
function addTag(c,tag){
  if(hasTag(c.ja,tag))return toast('そのタグはもう入っている');
  const t=$('#t-ja'),r=placed?putTag(c.ja,tag,t.selectionStart,t.selectionEnd):putTag(c.ja,tag);
  c.ja=t.value=r.text;t.setSelectionRange(r.caret,r.caret);notes(c);list();save();
}
// 日と時刻は別の欄で、片方だけ入れたときはもう片方を補う
function setAt(c,at){c.at=at;$('#t-day').value=at.slice(0,10);$('#t-time').value=at.slice(11);notes(c);list();save()}
M.addEventListener('change',e=>{
  const c=cur(),v=e.target.value;
  if(e.target.dataset.m==='pack'){   // 外して付け直した物は最後へ回るので、順番もこれで変えられる
    const id=e.target.closest('li').dataset.m,a=packOf(c).map(m=>m.id).filter(x=>x!==id);
    c.pack=e.target.checked?[...a,id]:a;packUi(c);save();
  }
  if(e.target.dataset.a==='on'){setOn(c.sites.find(s=>s.id===e.target.closest('li').dataset.s),e.target.checked);notes(c);save()}
  if(e.target.id==='t-day')setAt(c,v&&`${v}T${c.at.slice(11)||S.set.time}`);
  if(e.target.id==='t-time')v?pickTime(c,v):setAt(c,c.at);
});
function pickTime(c,time){   // 日が空なら今日。もう過ぎた時刻なら明日
  if(c.at)return setAt(c,`${c.at.slice(0,10)}T${time}`);
  const d=new Date(),at=`${local(d).slice(0,10)}T${time}`;
  if(new Date(at)>d)return setAt(c,at);
  d.setDate(d.getDate()+1);setAt(c,`${local(d).slice(0,10)}T${time}`);
}
M.addEventListener('click',e=>{
  const b=e.target.closest('button,a');if(!b)return;
  const c=cur(),d=b.dataset;
  if(d.copy){if(!c[d.copy].trim())return toast('まだ空なので、コピーする物がない');copy(c[d.copy]).then(ok=>toast(ok?'コピーした':'コピーできなかった。長押しで選んでほしい'));return}
  if(d.time)return pickTime(c,d.time);
  if(d.tag)return addTag(c,d.tag);
  if(b.id==='madd')return byName?pickFiles(c.id):pickPhotos(c.id);
  if(b.id==='mpho')return pickPhotos(c.id);
  if(b.id==='mpack')return packMats(c);
  if(b.id==='mshare')return shareMats(c,held);
  if(d.m){const m=held.find(x=>x.id===b.closest('li').dataset.m);return m&&({move:moveMat,copy:copyMat,share:(c,m)=>shareMats(c,[m]),del:dropMat})[d.m](c,m)}
  if(b.id==='gedit')return openTags();
  if(b.id==='tedit')return openTimes();
  if(b.id==='clr')return setAt(c,'');
  if(b.id==='cal'){c.cal=c.at;notes(c);save();return}
  if(b.id==='obs'){c.obs=true;notes(c);save();toast('Obsidianを開く。もう載っている記事なら、書き足さずに知らせる');return}
  if(b.id==='tr')return doTranslate(c,b);
  if(b.id==='openall')return openAll(c,b,e);
  if(b.id==='pickall'){const a=c.sites.filter(s=>def(s).u),v=!a.every(on);a.forEach(s=>setOn(s,v));notes(c);save();return}
  if(b.id==='add')return openAdd();
  if(b.id==='rm'){const i=S.cards.indexOf(c);S.cards.splice(i,1);S.cur=S.cards[0]?.id;main();toast('カードを削除した','元に戻す',()=>{S.cards.splice(i,0,c);S.cur=c.id;main()});return}
  const li=b.closest('li');if(!li)return;
  const i=c.sites.findIndex(s=>s.id===li.dataset.s),s=c.sites[i];
  if(d.a==='open'){const fill=fills(def(s).u);opened(s);notes(c);list();save();
    if(fill&&clip?.id===c.id)return toast(`${nameOf(s)}の投稿画面を開く。コピーした画像を貼り付ける`);   // 文章はURLで届くので、画像を消さない
    copy(text(c,s)).then(ok=>toast(fill?`${nameOf(s)}の投稿画面を開く`:ok?`文章をコピーした。${nameOf(s)}で貼り付ける`:'コピーできなかった。文章の上の「コピー」を使ってほしい'))}
  if(d.a==='undo'){s.done=false;delete s.on;notes(c);list();save();li.querySelector('a').focus()}
  if(d.a==='up'||d.a==='down'){const j=i+(d.a==='up'?-1:1);[c.sites[i],c.sites[j]]=[c.sites[j],c.sites[i]];sites();
    const q=$(`li[data-s="${s.id}"]`),k=q.querySelector(`[data-a=${d.a}]`);(k.disabled?q.querySelector('.mv button:not(:disabled)'):k)?.focus()}
  if(d.a==='lang'){s.l=s.l==='en'?'ja':'en';sites();$(`li[data-s="${s.id}"] .lang`).focus()}
  if(d.a==='del'){c.sites.splice(i,1);sites();toast(`${nameOf(s)}を外した`,'元に戻す',()=>{c.sites.splice(i,0,s);S.cur=c.id;main()})}
});

// 選んだ投稿先をまとめて開く。Chrome からは一度に1枚しか Firefox へ渡せないので、中継ページ（open.html）を1枚だけ開き、残りはそこで開く
function openAll(c,a,e){
  const sel=c.sites.filter(on);
  if(!sel.length){e.preventDefault();return toast('開くサイトに、チェックを付けてほしい')}
  if(packing){e.preventDefault();return toast('画像のコピーを用意している。終わったら、もう一度押してほしい')}
  const t={};for(const s of sel)t[s.l]=text(c,s);
  const o={id:uid()+uid(),n:c.name.trim(),p:clip?.id===c.id?clip.n:0,t,s:sel.map(s=>({n:nameOf(s),u:def(s).u,l:s.l}))};
  a.href=openUrl(new URL('open.html',location.href).href+'#'+packOpen(o),'',ANDROID);   // 押した後で、このリンクが開く
  const paste=sel.find(s=>!fills(def(s).u));
  if(paste&&clip?.id!==c.id)copy(text(c,paste));   // 画像をコピーしてあれば、消さずに持って行く。文章は中継ページでもコピーできる
  sel.forEach(opened);notes(c);list();save();
  toast(`${sel.length}件をまとめて開く`);
}

// 素材置き場。held は今のカードの分で、画面に出ている物と同じ
let held=[],urls=[],picking=null;
const picker=document.createElement('input');   // 写真を選ぶ間に画面を描き直しても消えないよう、画面の外に持つ
Object.assign(picker,{type:'file',multiple:true,accept:'image/*,video/*'});
const pickPhotos=id=>{picking=id;picker.value='';picker.click()};
// Android の写真の一覧には名前が出ない。こちらの頼み方だと「ファイル」の画面が開き、名前・検索・並べ替えが使える
const byName=ANDROID&&!!window.showOpenFilePicker;
const KINDS={'image/png':['.png'],'image/jpeg':['.jpg','.jpeg'],'image/gif':['.gif'],'image/webp':['.webp'],'video/mp4':['.mp4'],'video/webm':['.webm']};
async function pickFiles(id){
  let hs;
  try{hs=await showOpenFilePicker({id:'mats',multiple:true,types:[{description:'画像・動画',accept:KINDS}]})}
  catch(e){if(e.name!=='AbortError')toast('ファイルの画面を開けなかった','写真の一覧から足す',()=>pickPhotos(id));return}
  addFiles(id,await Promise.all(hs.map(h=>h.getFile().catch(()=>null))));   // 読めなかった物は null のまま渡し、しまえなかった数に入れる
}
// まとめてコピーする素材を、入る順に並べた物。選び直していないカード（pack が無い）では、足した順の全部
const packOf=c=>c.pack?c.pack.map(id=>held.find(m=>m.id===id)).filter(Boolean):held;
function packUi(c){
  const a=packOf(c),b=$('#mpack');
  b.hidden=held.length<2;b.disabled=!a.length||packing;b.textContent=packing?'用意している…':`選んだ${a.length}個をまとめてコピー`;
  for(const m of held){
    const i=a.indexOf(m),l=$(`#mats li[data-m="${m.id}"] .ck`);if(!l)continue;
    l.hidden=held.length<2;l.querySelector('input').checked=i>=0;l.querySelector('span').textContent=i>=0?`${i+1}番目`:'入れない';
  }
}
const isPic=m=>m.blob.type.startsWith('image/');
const moves=m=>m.blob.type==='image/gif'||m.blob.type.startsWith('video/');
async function mats(){
  const id=cur()?.id;let a;
  try{a=await matsOf(id)}catch{const w=$('#mw');if(w){w.textContent='素材置き場を開けなかった。ページを読み直してほしい。';w.classList.add('bad')}return}
  if(cur()?.id!==id||!$('#mats'))return;   // 待つ間に別のカードへ移った
  urls.forEach(u=>URL.revokeObjectURL(u));urls=[];held=a;
  $('#mats').innerHTML=a.map(m=>{
    const u=URL.createObjectURL(m.th||m.blob),n=esc(m.name);urls.push(u);
    return `<li data-m="${m.id}"><label class="ck" hidden><input type="checkbox" data-m="pack" aria-label="${n}をまとめてコピーに入れる"><span></span></label>${isPic(m)?`<img src="${u}" alt="${n}">`:`<video src="${u}#t=0.1" preload="metadata" muted playsinline controls aria-label="${n}"></video>`}
    <p><span>${n}</span>${sizeOf(m.blob.size)}${m.blob.type==='image/gif'?'・GIF':''}</p>
    ${moves(m)?`<button class="go" data-m="move" aria-label="${n}を動くままコピー">動くままコピー</button>`:''}${isPic(m)?`<button class="${moves(m)?'':'go'}" data-m="copy" aria-label="${n}を${moves(m)?'止まった絵で':''}コピー">${moves(m)?'止め絵':'コピー'}</button>`:''}<button data-m="share" aria-label="${n}を共有">共有</button><button data-m="del" aria-label="${n}を置き場から消す">消す</button></li>`}).join('');
  $('#mshare').hidden=a.length<2;packUi(cur());
  $('#mw').textContent=a.length?'画像をコピーしてから投稿先をまとめて開き、開いたサイトで「画像を貼る」を押す。'+(a.length>1?'「まとめてコピー」は番号の順に入る。チェックを外して付け直すと、最後に回る。':'')+(a.length>1||a.some(moves)?'「まとめてコピー」と「動くままコピー」は、スクリプトを入れたFirefoxで使う（入れ方は「設定」）。スクリプトの無い所で貼ると、砂嵐のような画像になる。':''):'足した画像は、投稿画面へ貼り付けたり、アプリへ共有したりできる。';
}
picker.onchange=()=>addFiles(picking,[...picker.files]);
/** ファイルをカードにしまう。しまえた物の番号を返す */
async function addFiles(card,files){
  const b=$('#madd'),done=[];if(!files.length)return done;
  if(b){b.disabled=true;b.textContent='しまっている…'}
  let ng=0,full=false,at=Date.now();
  for(const [i,f] of files.entries()){   // 1つがだめでも、ほかは残るように1つずつしまう
    try{const id=uid();await putMat({id,card,at:at++,name:f.name,blob:f,th:await thumb(f)});done.push(i);S.cards.find(c=>c.id===card)?.pack?.push(id)}
    catch(e){ng++;full||=e?.name==='QuotaExceededError'}
  }
  if($('#madd')){$('#madd').disabled=false;$('#madd').textContent='画像・動画を足す'}
  save();await mats();
  toast(!ng?`素材を${files.length}個しまった`:`${files.length}個のうち${ng}個をしまえなかった。${full?'端末の空き容量を確かめてほしい':'端末の中にある画像か確かめてほしい'}`);
  return done;
}
const copyMat=(c,m)=>copyPng(c,toPng(m.blob),moves(m)?'止まった絵としてコピーした。投稿画面で貼り付ける':'画像をコピーした。投稿画面で貼り付ける');
function moveMat(c,m){
  if(m.blob.size>PACK_BYTES)return toast(`動くままコピーできるのは${sizeOf(PACK_BYTES)}まで。投稿画面で、元のファイルを選んでほしい`);
  if(m.blob.size>2e6)toast('コピーの用意をしている…');
  return copyPng(c,toCarrier(m.blob,m.name),'動くままコピーした。Firefoxの投稿画面で貼り付ける');
}
function packMats(c){
  const a=packOf(c);
  if(a.length<2)return a[0]&&(moves(a[0])?moveMat:copyMat)(c,a[0]);
  toast('まとめてコピーする用意をしている…');
  return copyPng(c,toBundle(a),`${a.length}個をまとめてコピーした。Firefoxの投稿画面で「画像を貼る」を押す`,a.length);
}
function copyPng(c,png,done,n=1){
  // PNGに直し終わるのを待ってから頼むと断られるので、「後で渡す」約束の形で先に頼む
  let why='';png.catch?.(e=>why=e.tell||'');
  const end=()=>{packing=false;if($('#mpack'))packUi(cur())};
  packing=true;if($('#mpack'))packUi(c);
  let p;try{p=navigator.clipboard.write([new ClipboardItem({'image/png':png})])}catch(e){p=Promise.reject(e)}
  return p.then(()=>{end();clip={id:c.id,n};toast(done)},
    ()=>{end();toast(why||'画像をコピーできなかった。「共有」を使うか、投稿画面で選んでほしい')});
}
async function shareMats(c,a){
  const files=a.map(m=>new File([m.blob],m.name,{type:m.blob.type})),no=shareProblem(files);
  if(no)return toast(no);
  if(!navigator.canShare?.({files}))return toast('このブラウザか、この種類のファイルでは、共有の画面を使えない');
  const t=text(c,{l:c.ja.trim()?'ja':'en'});   // 文章を受け取らないアプリもあるので、コピーもしておく
  if(t)copy(t);
  try{await navigator.share(t?{files,text:t}:{files})}
  catch(e){if(e.name!=='AbortError')toast('共有の画面を開けなかった。もう一度押してほしい')}
}
async function dropMat(c,m){
  try{await delMat(m.id)}catch{return toast('消せなかった。もう一度押してほしい')}
  await mats();
  toast('素材を置き場から消した。元の画像は残っている','元に戻す',()=>putMat(m).then(mats,()=>toast('元に戻せなかった。もう一度足してほしい')));
}

// ギャラリーなどの「共有」で届いた素材。sw.js が置いた物を取り出し、入れるカードを尋ねる
const INBOX='nageruzo-inbox';
let inbox=[],boxUrls=[];   // inbox の1件：{ key:置き場での名前, file }
async function openInbox(){
  if(!window.caches)return;
  const box=await caches.open(INBOX);
  inbox=await Promise.all((await box.keys()).map(async key=>{
    const r=await box.match(key),b=await r.blob();
    return {key,file:new File([b],decodeURIComponent(r.headers.get('X-Name')||'')||'共有された素材',{type:b.type})};
  }));
  if(!inbox.length)return;
  boxUrls.forEach(u=>URL.revokeObjectURL(u));boxUrls=[];
  $('#blist').innerHTML=inbox.map(({file:f})=>{const u=URL.createObjectURL(f);boxUrls.push(u);
    return `<li>${f.type.startsWith('image/')?`<img src="${u}" alt="">`:`<video src="${u}#t=0.1" preload="metadata" muted playsinline></video>`}${esc(f.name)}</li>`}).join('');
  const now=cur();
  $('#bpick').innerHTML=[now,...S.cards.filter(c=>c!==now).reverse()].filter(Boolean).map(c=>
    `<button data-c="${c.id}"><b>${esc(c.name.trim()||c.ja.trim().slice(0,30)||'名前なし')}</b><span>${c===now?'開いているカード':when(c.at)}</span></button>`).join('');
  if(!$('#dbox').open)$('#dbox').showModal();
}
async function clearInbox(a){const box=await caches.open(INBOX);await Promise.all(a.map(x=>box.delete(x.key)))}
$('#dbox').onclick=async e=>{
  const b=e.target.closest('button');if(!b||'close' in b.dataset)return;
  const a=inbox;$('#dbox').close();
  if(b.id==='bdrop'){await clearInbox(a);return toast('共有された素材を捨てた。元の画像は残っている')}
  if(b.dataset.new)addCard(card({sites:b.dataset.new==='a'?ANN():WORK()}));
  else{S.cur=b.dataset.c;main();scrollTo(0,0)}
  const done=await addFiles(S.cur,a.map(x=>x.file));
  await clearInbox(done.map(i=>a[i]));   // しまえなかった物は残し、次に開いたときにまた尋ねる
};

function openAdd(){
  const c=cur(),left=shown().filter(d=>!c.sites.some(s=>s.k===d.k));
  $('#pick').innerHTML=left.map(d=>`<button data-k="${esc(d.k)}">${esc(d.n)}</button>`).join('')||'<span class="hint">一覧のサイトはすべて入っている。</span>';
  $('#dadd').showModal();
}
$('#pick').onclick=e=>{const k=e.target.dataset.k;if(k){cur().sites.push({...site(def({k})),on:true});$('#dadd').close();sites()}};
$('#addnew').onclick=()=>{$('#dadd').close();editSite(null,cur())};

// 投稿先のサイトの一覧と、その編集
function siteList(){
  const a=shown();
  $('#slist').innerHTML=a.map((d,i)=>`<li><div class="mv"><button data-a="up" data-k="${esc(d.k)}" aria-label="${esc(d.n)}を上へ" ${i?'':'disabled'}>▲</button><button data-a="down" data-k="${esc(d.k)}" aria-label="${esc(d.n)}を下へ" ${i<a.length-1?'':'disabled'}>▼</button></div>
  <div class="sd"><strong>${esc(d.n)}</strong><span>${esc(d.u.replace(/^https:\/\//,''))}</span><span>${[d.a&&'告知',d.w&&'作品'].filter(Boolean).join('・')||'自動では並べない'}／${d.l==='en'?'英語':'日本語'}／${d.b==='firefox'?'Firefox':'おまかせ'}</span></div>
  <button data-a="edit" data-k="${esc(d.k)}" aria-label="${esc(d.n)}を編集">編集</button></li>`).join('');
  $('#sback').hidden=!S.sites.some(d=>d.off);
}
const sitesChanged=()=>{save();siteList();main()};
$('#sopen').onclick=()=>{siteList();$('#dsites').showModal()};
$('#slist').onclick=e=>{
  const b=e.target.closest('button');if(!b)return;
  const d=def(b.dataset),a=shown(),i=a.indexOf(d);
  if(b.dataset.a==='edit')return editSite(d);
  const o=a[i+(b.dataset.a==='up'?-1:1)],x=S.sites.indexOf(d),y=S.sites.indexOf(o);
  [S.sites[x],S.sites[y]]=[S.sites[y],S.sites[x]];sitesChanged();
  const q=s=>$(`#slist button[data-k="${d.k}"]${s}`);(q(`[data-a=${b.dataset.a}]:not(:disabled)`)||q(':not(:disabled)')).focus();
};
$('#sadd').onclick=()=>editSite(null);
$('#sback').onclick=()=>{S.sites.forEach(d=>delete d.off);sitesChanged()};

let editing=null,into=null;   // 編集中のサイト（新しく足すときは null）と、足した後に入れるカード
function editSite(d,c=null){
  editing=d;into=c;
  const v=d||{n:'',u:'',l:'ja',b:'',a:false,w:false};
  $('#he').textContent=d?`${d.n}の編集`:'サイトを足す';
  $('#en').value=v.n;$('#eu').value=v.u;$('#el').value=v.l;$('#eb').value=v.b;$('#ea').checked=v.a;$('#ew').checked=v.w;
  $('#edel').hidden=!d;$('#edef').hidden=!DEFAULT_SITES.some(x=>x.k===d?.k);$('#eerr').hidden=true;
  $('#dsite').showModal();
}
$('#edef').onclick=()=>{$('#eu').value=DEFAULT_SITES.find(x=>x.k===editing.k).u;$('#eerr').hidden=true};
$('#esave').onclick=()=>{
  const n=$('#en').value.trim(),u=siteUrl($('#eu').value);
  if(!n||!u){$('#eerr').hidden=false;return}
  const v={n,u,l:$('#el').value,b:$('#eb').value,a:$('#ea').checked,w:$('#ew').checked};
  if(editing)Object.assign(editing,v);
  else{const d={k:newKey(),...v};S.sites.push(d);into?.sites.push(site(d))}
  $('#dsite').close();sitesChanged();toast(`${n}を保存した`);
};
$('#edel').onclick=()=>{
  const d=editing;d.off=true;$('#dsite').close();sitesChanged();
  toast(`${d.n}を一覧から消した`,'元に戻す',()=>{delete d.off;sitesChanged()});
};
async function doTranslate(c,b){
  if(!c.ja.trim())return toast('日本語の文章がまだ空');
  if(!S.set.gk)return toast('翻訳には、Geminiの鍵が要る','設定を開く',openSet);
  b.disabled=true;b.textContent='翻訳中…';
  const put=v=>{   // 待つ間に別のカードへ移っていても、頼んだカードに入れる
    const t=S.cards.find(x=>x.id===c.id);if(!t)return;
    t.en=v;save();list();
    if(cur()===t){$('#t-en').value=v;notes(t)}
  };
  try{
    const en=await translate(c.ja.trim(),S.set.gk),old=(S.cards.find(x=>x.id===c.id)||c).en;put(en);
    if(old.trim()&&old!==en)toast('英語の文章を入れ替えた','元に戻す',()=>put(old));else toast('英語の文章を入れた');
  }catch(err){toast(err.message)}
  b.disabled=false;b.textContent='日本語から翻訳';
}

// 時刻のボタンの追加・削除
function timeList(){
  $('#tlist').innerHTML=S.set.times.map(t=>`<li><strong>${t}</strong><label><input type="radio" name="auto" value="${t}" ${t===S.set.time?'checked':''}>自動で入れる</label><button data-del="${t}" aria-label="${t}を消す" ${S.set.times.length>1?'':'disabled'}>消す</button></li>`).join('');
}
function setTimes(times,time=S.set.time){S.set.times=cleanTimes(times);S.set.time=S.set.times.includes(time)?time:S.set.times[0];save();timeList();main()}
function openTimes(){timeList();$('#tnew').value='';$('#dtime').showModal()}
$('#topen').onclick=openTimes;
$('#tadd').onclick=()=>{const v=$('#tnew').value;if(!v)return toast('足す時刻を選んでほしい');setTimes([...S.set.times,v]);$('#tnew').value=''};
$('#tlist').onclick=e=>{const t=e.target.dataset.del;if(t)setTimes(S.set.times.filter(x=>x!==t))};
$('#tlist').onchange=e=>setTimes(S.set.times,e.target.value);

// タグのボタンの追加・並べ替え・削除。打つそばから保存する
function tagList(){
  const a=S.set.tags;
  $('#glist').innerHTML=a.map((x,i)=>`<li data-i="${i}"><div class="mv"><button data-a="up" aria-label="${i+1}番目を上へ" ${i?'':'disabled'}>▲</button><button data-a="down" aria-label="${i+1}番目を下へ" ${i<a.length-1?'':'disabled'}>▼</button></div>
  <div class="gf"><input data-g="n" aria-label="${i+1}番目のボタンの名前" placeholder="ボタンの名前（空でもよい）" value="${esc(x.n)}"><textarea data-g="t" rows="1" autocapitalize="off" aria-label="${i+1}番目の入れる文章" placeholder="#タグ #タグ">${esc(x.t)}</textarea></div>
  <button data-a="del" aria-label="${i+1}番目を消す">消す</button></li>`).join('');
}
function setTags(a){S.set.tags=a;save();tagList();if(cur()){tags(cur());notes(cur())}}
function openTags(){S.set.tags=cleanTags(S.set.tags);if(!S.set.tags.length)S.set.tags=[{n:'',t:''}];tagList();$('#dtag').showModal()}
$('#gopen').onclick=openTags;
$('#gadd').onclick=()=>{setTags([...S.set.tags,{n:'',t:''}]);$('#glist li:last-child textarea').focus()};
$('#glist').oninput=e=>{S.set.tags[e.target.closest('li').dataset.i][e.target.dataset.g]=e.target.value;save();if(cur()){tags(cur());notes(cur())}};
$('#glist').onclick=e=>{
  const b=e.target.closest('button');if(!b)return;
  const i=+b.closest('li').dataset.i,a=[...S.set.tags];
  if(b.dataset.a==='del'){const [x]=a.splice(i,1);setTags(a);if(x.t.trim())toast('タグを消した','元に戻す',()=>{const z=[...S.set.tags];z.splice(i,0,x);setTags(z)});return}
  const j=i+(b.dataset.a==='up'?-1:1);[a[i],a[j]]=[a[j],a[i]];setTags(a);
  const li=$(`#glist li[data-i="${j}"]`);(li.querySelector(`[data-a=${b.dataset.a}]:not(:disabled)`)||li.querySelector('.mv button:not(:disabled)'))?.focus();
};

if(ANDROID)for(const a of [$('#pscript'),$('#oscript')]){a.href=openUrl(a.href,'',true);a.removeAttribute('target')}   // 入れる先は Firefox なので、Firefox で開く
function openSet(){const s=S.set;$('#nu').value=s.note;$('#mf').value=s.mat;$('#gk').value=s.gk;$('#serr').hidden=true;$('#dset').showModal()}
$('#setb').onclick=openSet;
$('#saveset').onclick=()=>{
  const mf=$('#mf').value.trim();
  $('#serr').hidden=!mf||!!webUrl(mf);if(!$('#serr').hidden)return;
  S.set={...S.set,note:noteUser($('#nu').value),mat:webUrl(mf),gk:$('#gk').value.trim()};save();
  $('#dset').close();main();toast('設定を保存した');
};
document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>b.closest('dialog').close());
setInterval(()=>{list();const c=cur();if(c)notes(c)},30000);

// 別の窓（Chromeのタブとホーム画面のアプリなど）で変えた中身に合わせる
addEventListener('storage',e=>{if(e.key===KEY){S=load();main();if($('#dsites').open)siteList();if($('#dtime').open)timeList();if($('#dtag').open)tagList()}});

// カレンダーの予定から「#c=カードのid」で開かれたとき
function fromHash(){
  const id=location.hash.match(/^#c=(\w+)$/)?.[1];if(!id)return;
  history.replaceState(null,'',location.pathname);
  if(S.cards.some(c=>c.id===id))S.cur=id;else toast('そのカードは、この端末には見つからなかった');
}
addEventListener('hashchange',()=>{fromHash();main()});

// 記事の「共有」から開かれたとき
function fromShare(){
  const q=new URLSearchParams(location.search),got=parseShare(q);
  if(q.get('inbox')==='ng')toast('共有された素材を受け取れなかった。端末の空き容量を確かめてほしい');
  if(location.search)history.replaceState(null,'',location.pathname);   // 読み直しで二重に作らないため
  if(!got)return;
  const same=got.url&&S.cards.find(c=>c.url.trim()===got.url);
  const c=same||card({url:got.url,sites:ANN()}),old=c.at;
  if(!same)S.cards.push(c);
  S.cur=c.id;if(!c.name.trim())c.name=got.name.slice(0,120);
  const at=announceAt(c,got,{today:local(new Date()).slice(0,10),time:S.set.time,mine:isMyNote(got.url,S.set.note)});
  if(at)c.at=at;if(got.pub)c.pub=got.pub;
  const set=at&&at!==old;
  toast(same?(set?`公開日に合わせて、告知の日時を ${when(at)} に直した`:'同じURLのカードがあったので、それを開いた')
    :!got.url?'共有された文章にURLが無かった。題名だけ入れた'
    :set?`カードを作り、告知の日時を ${when(at)} にした`:'共有されたURLでカードを作った');
  fillName(c);
}
async function fillName({id,name,url}){   // 題名が届かなかったカードだけ、後から補う
  if(name.trim()||!url)return;
  const t=await fetchTitle(url.trim()),c=S.cards.find(x=>x.id===id);
  if(!c||c.name.trim())return;            // 待つ間に手で入れた名前は変えない
  if(!t)return toast('題名は取れなかった。手で入れてほしい');
  c.name=t;save();list();notes(cur());
  if(cur()===c)$('#t-name').value=t;
}

// ホーム画面に置くと、記事の「共有」の行き先に出るようになる
let ask;
addEventListener('beforeinstallprompt',e=>{e.preventDefault();ask=e;$('#install').hidden=false});
$('#install').onclick=()=>{$('#install').hidden=true;ask?.prompt()};
navigator.serviceWorker?.register('sw.js').catch(()=>{});
navigator.storage?.persist?.().catch(()=>{});   // 端末の空きが減っても消されにくくする

fromHash();fromShare();main();openInbox().catch(()=>{});
// 消したカードの素材は、「元に戻す」が使えるようすぐには消さず、次に開いたときに片付ける。カードが読めなかったことがある端末では片付けない
if(!localStorage.getItem(KEY+'-broken'))sweepMats(()=>JSON.parse(localStorage.getItem(KEY)).cards.map(c=>c.id)).catch(()=>{});
