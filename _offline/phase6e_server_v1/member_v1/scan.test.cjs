'use strict';
// Youri 2026-12-29: "Barcode scanner doet het niet goed genoeg". Reads with the bundled zxing on drawn barcodes:
// small and blurry codes must be read, a wrong number must never count.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const Scan=require('./scan.js'),C=require('./catalogus.cjs'),K=require('./kit.js');
const DIR=path.join(__dirname,'vendor/zxing/');
globalThis.ImageData=globalThis.ImageData||class{constructor(d,w,h){this.data=d;this.width=w;this.height=h;}};
vm.runInThisContext(fs.readFileSync(DIR+'zxing-reader.js','utf8')+';globalThis.TestZXing=ZXingWASM;');
const Z=globalThis.TestZXing,wasm=fs.readFileSync(DIR+'zxing_reader.wasm');
Z.prepareZXingModule({overrides:{wasmBinary:wasm.buffer.slice(wasm.byteOffset,wasm.byteOffset+wasm.length)},fireImmediately:true});
const L=['0001101','0011001','0010011','0111101','0100011','0110001','0101111','0111011','0110111','0001011'],P=['LLLLLL','LLGLGG','LLGGLG','LLGGGL','LGLLGG','LGGLLG','LGGGLL','LGLGLG','LGLGGL','LGGLGL'];
const inv=s=>[...s].map(c=>c==='1'?'0':'1').join(''),rev=s=>[...s].reverse().join('');
function bits(c){let s='101';for(let i=1;i<7;i++){const l=L[+c[i]];s+=P[+c[0]][i-1]==='L'?l:rev(inv(l));}s+='01010';for(let i=7;i<13;i++)s+=inv(L[+c[i]]);return s+'101';}
// A drawn code (bars m pixels wide) with quiet zone, blurred with sigma `blur`.
function photo(code,m,blur){
 const s=bits(code),W=Math.round(m*125),H=60,row=new Float64Array(W);
 for(let x=0;x<W;x++){let v=0;for(let k=0;k<5;k++){const i=Math.floor((x+k/5)/m)-15;v+=i>=0&&i<95&&s[i]==='1'?35:225;}row[x]=v/5;}
 const r=Math.ceil(blur*3),out=new Uint8ClampedArray(W*H*4);
 for(let x=0;x<W;x++){let v=0,t=0;for(let i=-r;i<=r;i++){const g=blur?Math.exp(-i*i/2/blur/blur):1;v+=g*row[Math.max(0,Math.min(W-1,x+i))];t+=g;}
  for(let y=0;y<H;y++){const o=(y*W+x)*4;out[o]=out[o+1]=out[o+2]=v/t;out[o+3]=255;}}
 return new ImageData(out,W,H);
}
const read=async(im,strong=0)=>Scan.number(await Z.readBarcodes(im,Scan.OPTIONS),strong);
test('a blurry code is not read as it is, but is read after sharpening',async()=>{
 for(const code of ['8710400145981','4056489123453','7622210449283'].map(c=>Scan.withCheck(c.slice(0,12)))){
  assert.equal(await read(photo(code,6,3.4)),null,'raw');
  assert.equal(await read(Scan.sharpen(photo(code,6,3.4)),5),code,'sharpened');
  assert.equal(await read(Scan.sharpen(photo(code,6,3.4),9),9),code,'sharpened more');
  assert.equal(await read(Scan.sharpen(photo(code,6,0)),5),code,'a sharp code stays readable');}
});
test('narrow bars that were sharpened are not trusted (they gave wrong numbers)',async()=>{
 const code='8710400145981',at=w=>[{text:code,format:'EAN13',isValid:true,position:{topLeft:{x:0,y:0},topRight:{x:w,y:0}}}];
 assert.equal(Scan.number(at(95*3),5),null);assert.equal(Scan.number(at(95*3),9),null);assert.equal(Scan.number(at(95*3)),code);assert.equal(Scan.number(at(95*5),5),code);assert.equal(Scan.number([],5),null);
 assert.equal(await read(Scan.sharpen(photo(code,3,0)),5),null);assert.equal(await read(photo(code,3,0)),code);
});
test('the picture is cut to the middle at full detail; a small video is used whole',()=>{
 assert.deepEqual(Scan.area(1080,1920),{x:0,y:474,w:1080,h:972});
 assert.deepEqual(Scan.area(1920,1080),{x:204,y:0,w:1512,h:1080});
 assert.deepEqual(Scan.area(1080,1920,true),{x:0,y:690,w:1080,h:540},'sharpening costs time: only the part inside the frame');
 assert.deepEqual(Scan.area(400,300),{x:0,y:0,w:400,h:300});
});
test('check digit: only a number that adds up counts (EAN-13, EAN-8, UPC-A, UPC-E)',()=>{
 for(const ok of ['8710400145981','00041560','036000291452','04252614'])assert.equal(Scan.valid(ok),true,ok);
 for(const no of ['8710400145980','036000291453','04252615','123','',null])assert.equal(Scan.valid(no),false,String(no));
});
test('two reads of the same number count, also with a missed picture in between; a single or wrong read does not',()=>{
 const A='8710400145981',B='036000291452',v=Scan.vote();
 assert.equal(v.see(A,0),null);assert.equal(v.see(null,200),null);assert.equal(v.see(A,400),A);
 assert.equal(v.see(A,600),null,'the same product does not come back while it is in view');
 assert.equal(v.see(B,700),null);assert.equal(v.see(B,900),B,'another product does');
 const w=Scan.vote();assert.equal(w.see(A,0),null);assert.equal(w.see(A,4000),null,'too long ago');
 const x=Scan.vote();assert.equal(x.see('8710400145980',0),null);assert.equal(x.see('8710400145980',100),null,'check digit wrong');
 const y=Scan.vote();y.see(A,0);y.see(A,100);y.see(null,5000);y.see(null,6600);y.see(A,6700);assert.equal(y.see(A,6800),A,'after leaving the picture it may come back');
});
test('a number read from a sharpened picture is less sure: it needs three reads (sharpening can turn a bar)',()=>{
 const A='8710400145981',B='036000291452',v=Scan.vote();
 assert.equal(v.see(A,0,true),null);assert.equal(v.see(A,300,true),null);assert.equal(v.see(A,600,true),A);
 const w=Scan.vote();w.see(A,0,true);assert.equal(w.see(B,300,true),null);assert.equal(w.see(A,600,true),null,'another number in between starts again');
 const x=Scan.vote();assert.equal(x.see(A,0,true),null);assert.equal(x.see(A,300),null);assert.equal(x.see(A,600),A);
});
test('UPC-E finds the product under its long number; own products match with or without leading zeros',()=>{
 assert.equal(C.load('00042100005264\tCola blik\tMerk\t330 ml\tml\t42\t0\t10.6\t0\t\n').barcode('04252614')?.name,'Cola blik');
 const own=[{barcode:'036000291452',name:'Noten'}];
 assert.equal(K.findBarcode('0036000291452',own)?.name,'Noten');assert.equal(K.findBarcode('8710400145981',own),null);
});
test('scan.js is served and loaded before ui.js',()=>{
 const f=fs.readFileSync(path.join(__dirname,'../durable_local_front.cjs'),'utf8');
 assert.ok(f.includes("'member_v1/scan.js'"));assert.ok(f.indexOf("'member_v1/scan.js'")<f.indexOf("'member_v1/ui.js'"));
});
test('the frame on the camera picture is high enough for a whole barcode (Youri 2026-12-29: too thin)',()=>{
 const css=fs.readFileSync(path.join(__dirname,'ui.css'),'utf8'),r=css.match(/\.lm \.camera::after\{[^}]*top:(\d+)%;height:(\d+)%/);
 assert.ok(r&&+r[2]>=50,'height');assert.ok(Math.abs(2*+r[1]+ +r[2]-100)<=12,'about in the middle');
});
test('the way of reading changes per picture, but a number just read is confirmed right away',()=>{
 const f=(hits,n=5)=>{let w=0;const o=[w];for(let i=0;i<n;i++)o.push(w=Scan.next(w,!!hits[i]));return o;};
 assert.deepEqual(f([]),[0,1,2,3,0,1],'nothing read: plain, sharpened, turned, sharpened more');
 assert.equal(Scan.next(0,true),0);assert.equal(Scan.next(2,true),2);
 assert.equal(Scan.next(1,true),3,'sharpened: the other strength');assert.equal(Scan.next(3,true),1);
});
test('after adding a product (reading paused a while) the same one does not pop up again by itself',()=>{
 const A='8710400145981',v=Scan.vote();v.see(A,0);assert.equal(v.see(A,200),A);
 for(const t of [8000,8200,8400])assert.equal(v.see(A,t),null);
 v.see(null,8600);for(const t of [8800,9000,20000])assert.equal(v.see(A,t),null,'one missed picture is not away');
});
