import { packPixels, hasShotInfo, sizeOf, PACK_BYTES } from './lib.js';

// 素材置き場：画像や動画の写しを、この端末のブラウザの中（IndexedDB）にしまう。文字用の保存場所には大きすぎるため分けてある
// 1件の形：{ id, card:カードのid, at:足した順, name, blob:中身, th:見本（元が小さい画像と動画では null） }

let opening;
function db(){
  return opening??=new Promise((ok,ng)=>{
    const r=indexedDB.open('nageruzo-mini-mats',1);
    r.onupgradeneeded=()=>r.result.createObjectStore('mats',{keyPath:'id'}).createIndex('card','card');
    r.onsuccess=()=>{const d=r.result;d.onclose=d.onversionchange=()=>{d.close();opening=null};ok(d)};
    r.onerror=()=>ng(r.error);
  }).catch(e=>{opening=null;throw e});   // 一度つまずいても、次に押したときにやり直せるように
}
// 書き込みは、端末に入りきったところ（oncomplete）で初めて成功とみなす
async function run(mode,job){
  const t=(await db()).transaction('mats',mode),r=job(t.objectStore('mats'));
  return new Promise((ok,ng)=>{t.oncomplete=()=>ok(r.result);t.onabort=t.onerror=()=>ng(t.error||r.error)});
}

export const putMat=m=>run('readwrite',s=>s.put(m));
export const delMat=id=>run('readwrite',s=>s.delete(id));
export const matsOf=async card=>(await run('readonly',s=>s.index('card').getAll(card))).sort((a,b)=>a.at-b.at);

/** もう無いカードの素材を片付ける。cardIds は、置き場を調べ終えてから今のカードを読む関数 */
export async function sweepMats(cardIds){
  const all=await run('readonly',s=>s.getAll()),keep=new Set(cardIds());
  for(const m of all)if(!keep.has(m.card))await delMat(m.id);
}

const toBlob=(c,type)=>new Promise((ok,ng)=>c.toBlob(v=>v?ok(v):ng(new Error('画像に直せなかった')),type));
async function draw(blob,max,type){
  const b=await createImageBitmap(blob),k=Math.min(1,max/Math.max(b.width,b.height));
  const c=document.createElement('canvas');c.width=Math.max(1,Math.round(b.width*k));c.height=Math.max(1,Math.round(b.height*k));
  const x=c.getContext('2d');x.imageSmoothingQuality='high';x.drawImage(b,0,0,c.width,c.height);b.close();
  return toBlob(c,type);
}
/** 大きな写真は、並べても重くならないよう小さな見本を作る。小さい画像（ドット絵など）は元のまま見せる */
export const thumb=async f=>f.type.startsWith('image/')&&f.size>5e5?draw(f,480,'image/webp').catch(()=>null):null;
/** コピーに使えるのは PNG だけなので、ほかの形の画像は PNG に直す */
export const toPng=async f=>f.type==='image/png'?f:draw(f,Infinity,'image/png');
/** GIFや動画を、中身を色の粒に置き換えたPNGにする。貼る側では paste.user.js が元に戻す */
export const toCarrier=async(f,name)=>carry(new Uint8Array(await f.arrayBuffer()),{name,type:f.type,size:f.size});
/** いくつかの素材を、1枚のPNGに包む。list は [{ blob, name }] */
export async function toBundle(list){
  const a=[];
  for(const m of list)a.push(await ready(m));   // 大きな写真で重くならないよう、1つずつ用意する
  const all=new Blob(a.map(f=>f.blob));
  if(all.size>PACK_BYTES)throw Object.assign(new Error('大きすぎる'),{tell:`まとめてコピーできるのは合わせて${sizeOf(PACK_BYTES)}まで（今は${sizeOf(all.size)}）。数を減らしてほしい`});
  return carry(new Uint8Array(await all.arrayBuffer()),{files:a.map(({name,blob})=>({name,type:blob.type,size:blob.size}))});
}
// 写真に付いた撮影場所などは、描き直して落とす。PNGとJPEG以外の止まった画像は、受け取るサイトが多いPNGにする
async function ready({blob,name}){
  const t=blob.type;
  if(t==='image/jpeg')return {name,blob:hasShotInfo(new Uint8Array(await blob.arrayBuffer()))?await draw(blob,Infinity,t):blob};
  if(t==='image/png'||t==='image/gif'||!t.startsWith('image/'))return {name,blob};
  return {name:name.replace(/\.\w+$/,'')+'.png',blob:await toPng(blob)};
}
async function carry(bytes,meta){
  const sum=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(n=>n.toString(16).padStart(2,'0')).join('');
  const {w,h,data}=packPixels(bytes,{...meta,sum});
  const c=document.createElement('canvas');c.width=w;c.height=h;
  c.getContext('2d').putImageData(new ImageData(data,w,h),0,0);
  return toBlob(c,'image/png');
}
