'use strict';
// Photos are sealed here before they reach storage: AES-256-GCM with a per-member key (HKDF-SHA256)
// derived from one master key in a file outside git (FMZ_FOTO_KEY_FILE). No key = feature off.
const crypto=require('node:crypto'),fs=require('node:fs');
function loadKey(file){
 if(!file)return null;
 let raw;try{raw=fs.readFileSync(file,'utf8');}catch{return null;}
 return parseKey(raw);
}
// Same rules as loadKey, for the online environment value FMZ_FOTO_KEY (64 hex or base64 of 32 bytes).
function parseKey(text){
 if(typeof text!=='string')return null;
 const raw=text.trim();if(!raw)return null;
 const k=/^[0-9a-f]{64}$/i.test(raw)?Buffer.from(raw,'hex'):Buffer.from(raw,'base64');
 return k.length===32?k:null;
}
const memberKey=(key,member)=>Buffer.from(crypto.hkdfSync('sha256',key,Buffer.from('fmz-fotocheck'),Buffer.from('member:'+member),32));
// blob = 'F1' | iv(12) | tag(16) | ciphertext; the member id is also bound as AAD.
function seal(key,member,bytes){
 const iv=crypto.randomBytes(12),c=crypto.createCipheriv('aes-256-gcm',memberKey(key,member),iv);c.setAAD(Buffer.from(member));
 const body=Buffer.concat([c.update(bytes),c.final()]);
 return Buffer.concat([Buffer.from('F1'),iv,c.getAuthTag(),body]);
}
function open(key,member,blob){
 if(!Buffer.isBuffer(blob)||blob.length<30||blob.subarray(0,2).toString()!=='F1')throw Error('blob_invalid');
 const d=crypto.createDecipheriv('aes-256-gcm',memberKey(key,member),blob.subarray(2,14));d.setAAD(Buffer.from(member));d.setAuthTag(blob.subarray(14,30));
 return Buffer.concat([d.update(blob.subarray(30)),d.final()]);
}
module.exports=Object.freeze({loadKey,seal,open,parseKey});
