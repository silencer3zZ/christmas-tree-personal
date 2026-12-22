const ENDPOINT = "https://christmas-memory-share-26067.effortlessmongoose2048.chatgpt.site";
const MAX_BYTES = 20 * 1024 * 1024;
const MAX_PHOTOS = 100;
const strToBytes = s => new TextEncoder().encode(s);
const bytesToStr = b => new TextDecoder("utf-8",{fatal:true}).decode(b);
export const base64 = bytes => {
  let binary = "";
  for(let i=0;i<bytes.length;i+=16384) binary+=String.fromCharCode(...bytes.subarray(i,i+16384));
  return btoa(binary);
};
export const unbase64 = s => Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const base64url = bytes => base64(bytes).replaceAll("+","-").replaceAll("/","_").replace(/=+$/,"");
const fromBase64url = s => unbase64(s.replaceAll("-","+").replaceAll("_","/"));
export function parseShare(hash){
  const tiny = /^#s=([A-Za-z0-9_-]{22})$/.exec(hash);
  if(tiny){
    const id=Array.from(fromBase64url(tiny[1]), b=>b.toString(16).padStart(2,"0")).join("");
    return {id};
  }
  const short = /^#s=([A-Za-z0-9_-]{22})([A-Za-z0-9_-]{43})$/.exec(hash);
  if(short){
    const id=Array.from(fromBase64url(short[1]), b=>b.toString(16).padStart(2,"0")).join("");
    return {id,key:short[2]};
  }
  const m=/^#share=([0-9a-f]{32})\.([A-Za-z0-9_-]{43})$/.exec(hash);
  return m?{id:m[1],key:m[2]}:null;
}
export async function encryptAlbum(album){
  const plain = strToBytes(JSON.stringify(album));
  if(plain.length+60>MAX_BYTES) throw Error("分享内容超过 20 MB，请减少照片数量。");
  const key = await crypto.subtle.generateKey({name:"AES-GCM",length:256},true,["encrypt","decrypt"]);
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const enc=new Uint8Array(await crypto.subtle.encrypt({name:"AES-GCM",iv},key,plain));
  const body=new Uint8Array(iv.length+enc.length); body.set(iv);body.set(enc,12);
  return {body,key:base64url(new Uint8Array(await crypto.subtle.exportKey("raw",key)))};
}
export async function decryptAlbum(body,rawKey){
  if(body.byteLength>MAX_BYTES||body.byteLength<29) throw Error("无效分享内容。");
  const raw=fromBase64url(rawKey);
  if(raw.length!==32) throw Error("无效分享密钥。");
  const key=await crypto.subtle.importKey("raw",raw,{name:"AES-GCM"},false,["decrypt"]);
  const plain=await crypto.subtle.decrypt({name:"AES-GCM",iv:body.subarray(0,12)},key,body.subarray(12));
  const a=JSON.parse(bytesToStr(plain));
  if(a.v!==1||!Array.isArray(a.photos)||!a.photos.length||a.photos.length>MAX_PHOTOS)throw Error("无效照片内容。");
  for(const p of a.photos) if(typeof p.jpg!=="string"||p.jpg.length>MAX_BYTES||typeof p.caption!=="string")throw Error("无效照片内容。");
  return a;
}
const clientOptions={cache:"no-store",credentials:"omit",redirect:"error",referrerPolicy:"no-referrer"};
export async function publishPortable(rows, details) {
  if (!rows.length) throw Error("请先添加照片。");
  if (rows.length > 10) throw Error("直接分享最多支持十张照片。");
  let photos = [];
  for (const row of rows) {
    const bitmap = await createImageBitmap(row.blob);
    try {
      const scale = Math.min(1, 480 / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      photos.push({jpg:canvas.toDataURL("image/jpeg", 0.55).split(",")[1], caption:String(row.caption || "").slice(0,80)});
    } finally { bitmap.close(); }
  }
  const {body,key} = await encryptAlbum({v:1, photos, ...details});
  const url = new URL("https://silencer3zz.github.io/christmas-tree-personal/");
  url.hash = "portable=" + key + "." + base64url(body);
  if (url.href.length > 1000000) throw Error("链接过长，请减少照片数量。");
  return {id:"portable-" + crypto.randomUUID(),url:url.href,createdAt:Date.now(),portable:true};
}
export async function readPortable(hash) {
  const match = /^#portable=([A-Za-z0-9_-]{43})\.([A-Za-z0-9_-]+)$/.exec(hash);
  if (!match || hash.length > 1000000) throw Error("分享链接不完整。");
  return decryptAlbum(fromBase64url(match[2]), match[1]);
}
export async function publishAlbum(rows,details,ownerCode){
  if(!rows.length)throw Error("请先添加照片。");
  if(rows.length>MAX_PHOTOS)throw Error("每次最多分享 100 张照片。");
  const photos=[];
  let total=0;
  for(const row of rows){
    if(!(row.blob instanceof Blob)) continue;
    total+=row.blob.size;
    if(total*4/3>MAX_BYTES-8192)throw Error("分享照片过大，请减少照片数量。");
    photos.push({jpg:base64(new Uint8Array(await row.blob.arrayBuffer())),caption:String(row.caption||"").slice(0,80)});
  }
  if(!photos.length)throw Error("没有可分享的照片。");
  const {body,key}=await encryptAlbum({v:1,photos,...details});
  const keyBytes=fromBase64url(key);
  const envelope=new Uint8Array(keyBytes.length+body.length);
  envelope.set(keyBytes);envelope.set(body,keyBytes.length);
  let res;
  try {
    res=await fetch(ENDPOINT+"/api/share",{...clientOptions,method:"POST",headers:{"Authorization":"Bearer "+ownerCode,"Content-Type":"application/octet-stream"},body:envelope});
  } catch {
    throw Error("无法连接分享服务，请检查网络后重试。");
  }
  if(res.status===401)throw Error("发布授权码不正确。");
  if(!res.ok)throw Error("分享上传失败，请检查网络或稍后重试。");
  const result=await res.json();
  if(!/^[0-9a-f]{32}$/.test(result.id))throw Error("分享服务返回无效结果。");
  const idBytes=Uint8Array.from(result.id.match(/../g), part=>parseInt(part,16));
  const url=new URL("https://silencer3zz.github.io/t/");
  url.hash="s="+base64url(idBytes);
  return {id:result.id,url:url.href,createdAt:Date.now(),ownerCode};
}
export async function readAlbum(share){
  const res=await fetch(ENDPOINT+"/api/share/"+share.id,clientOptions);
  if(res.status===404||res.status===410)throw Error("该分享链接已失效或被撤销。");
  if(!res.ok)throw Error("无法加载共享照片，请检查网络。");
  const bytes=new Uint8Array(await res.arrayBuffer());
  if(!share.key){
    if(bytes.length<61)throw Error("相册内容无效。");
    return decryptAlbum(bytes.subarray(32),base64url(bytes.subarray(0,32)));
  }
  return decryptAlbum(bytes,share.key);
}
export async function revokeAlbum(id,ownerCode){
  if(!/^[0-9a-f]{32}$/.test(id))throw Error("无效链接。");
  const res=await fetch(ENDPOINT+"/api/share/"+id,{...clientOptions,method:"DELETE",headers:{"Authorization":"Bearer "+ownerCode}});
  if(res.status===401)throw Error("发布授权码不正确。");
  if(!res.ok)throw Error("撤销失败，请稍后重试。");
}
