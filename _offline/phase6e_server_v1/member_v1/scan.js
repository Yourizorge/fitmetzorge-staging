'use strict';
// member_v1: reading barcodes (Youri 2026-12-29: "Barcode scanner doet het niet goed genoeg"). Pure helpers for ui.js:
// which part of the camera picture to read, sharpening a blurry picture, the check digit, and when a number counts.
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.FMZMemberScan=api;})(globalThis,()=>{
 const OPTIONS=Object.freeze({formats:['EAN13','EAN8','UPCA','UPCE'],tryHarder:true,maxNumberOfSymbols:1});
 // The middle of the picture at full detail: about what the member sees, and enough pixels per bar. band: only the part inside the frame.
 function area(w,h,band=false){
  if(w*h<=640*480)return {x:0,y:0,w,h};
  const cw=Math.min(w,Math.round(h*1.4)),ch=Math.min(h,Math.round(band?cw*.5:w*.9));
  return {x:Math.round((w-cw)/2),y:Math.round((h-ch)/2),w:cw,h:ch};
 }
 // Box blur over rows and columns of a grey picture (running sum: the cost does not grow with the radius).
 function box(a,w,h,r){
  const b=new Float32Array(a.length),c=new Float32Array(a.length),n=2*r+1;
  for(let y=0;y<h;y++){const o=y*w;let s=a[o]*(r+1);for(let i=1;i<=r;i++)s+=a[o+Math.min(i,w-1)];
   for(let x=0;x<w;x++){b[o+x]=s/n;s+=a[o+Math.min(x+r+1,w-1)]-a[o+Math.max(x-r,0)];}}
  const s=new Float32Array(w);for(let x=0;x<w;x++)s[x]=b[x]*(r+1);
  for(let i=1;i<=r;i++){const o=Math.min(i,h-1)*w;for(let x=0;x<w;x++)s[x]+=b[o+x];}
  for(let y=0;y<h;y++){const o=y*w,p=Math.min(y+r+1,h-1)*w,q=Math.max(y-r,0)*w;for(let x=0;x<w;x++){c[o+x]=s[x]/n;s[x]+=b[p+x]-b[q+x];}}
  return c;
 }
 // A camera that is not (yet) in focus: grey, a little smoothing against noise, then stronger edges
 // (5 and 9 in turn: a wrong number seldom comes out of both; 2.5 gave wrong numbers, measured 2026-12-29).
 function sharpen(im,strong=5){
  const d=im.data,w=im.width,h=im.height,g=new Float32Array(w*h);
  for(let i=0,j=0;i<g.length;i++,j+=4)g[i]=.3*d[j]+.59*d[j+1]+.11*d[j+2];
  const a=box(g,w,h,1),b=box(box(a,w,h,3),w,h,3);
  for(let i=0,j=0;i<g.length;i++,j+=4)d[j]=d[j+1]=d[j+2]=a[i]+strong*(a[i]-b[i]);
  return im;
 }
 // The number in what zxing found, or null. After sharpening, bars of about 3 pixels can turn into a wrong number that
 // still adds up (measured 2026-12-29), so there the bars must be at least 4 pixels wide.
 const BARS={EAN13:95,UPCA:95,EAN8:67,UPCE:51};
 function number(found,strong=0){
  const r=(found||[]).find(x=>x.isValid!==false&&x.text);if(!r)return null;
  if(strong){const p=r.position,w=p?Math.hypot(p.topRight.x-p.topLeft.x,p.topRight.y-p.topLeft.y):0;if(!(w/(BARS[String(r.format).replace(/[^A-Z0-9]/gi,'').toUpperCase()]||95)>=4))return null;}
  return r.text;
 }
 // The next way to read (0 plain, 1 sharpened, 2 turned, 3 sharpened more): something new after nothing, the same way after a
 // number so it is confirmed at once (sharpened: the other strength, that is the check).
 const next=(way,hit)=>hit?way%2?4-way:way:(way+1)%4;
 const digit=s=>(10-[...s].reverse().reduce((t,c,i)=>t+c*(i%2?1:3),0)%10)%10;
 const withCheck=s=>s+digit(s);
 const adds=s=>digit(s.slice(0,-1))===+s.at(-1);
 // A short UPC-E number (8 digits, starting with 0 or 1) as its full UPC-A number, or null.
 function long(s){
  if(!/^[01]\d{7}$/.test(s))return null;
  const [n,a,b,c,d,e,f,k]=s,m=f<'3'?a+b+f+'0000'+c+d+e:f==='3'?a+b+c+'00000'+d+e:f==='4'?a+b+c+d+'00000'+e:a+b+c+d+e+'0000'+f;
  return n+m+k;
 }
 function valid(code){const s=String(code??'');if(!/^(\d{8}|\d{12,14})$/.test(s))return false;if(adds(s))return true;const u=long(s);return !!u&&adds(u);}
 // A number counts when it is read twice, at most 2.5 s apart (a missed picture in between is fine), and its check digit is right.
 // From a sharpened picture (weak) three reads are needed: sharpening now and then gives a wrong number that still adds up.
 // The product just handled does not come back until pictures without it
 // have been seen for 1.5 s (time with a card open, when nothing is read, does not count).
 const WITHIN=2500,AWAY=1500;
 function vote(){
  let seen=null,at=0,sure=0,handled=null,gone=null;
  return {see(code,now,weak=false){
   if(!code||!valid(code)){if(gone===null)gone=now;else if(now-gone>AWAY)handled=null;return null;}
   gone=null;
   if(code===handled)return null;
   if(code!==seen||now-at>WITHIN)sure=0;
   seen=code;at=now;sure+=weak?2:3;if(sure<6)return null;
   handled=code;seen=null;return code;}};
 }
 return Object.freeze({OPTIONS,area,sharpen,number,next,withCheck,valid,long,vote});
});
